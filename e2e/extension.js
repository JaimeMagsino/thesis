// Opens a browser with the extension on a fake watch page, connected to a fake database.
//
// Four things keep the tests away from the real database:
//   1. The tests load a copy of the extension that has a made-up project and API key.
//   2. In that copy, fake-fetch.js replaces fetch before background.js runs.
//   3. The browser can't look up any address, so a request that gets past the fake goes nowhere.
//   4. Any request the fakes don't expect is recorded, and the test fails.

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { test: base, chromium, expect } = require('@playwright/test');
const { createFakeFirestore, TEST_CONFIG } = require('../tests/helpers');

const REPO_ROOT = path.join(__dirname, '..');
const NOT_PART_OF_THE_EXTENSION = ['node_modules', 'tests', 'e2e', 'test-results'];
const WATCH_PAGE = fs.readFileSync(path.join(__dirname, 'watch-page.html'), 'utf8');
const VIDEO_ID = 'test-video';

// Windows always has Edge. Elsewhere, use the Chromium that Playwright installs.
const CHANNEL = process.env.E2E_BROWSER || (process.platform === 'win32' ? 'msedge' : 'chromium');

// Copies the extension to a temporary folder. Its own scripts stay exactly as they are.
function copyExtension(backendUrl) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'citation-extension-'));
    for (const name of fs.readdirSync(REPO_ROOT)) {
        if (name.startsWith('.') || NOT_PART_OF_THE_EXTENSION.includes(name)) continue;
        fs.cpSync(path.join(REPO_ROOT, name), path.join(folder, name), { recursive: true });
    }

    const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));
    const { service_worker: worker } = manifest.background;
    manifest.background.service_worker = 'e2e-worker.js';
    manifest.host_permissions = ['http://127.0.0.1/*'];
    fs.writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify(manifest));
    fs.writeFileSync(path.join(folder, 'config.js'), `const config = ${JSON.stringify(TEST_CONFIG)};`);
    fs.writeFileSync(path.join(folder, 'e2e-worker.js'), `
        const FAKE_BACKEND = ${JSON.stringify(backendUrl)};
        const realFetch = globalThis.fetch;
        importScripts('e2e-fake-fetch.js', ${JSON.stringify(worker)});`);
    fs.copyFileSync(path.join(__dirname, 'fake-fetch.js'), path.join(folder, 'e2e-fake-fetch.js'));
    return folder;
}

// Answers the requests that fake-fetch.js passes on.
async function startBackend(database, unexpectedRequests) {
    const server = http.createServer(async (req, res) => {
        let text = '';
        for await (const chunk of req) text += chunk;
        const { url, options } = JSON.parse(text);
        const description = `${options.method || 'GET'} ${url}`;

        let answer;
        try {
            const response = await database.fetch(url, options);
            answer = { status: response.status, body: await response.text() };
            // Asking for a vote that doesn't exist yet is normal. No other request should fail.
            const isMissingVote = response.status === 404 && /\/votes\/[^/]+$/.test(new URL(url).pathname);
            if (!response.ok && !isMissingVote) unexpectedRequests.push(`${description} (${response.status})`);
        } catch (error) {
            unexpectedRequests.push(`${description} (${error.message})`);
            answer = { status: 500, body: JSON.stringify({ error: { message: error.message } }) };
        }
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(answer));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return { server, url: `http://127.0.0.1:${server.address().port}/` };
}

const test = base.extend({
    // The fake database. Fill it before opening the page, and read it to check what was saved.
    database: async ({}, use) => {
        await use(createFakeFirestore());
    },

    unexpectedRequests: async ({}, use) => {
        const requests = [];
        await use(requests);
        expect(requests, 'requests that nothing should have made').toEqual([]);
    },

    context: async ({ database, unexpectedRequests }, use) => {
        const { server, url: backendUrl } = await startBackend(database, unexpectedRequests);
        const folder = copyExtension(backendUrl);
        let context;
        try {
            // An empty path means a new profile that is deleted afterwards.
            context = await chromium.launchPersistentContext('', {
                channel: CHANNEL,
                viewport: { width: 1280, height: 900 },
                args: [
                    `--disable-extensions-except=${folder}`,
                    `--load-extension=${folder}`,
                    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'
                ]
            });
            await context.route('**/*', async route => {
                const url = route.request().url();
                if (url.startsWith('chrome-extension://') || url.startsWith(backendUrl)) return route.continue();
                if (url.startsWith('https://www.youtube.com/watch?')) {
                    return route.fulfill({ contentType: 'text/html', body: WATCH_PAGE });
                }
                unexpectedRequests.push(`${route.request().method()} ${url} (from a page)`);
                return route.abort();
            });
            if (!context.serviceWorkers().length) await context.waitForEvent('serviceworker');
            await use(context);
        } finally {
            await context?.close();
            server.closeAllConnections();
            server.close();
            fs.rmSync(folder, { recursive: true, force: true });
        }
    },

    page: async ({ context }, use) => {
        await use(context.pages()[0] || await context.newPage());
    }
});

async function openVideo(page) {
    await page.goto(`https://www.youtube.com/watch?v=${VIDEO_ID}`);
    await expect(page.locator('#citation-controls')).toBeVisible();
}

// Puts plain values in the form Firestore stores them in.
function toFields(values) {
    return Object.fromEntries(Object.entries(values).map(([key, value]) => {
        if (typeof value === 'number') return [key, { integerValue: String(value) }];
        if (key === 'dateAdded' || key === 'timestamp') return [key, { timestampValue: value }];
        return [key, { stringValue: value }];
    }));
}

const SHARED_FIELDS = {
    videoId: VIDEO_ID, username: '@someone', category: 'Other', timestampStart: '00:01:00', timestampEnd: '00:02:00',
    dateAdded: '2026-01-02T03:04:05.000Z', voteScore: 0, ownerUid: 'someone-else'
};

// Both add an item that another user made earlier.
function seedCitation(database, id, values = {}) {
    database.addDocument(`citations_${VIDEO_ID}`, id, toFields({
        ...SHARED_FIELDS, citationTitle: 'A citation', source: 'https://example.com/source',
        description: 'What the source says', timestamp: SHARED_FIELDS.dateAdded, ...values
    }));
}

function seedRequest(database, id, values = {}) {
    database.addDocument(`requests_${VIDEO_ID}`, id, toFields({
        ...SHARED_FIELDS, title: 'A request', reason: 'Why a source is needed', ...values
    }));
}

module.exports = { test, expect, openVideo, seedCitation, seedRequest, VIDEO_ID };
