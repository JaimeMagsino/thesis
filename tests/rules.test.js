// Runs the real background.js against a local Firestore that enforces firestore.rules.
// Start with: npm run test:rules   (needs Java; skipped by npm test)

const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const { loadBackground, loadContentScripts, readRepoFile } = require('./helpers');

const PROJECT = 'demo-thesis';
const DOCUMENTS = `projects/${PROJECT}/databases/(default)/documents`;
const FIRESTORE = process.env.FIRESTORE_EMULATOR_HOST;
const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const options = { skip: !FIRESTORE || !AUTH ? 'local Firestore is not running' : false };
let videoCount = 0;

// Sends the extension's requests to the local emulators, never to the real services.
function localFetch(url, init) {
    const { hostname, pathname, search } = new URL(url);
    if (hostname === 'firestore.googleapis.com') return fetch(`http://${FIRESTORE}${pathname}${search}`, init);
    if (/^(identitytoolkit|securetoken)\.googleapis\.com$/.test(hostname)) {
        return fetch(`http://${AUTH}/${hostname}${pathname}${search}`, init);
    }
    throw new Error(`Unexpected request to ${hostname}`);
}

function newBrowser() {
    return loadBackground({ fetch: localFetch, config: { firebase: { projectId: PROJECT, apiKey: 'test-key' } } });
}

function newVideo() {
    return `video-${process.pid}_${++videoCount}`;
}

// 'Bearer owner' skips the rules, like the Firebase console does.
async function asAdmin(path, init = {}) {
    const response = await fetch(`http://${FIRESTORE}/v1/${DOCUMENTS}/${path}`, {
        ...init, headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
    });
    return response.json();
}

// Calls the database directly, like an attacker would. Returns the HTTP status.
async function direct(browser, path, method, fields) {
    const headers = { 'Content-Type': 'application/json' };
    if (browser) headers.Authorization = `Bearer ${(await browser.context.getAuth()).idToken}`;
    const response = await fetch(`http://${FIRESTORE}/v1/${DOCUMENTS}/${path}`, {
        method, headers, body: fields && JSON.stringify({ fields })
    });
    await response.text();
    return response.status;
}

function citation(videoId, overrides = {}) {
    return {
        videoId, citationTitle: 'Title', source: 'https://example.com/', description: 'Text', username: '@me',
        category: 'Other', timestampStart: '00:00:01', timestampEnd: '00:00:05',
        dateAdded: new Date().toISOString(), ...overrides
    };
}

function request(videoId, overrides = {}) {
    const { citationTitle, source, description, ...shared } = citation(videoId);
    return { ...shared, title: 'Title', reason: 'Why', ...overrides };
}

async function add(browser, data) {
    const result = await browser.send({ type: data.reason ? 'addRequest' : 'addCitation', data });
    assert.strictEqual(result.success, true, result.error);
    return result.id;
}

const vote = (browser, videoId, itemId, voteType, itemType = 'citation') =>
    browser.send({ type: 'updateVotes', videoId, itemId, itemType, voteType });

async function score(videoId, id) {
    return Number((await asAdmin(`citations_${videoId}/${id}`)).fields.voteScore.integerValue);
}

test('citations and requests can be added, and read by anyone', options, async () => {
    const videoId = newVideo();
    const author = newBrowser();
    await add(author, citation(videoId));
    await add(author, request(videoId));

    const visitor = newBrowser();
    const { citations } = await visitor.send({ type: 'getCitations', videoId });
    const { requests } = await visitor.send({ type: 'getCitationRequests', videoId });
    assert.deepEqual([citations.length, citations[0].isOwn, requests.length], [1, false, 1]);
    assert.strictEqual((await author.send({ type: 'getCitations', videoId })).citations[0].isOwn, true);
});

test('every category in the extension is accepted', options, async () => {
    const context = loadContentScripts(['content/utils.js'], { injectStyles() {} });
    vm.runInContext(readRepoFile('content/categories.js'), context);
    const videoId = newVideo();
    const browser = newBrowser();
    for (const category of vm.runInContext('CATEGORY_NAMES', context)) {
        await add(browser, citation(videoId, { category }));
    }
});

test('the longest texts the forms allow are accepted', options, async () => {
    const videoId = newVideo();
    const browser = newBrowser();
    await add(browser, request(videoId, { title: 'x'.repeat(300), reason: 'é'.repeat(5000) }));
    await add(browser, citation(videoId, {
        description: `Response to request: ${'é'.repeat(5000)}\n\n${'é'.repeat(5000)}`
    }));
});

test('voting up, down, and taking a vote back all work', options, async () => {
    const videoId = newVideo();
    const author = newBrowser();
    const voter = newBrowser();
    const id = await add(author, citation(videoId));
    for (const [type, expected] of [['up', 1], ['down', -1], ['up', 1], ['up', 0], ['down', -1]]) {
        const result = await vote(voter, videoId, id, type);
        assert.deepEqual([result.success, result.newScore], [true, expected], result.error);
    }
    const requestId = await add(author, request(videoId));
    assert.strictEqual((await vote(voter, videoId, requestId, 'up', 'request')).newScore, 1);
});

// Sends several changes in one save, like an attacker would. Returns the HTTP status.
async function commit(browser, writes) {
    const response = await fetch(`http://${FIRESTORE}/v1/${DOCUMENTS}:commit`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${(await browser.context.getAuth()).idToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ writes })
    });
    await response.text();
    return response.status;
}

const addToScore = (path, amount) => ({
    transform: {
        document: `${DOCUMENTS}/${path}`,
        fieldTransforms: [{ fieldPath: 'voteScore', increment: { integerValue: String(amount) } }]
    }
});
const setVote = (path, uid, value) => ({
    update: { name: `${DOCUMENTS}/${path}/votes/${uid}`, fields: { value: { integerValue: String(value) } } }
});

test('the score only changes together with your own single vote', options, async () => {
    const videoId = newVideo();
    const id = await add(newBrowser(), citation(videoId));
    const path = `citations_${videoId}/${id}`;
    const voter = newBrowser();
    const { uid } = await voter.context.getAuth();
    const other = (await newBrowser().context.getAuth()).uid;

    const refused = {
        'score without a vote': [addToScore(path, 1)],
        'vote without the score': [setVote(path, uid, 1)],
        'wrong direction': [addToScore(path, -1), setVote(path, uid, 1)],
        'too much': [addToScore(path, 2), setVote(path, uid, 1)],
        'counted twice in one save': [addToScore(path, 1), addToScore(path, 1), setVote(path, uid, 1)],
        'vote worth more than one': [addToScore(path, 5), setVote(path, uid, 5)],
        'someone else\'s vote': [addToScore(path, 1), setVote(path, other, 1)],
        'two votes': [addToScore(path, 2), setVote(path, uid, 1), setVote(path, other, 1)]
    };
    for (const [name, writes] of Object.entries(refused)) {
        assert.strictEqual(await commit(voter, writes), 403, name);
    }
    assert.strictEqual(await score(videoId, id), 0);

    const upvote = [addToScore(path, 1), setVote(path, uid, 1)];
    assert.strictEqual(await commit(voter, upvote), 200);
    assert.strictEqual(await commit(voter, upvote), 403, 'the same vote again');
    assert.strictEqual(await commit(voter, [{ delete: `${DOCUMENTS}/${path}/votes/${uid}` }]), 403, 'removing only the vote');
    assert.strictEqual(await score(videoId, id), 1);
});

test('a browser that forgets its vote cannot vote twice', options, async () => {
    const videoId = newVideo();
    const id = await add(newBrowser(), citation(videoId));
    const voter = newBrowser();
    await vote(voter, videoId, id, 'up');
    for (const key of Object.keys(voter.storage)) if (key !== 'firebaseAuth') delete voter.storage[key];
    const again = await vote(voter, videoId, id, 'up');
    assert.deepEqual([again.success, again.newScore], [true, 1], again.error);
});

test('existing scores are kept when people vote', options, async () => {
    const videoId = newVideo();
    const id = await add(newBrowser(), citation(videoId));
    await asAdmin(`citations_${videoId}/${id}?updateMask.fieldPaths=voteScore`, {
        method: 'PATCH', body: JSON.stringify({ fields: { voteScore: { integerValue: '7' } } })
    });
    assert.strictEqual((await vote(newBrowser(), videoId, id, 'up')).newScore, 8);
});

test('votes can only be read by the person who made them', options, async () => {
    const videoId = newVideo();
    const id = await add(newBrowser(), citation(videoId));
    const voter = newBrowser();
    await vote(voter, videoId, id, 'up');
    const votes = `citations_${videoId}/${id}/votes`;
    const path = `${votes}/${(await voter.context.getAuth()).uid}`;
    assert.strictEqual(await direct(voter, path, 'GET'), 200);
    assert.strictEqual(await direct(newBrowser(), path, 'GET'), 403);
    assert.strictEqual(await direct(null, path, 'GET'), 403);
    assert.strictEqual(await direct(voter, votes, 'GET'), 403);
});

test('votes from many browsers at the same moment all count', options, async () => {
    const videoId = newVideo();
    const id = await add(newBrowser(), citation(videoId));
    const results = await Promise.all(Array.from({ length: 5 }, () => vote(newBrowser(), videoId, id, 'up')));
    assert.ok(results.every(result => result.success), JSON.stringify(results));
    assert.strictEqual(await score(videoId, id), 5);
});

test('old citations without an owner can be read and voted on, but not deleted', options, async () => {
    const videoId = newVideo();
    await asAdmin(`citations_${videoId}/old`, {
        method: 'PATCH', body: JSON.stringify({ fields: { source: { stringValue: 'Old title' }, username: { stringValue: '@me' } } })
    });
    const browser = newBrowser();
    assert.strictEqual((await browser.send({ type: 'getCitations', videoId })).citations[0].citationTitle, 'Old title');
    assert.strictEqual((await vote(browser, videoId, 'old', 'up')).newScore, 1);
    assert.strictEqual((await browser.send({ type: 'deleteCitation', citationId: 'old', videoId })).success, false);
});

test('only the browser that added a citation can delete it', options, async () => {
    const videoId = newVideo();
    const author = newBrowser();
    const id = await add(author, citation(videoId));
    const path = `citations_${videoId}/${id}`;

    assert.strictEqual(await direct(null, path, 'DELETE'), 403);
    assert.strictEqual(await direct(newBrowser(), path, 'DELETE'), 403);
    assert.strictEqual((await author.send({ type: 'deleteCitation', citationId: id, videoId })).success, true);
});

test('only the browser that added a request can delete it', options, async () => {
    const videoId = newVideo();
    const author = newBrowser();
    const id = await add(author, request(videoId));
    const path = `requests_${videoId}/${id}`;

    assert.strictEqual(await direct(null, path, 'DELETE'), 403);
    assert.strictEqual(await direct(newBrowser(), path, 'DELETE'), 403);
    const refused = await newBrowser().send({ type: 'deleteRequest', requestId: id, videoId });
    assert.strictEqual(refused.success, false);
    const result = await author.send({ type: 'deleteRequest', requestId: id, videoId });
    assert.strictEqual(result.success, true, result.error);
    assert.deepEqual([...(await author.send({ type: 'getCitationRequests', videoId })).requests], []);
});

test('old requests without an owner can be read and voted on, but not deleted', options, async () => {
    const videoId = newVideo();
    await asAdmin(`requests_${videoId}/old`, {
        method: 'PATCH', body: JSON.stringify({ fields: { title: { stringValue: 'Old' }, username: { stringValue: '@me' } } })
    });
    const browser = newBrowser();
    assert.strictEqual((await vote(browser, videoId, 'old', 'up', 'request')).newScore, 1);
    assert.strictEqual((await browser.send({ type: 'deleteRequest', requestId: 'old', videoId })).success, false);
    const { requests } = await browser.send({ type: 'getCitationRequests', videoId });
    assert.deepEqual([requests.length, requests[0].isOwn], [1, false]);
});

test('a citation may name the request it answers, but does not have to', options, async () => {
    const videoId = newVideo();
    const browser = newBrowser();
    const requestId = await add(newBrowser(), request(videoId));
    await add(browser, citation(videoId, { requestId }));
    await add(browser, citation(videoId, { requestId: 'x'.repeat(100) }));
    const id = await add(browser, citation(videoId)); // like extension copies from before the field

    const { fields } = await asAdmin(`citations_${videoId}/${id}`);
    assert.ok(!('requestId' in fields));
    const bad = {
        'empty': { stringValue: '' },
        'too long': { stringValue: 'x'.repeat(101) },
        'number': { integerValue: '5' },
        'null': { nullValue: null },
        'list': { arrayValue: { values: [{ stringValue: 'x' }] } }
    };
    for (const [name, value] of Object.entries(bad)) {
        assert.strictEqual(await direct(browser, `citations_${videoId}`, 'POST', { ...fields, requestId: value }), 403, name);
    }

    // Only citations have the field, and it can't be changed later.
    const result = await browser.send({ type: 'addRequest', data: request(videoId, { requestId }) });
    assert.strictEqual(result.success, false);
    const mask = `citations_${videoId}/${id}?updateMask.fieldPaths=requestId`;
    assert.strictEqual(await direct(browser, mask, 'PATCH', { requestId: { stringValue: requestId } }), 403);
});

test('nothing but the score can be changed, and only by a vote', options, async () => {
    const videoId = newVideo();
    const author = newBrowser();
    const id = await add(author, citation(videoId));
    const path = `citations_${videoId}/${id}`;
    const mask = field => `${path}?updateMask.fieldPaths=${field}`;

    assert.strictEqual(await direct(author, mask('citationTitle'), 'PATCH', { citationTitle: { stringValue: 'Changed' } }), 403);
    assert.strictEqual(await direct(author, mask('ownerUid'), 'PATCH', { ownerUid: { stringValue: 'x' } }), 403);
    assert.strictEqual(await direct(author, mask('voteScore'), 'PATCH', { voteScore: { integerValue: '1000' } }), 403);
    assert.strictEqual(await direct(author, mask('voteScore'), 'PATCH', { voteScore: { stringValue: '1' } }), 403);
    assert.strictEqual(await direct(author, mask('voteScore'), 'PATCH', {}), 403);
    assert.strictEqual(await direct(null, mask('voteScore'), 'PATCH', { voteScore: { integerValue: '1' } }), 403);
    assert.strictEqual(await score(videoId, id), 0);
});

test('badly formed or forged items are refused', options, async () => {
    const videoId = newVideo();
    const browser = newBrowser();
    const bad = {
        'script link': { source: 'javascript:alert(1)' },
        'no title': { citationTitle: '' },
        'huge text': { description: 'x'.repeat(11001) },
        'bad time': { timestampStart: '<b>' },
        'end before start': { timestampEnd: '00:00:00' },
        'unknown category': { category: 'Nope' },
        'extra field': { admin: 'yes' },
        'date far in the future': { dateAdded: '2999-01-01T00:00:00.000Z' },
        'no username': { username: '' }
    };
    for (const [name, overrides] of Object.entries(bad)) {
        const result = await browser.send({ type: 'addCitation', data: citation(videoId, overrides) });
        assert.strictEqual(result.success, false, name);
    }

    // Copies a valid citation, then changes what the extension itself would never send.
    const id = await add(browser, citation(videoId));
    const { fields } = await asAdmin(`citations_${videoId}/${id}`);
    const path = `citations_${videoId}`;
    assert.strictEqual(await direct(browser, path, 'POST', fields), 200);
    assert.strictEqual(await direct(null, path, 'POST', fields), 403);
    assert.strictEqual(await direct(newBrowser(), path, 'POST', fields), 403, 'someone else as owner');
    assert.strictEqual(await direct(browser, path, 'POST', { ...fields, voteScore: { integerValue: '99' } }), 403);
    assert.strictEqual(await direct(browser, 'citations_other', 'POST', fields), 403, 'another video');
});

test('reports can be sent, but not read, changed or deleted', options, async () => {
    const videoId = newVideo();
    const browser = newBrowser();
    const { reportId } = await browser.send({
        type: 'reportItem', data: { videoId, itemId: 'c1', itemType: 'citation', reason: 'spam', additionalInfo: '' }
    });
    assert.ok(reportId);
    const path = `reports_${videoId}/${reportId}`;
    assert.strictEqual(await direct(browser, `reports_${videoId}`, 'GET'), 403);
    assert.strictEqual(await direct(browser, path, 'GET'), 403);
    assert.strictEqual(await direct(browser, `${path}?updateMask.fieldPaths=status`, 'PATCH', { status: { stringValue: 'done' } }), 403);
    assert.strictEqual(await direct(browser, path, 'DELETE'), 403);
});

test('other collections are closed', options, async () => {
    const browser = newBrowser();
    assert.strictEqual(await direct(browser, 'users', 'GET'), 403);
    assert.strictEqual(await direct(browser, 'users', 'POST', { a: { stringValue: 'b' } }), 403);
    assert.strictEqual(await direct(browser, 'citations_x/a/more', 'GET'), 403);
});
