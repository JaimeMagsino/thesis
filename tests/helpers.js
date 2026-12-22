// Shared test tools: loads the classic browser scripts into a sandbox, and provides a fake
// Chrome API plus an in-memory Firestore. Nothing here touches the network or the real database.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.join(__dirname, '..');
const FIRESTORE_HOST = 'firestore.googleapis.com';
const PAGE_SIZE = 2;
const TEST_CONFIG = { firebase: { projectId: 'test-project', apiKey: 'test-key' } };

const silentConsole = { log() {}, info() {}, warn() {}, error() {}, debug() {} };

function readRepoFile(relativePath) {
    return fs.readFileSync(path.join(REPO_ROOT, relativePath), 'utf8');
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

class FakeResponse {
    constructor(status, body) {
        this.status = status;
        this.ok = status >= 200 && status < 300;
        this.statusText = this.ok ? 'OK' : 'Error';
        this.bodyText = body === undefined ? '' : JSON.stringify(body);
    }

    async text() {
        return this.bodyText;
    }

    async json() {
        return JSON.parse(this.bodyText);
    }
}

// Used as the sandbox's fetch for files that should never make a request.
async function blockedFetch(url) {
    const host = new URL(String(url)).hostname;
    throw new Error(`Network access is blocked in tests (requested ${host})`);
}

// Converts Firestore wire-format fields into plain values, for easy assertions.
function toPlain(fields) {
    return Object.fromEntries(Object.entries(fields).map(([key, value]) => {
        if ('integerValue' in value) return [key, Number(value.integerValue)];
        if ('stringValue' in value) return [key, value.stringValue];
        if ('timestampValue' in value) return [key, value.timestampValue];
        if ('booleanValue' in value) return [key, value.booleanValue];
        if ('nullValue' in value) return [key, null];
        return [key, value];
    }));
}

// In-memory stand-in for the Firestore REST API and anonymous sign-in. Nothing else is answered.
function createFakeFirestore({ projectId = TEST_CONFIG.firebase.projectId, apiKey = TEST_CONFIG.firebase.apiKey } = {}) {
    const docPrefix = `projects/${projectId}/databases/(default)/documents`;
    const apiPrefix = `/v1/${docPrefix}`;
    const collections = new Map();
    const requests = [];
    const signIns = { signUp: 0, refresh: 0 };
    let refreshError = null;
    let idCounter = 0;

    function getCollection(name) {
        if (!collections.has(name)) collections.set(name, new Map());
        return collections.get(name);
    }

    function documentName(collectionName, id) {
        return `${docPrefix}/${collectionName}/${id}`;
    }

    function notFound() {
        return new FakeResponse(404, { error: { code: 404, status: 'NOT_FOUND', message: 'Document not found' } });
    }

    function listPage(collectionName, searchParams) {
        const entries = [...getCollection(collectionName).entries()];
        const offset = Number(searchParams.get('pageToken') || 0);
        const page = entries.slice(offset, offset + PAGE_SIZE);
        const body = {};
        if (page.length) {
            body.documents = page.map(([id, fields]) => ({
                name: documentName(collectionName, id),
                fields: clone(fields),
            }));
        }
        if (offset + PAGE_SIZE < entries.length) body.nextPageToken = String(offset + PAGE_SIZE);
        return new FakeResponse(200, body);
    }

    function createDocument(collectionName, body) {
        idCounter++;
        const id = `doc${idCounter}`;
        const fields = clone(body?.fields || {});
        getCollection(collectionName).set(id, fields);
        return new FakeResponse(200, { name: documentName(collectionName, id), fields: clone(fields) });
    }

    function handleDocument(method, collectionName, id, body, searchParams) {
        const docs = getCollection(collectionName);
        const existing = docs.get(id);

        if (method === 'GET') {
            if (!existing) return notFound();
            return new FakeResponse(200, { name: documentName(collectionName, id), fields: clone(existing) });
        }
        if (method === 'DELETE') {
            if (!existing) return notFound();
            docs.delete(id);
            return new FakeResponse(200, {});
        }
        if (method === 'PATCH') {
            const incoming = body?.fields || {};
            const mask = searchParams.getAll('updateMask.fieldPaths');
            let next;
            if (mask.length) {
                // Only the masked fields change; every other field is kept as it was.
                next = { ...(existing || {}) };
                for (const fieldPath of mask) {
                    if (incoming[fieldPath] !== undefined) next[fieldPath] = clone(incoming[fieldPath]);
                    else delete next[fieldPath];
                }
            } else {
                next = clone(incoming);
            }
            docs.set(id, next);
            return new FakeResponse(200, { name: documentName(collectionName, id), fields: clone(next) });
        }
        return new FakeResponse(405, { error: { code: 405, message: 'Method not allowed' } });
    }

    // Finds the collection and id for a full document name. Votes are inside another document.
    function locate(name) {
        const relative = name.slice(docPrefix.length + 1).split('/');
        const id = relative.pop();
        return { docs: getCollection(relative.join('/')), id };
    }

    // Handles documents:commit. Supports update, delete, and the increment transform with
    // currentDocument.exists. Like Firestore, it saves nothing when an item is missing.
    function applyCommit(body) {
        const writes = body?.writes || [];
        for (const { transform } of writes) {
            if (!transform) continue;
            const { docs, id } = locate(transform.document);
            if (!docs.has(id)) return notFound();
        }
        const results = [];
        for (const write of writes) {
            if (write.update || write.delete) {
                const { docs, id } = locate(write.update?.name || write.delete);
                if (write.update) docs.set(id, clone(write.update.fields));
                else docs.delete(id);
                results.push({});
                continue;
            }
            const { transform } = write;
            const { docs, id } = locate(transform.document);
            const fields = docs.get(id);

            const transformResults = transform.fieldTransforms.map(({ fieldPath, increment }) => {
                const current = Number(fields[fieldPath]?.integerValue ?? 0);
                const next = String(current + Number(increment.integerValue));
                fields[fieldPath] = { integerValue: next };
                return { integerValue: next };
            });
            results.push({ transformResults });
        }
        return new FakeResponse(200, { writeResults: results });
    }

    async function fetch(url, options = {}) {
        const parsed = new URL(String(url));
        if (parsed.hostname === 'identitytoolkit.googleapis.com') {
            signIns.signUp++;
            return new FakeResponse(200, {
                localId: `uid${signIns.signUp}`, idToken: `token${signIns.signUp}`, refreshToken: 'refresh', expiresIn: '3600'
            });
        }
        if (parsed.hostname === 'securetoken.googleapis.com') {
            signIns.refresh++;
            if (refreshError) return new FakeResponse(400, { error: { message: refreshError } });
            return new FakeResponse(200, {
                user_id: 'uid1', id_token: 'refreshed', refresh_token: 'refresh', expires_in: '3600'
            });
        }
        if (parsed.hostname !== FIRESTORE_HOST) {
            throw new Error(`Unexpected network request to ${parsed.hostname}`);
        }

        const method = (options.method || 'GET').toUpperCase();
        const body = options.body ? JSON.parse(options.body) : undefined;
        requests.push({ method, url: parsed.href, pathname: parsed.pathname, searchParams: parsed.searchParams, body, headers: options.headers || {} });

        if (parsed.searchParams.get('key') !== apiKey) {
            return new FakeResponse(403, { error: { code: 403, message: 'API key not valid' } });
        }
        if (!parsed.pathname.startsWith(apiPrefix)) return notFound();

        const rest = parsed.pathname.slice(apiPrefix.length);
        if (rest === ':commit' && method === 'POST') return applyCommit(body);
        if (!rest.startsWith('/')) return notFound();

        const segments = rest.slice(1).split('/').map(decodeURIComponent);
        if (segments.some(segment => segment === '')) return notFound();

        if (segments.length === 1) {
            const [collectionName] = segments;
            if (method === 'GET') return listPage(collectionName, parsed.searchParams);
            if (method === 'POST') return createDocument(collectionName, body);
            return new FakeResponse(405, { error: { code: 405, message: 'Method not allowed' } });
        }
        if (segments.length === 2) {
            const [collectionName, id] = segments;
            return handleDocument(method, collectionName, id, body, parsed.searchParams);
        }
        if (segments.length === 4) {
            const [collectionName, itemId, votes, uid] = segments;
            return handleDocument(method, `${collectionName}/${itemId}/${votes}`, uid, body, parsed.searchParams);
        }
        return notFound();
    }

    return {
        fetch,
        requests,
        signIns,
        failRefreshWith(message) {
            refreshError = message;
        },
        addDocument(collectionName, id, fields) {
            getCollection(collectionName).set(id, clone(fields));
        },
        getDocument(collectionName, id) {
            const fields = getCollection(collectionName).get(id);
            return fields ? toPlain(fields) : null;
        },
        listIds(collectionName) {
            return [...getCollection(collectionName).keys()];
        },
        // Simulates another user's vote changing a stored score.
        incrementField(collectionName, id, fieldPath, amount) {
            const fields = getCollection(collectionName).get(id);
            if (!fields) throw new Error(`No document ${collectionName}/${id}`);
            const next = Number(fields[fieldPath]?.integerValue ?? 0) + amount;
            fields[fieldPath] = { integerValue: String(next) };
        },
    };
}

// Fake chrome.runtime and chrome.storage.local. Storage is backed by a plain object.
function createChromeMock(initialData = {}) {
    const data = clone(initialData);
    const messageListeners = [];

    const storageLocal = {
        get(keys, callback) {
            const result = {};
            let names;
            if (keys === null || keys === undefined) names = Object.keys(data);
            else if (typeof keys === 'string') names = [keys];
            else if (Array.isArray(keys)) names = keys;
            else names = Object.keys(keys);
            for (const name of names) {
                if (name in data) result[name] = clone(data[name]);
            }
            if (typeof callback === 'function') {
                callback(result);
                return undefined;
            }
            return Promise.resolve(result);
        },
        set(items, callback) {
            Object.assign(data, clone(items));
            if (typeof callback === 'function') {
                callback();
                return undefined;
            }
            return Promise.resolve();
        },
    };

    const chrome = {
        runtime: {
            onMessage: {
                addListener(listener) {
                    messageListeners.push(listener);
                },
            },
        },
        storage: { local: storageLocal },
    };

    return { chrome, messageListeners, data };
}

// Sends a message through the captured background listener and resolves with its response.
function sendMessage(messageListeners, message) {
    const listener = messageListeners[0];
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`No response to ${message.type}`)), 10000);
        const keepOpen = listener(message, {}, response => {
            clearTimeout(timer);
            resolve(response);
        });
        if (keepOpen !== true) {
            clearTimeout(timer);
            reject(new Error(`Listener did not answer ${message.type}`));
        }
    });
}

function createSandbox(extra = {}) {
    return {
        console: silentConsole,
        URL,
        URLSearchParams,
        setTimeout,
        clearTimeout,
        fetch: blockedFetch,
        ...extra,
    };
}

// Loads background.js in a sandbox with a fake Chrome API and an in-memory Firestore.
function loadBackground({ storage = {}, fetch, config = TEST_CONFIG } = {}) {
    const firestore = createFakeFirestore();
    const { chrome, messageListeners, data } = createChromeMock(storage);
    const context = vm.createContext(createSandbox({
        chrome,
        config: clone(config),
        importScripts() {},
        fetch: fetch || firestore.fetch,
    }));
    vm.runInContext(readRepoFile('background.js'), context, { filename: 'background.js' });
    return {
        context,
        firestore,
        storage: data,
        send: message => sendMessage(messageListeners, message),
    };
}

// Loads classic content scripts, in order, into one shared sandbox.
function loadContentScripts(relativePaths, extraGlobals = {}) {
    const context = vm.createContext(createSandbox(extraGlobals));
    for (const relativePath of relativePaths) {
        vm.runInContext(readRepoFile(relativePath), context, { filename: relativePath });
    }
    return context;
}

module.exports = {
    readRepoFile,
    clone,
    createFakeFirestore,
    loadBackground,
    loadContentScripts,
    TEST_CONFIG,
};
