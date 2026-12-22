const test = require('node:test');
const assert = require('node:assert');
const { loadContentScripts } = require('./helpers');

// forms.js calls parseTimestamp and formatTime from utils.js, so both are loaded in one sandbox.
const context = loadContentScripts(['content/utils.js', 'content/forms.js']);

const FORMAT_ERROR = 'Please enter timestamps in the format HH:MM:SS (e.g., 00:15:30)';
const ORDER_ERROR = 'Start timestamp must be less than end timestamp';

test('validateTimestamps accepts a start before an end inside the video', () => {
    assert.doesNotThrow(() => context.validateTimestamps('00:00:10', '00:00:20', 100));
});

test('validateTimestamps accepts an end exactly at the video duration', () => {
    assert.doesNotThrow(() => context.validateTimestamps('00:00:10', '00:01:30', 90));
});

test('validateTimestamps rejects timestamps that are not HH:MM:SS', () => {
    assert.throws(() => context.validateTimestamps('0:10', '00:00:20', 100), { message: FORMAT_ERROR });
    assert.throws(() => context.validateTimestamps('00:00:10', '20', 100), { message: FORMAT_ERROR });
    assert.throws(() => context.validateTimestamps('', '00:00:20', 100), { message: FORMAT_ERROR });
    assert.throws(() => context.validateTimestamps('00:00:10', '00:00:20abc', 100), { message: FORMAT_ERROR });
});

test('validateTimestamps rejects minutes or seconds of 60 or more', () => {
    assert.throws(() => context.validateTimestamps('00:60:00', '01:10:00', 6000), { message: FORMAT_ERROR });
    assert.throws(() => context.validateTimestamps('00:00:10', '00:00:60', 100), { message: FORMAT_ERROR });
});

test('validateTimestamps rejects a start equal to the end', () => {
    assert.throws(() => context.validateTimestamps('00:00:10', '00:00:10', 100), { message: ORDER_ERROR });
});

test('validateTimestamps rejects a start after the end', () => {
    assert.throws(() => context.validateTimestamps('00:00:30', '00:00:10', 100), { message: ORDER_ERROR });
});

test('validateTimestamps rejects an end after the video duration and names the duration', () => {
    assert.throws(
        () => context.validateTimestamps('00:01:00', '00:02:00', 90),
        { message: 'End timestamp cannot exceed video duration (00:01:30)' }
    );
});

// Submits a citation form with the given dataset and returns the data sent to background.js.
async function submitCitation(dataset) {
    let sent = null;
    const page = loadContentScripts(['content/utils.js', 'content/list.js', 'content/forms.js'], {
        window: { location: { search: '?v=video123' } },
        document: { querySelector: () => ({ duration: 100 }) },
        chrome: { runtime: { sendMessage: async message => { sent = message; return { success: true }; } } },
        isAdPlaying: () => false,
        getYouTubeUsername: async () => '@me',
        readCategory: () => 'Other',
        showToast() {},
    });
    page.closeForm = () => {};
    page.loadCitations = () => {};

    const values = {
        timestampStart: '00:00:10', timestampEnd: '00:00:20', citationTitle: 'Title',
        source: 'https://example.com/', description: 'Because',
    };
    const button = { disabled: false };
    const form = {
        dataset,
        querySelector: selector => (selector.startsWith('#') ? { value: values[selector.slice(1)] } : button),
    };
    await page.submitForm({ preventDefault() {}, currentTarget: form }, 'citation');
    assert.strictEqual(sent?.type, 'addCitation');
    return sent.data;
}

test('a response is sent with the ID and the text of its request', async () => {
    const data = await submitCitation({ originalRequest: 'Response to request: Why', requestId: 'r1' });
    assert.strictEqual(data.requestId, 'r1');
    assert.strictEqual(data.description, 'Response to request: Why\n\nBecause');
});

test('an ordinary citation is sent without a request ID', async () => {
    const data = await submitCitation({});
    assert.ok(!('requestId' in data));
    assert.strictEqual(data.description, 'Because');
});

// Loads list.js with one Answered label per request ID, and citations that the test can replace.
function loadList(requestIds) {
    const labels = requestIds.map(requestId => ({ dataset: { requestId }, hidden: true }));
    const page = loadContentScripts(['content/utils.js', 'content/state.js', 'content/list.js'], {
        window: { location: { search: '?v=video123' } },
        document: {
            getElementById: () => ({ isConnected: true }),
            querySelectorAll: () => labels,
        },
        chrome: {
            runtime: {
                sendMessage: async ({ type }) => (type === 'getCitations'
                    ? { success: true, citations: page.citations } : { success: true, votes: {} }),
            },
        },
    });
    page.renderCitations = () => {};
    page.citations = [];
    const answered = () => labels.filter(label => !label.hidden).map(label => label.dataset.requestId);
    return { page, answered };
}

test('requests are answered only while a linked response is loaded', async () => {
    const { page, answered } = loadList(['r1', 'r2']);
    assert.strictEqual(page.isAnswered('r1'), false, 'before citations load');

    page.citations = [{ id: 'c1', requestId: 'r1' }, { id: 'c2', requestId: 'r1' }];
    await page.loadCitations();
    assert.deepEqual(answered(), ['r1']);

    page.citations = [{ id: 'c2', requestId: 'r1' }];
    await page.loadCitations();
    assert.deepEqual(answered(), ['r1'], 'one response is left');

    page.citations = [];
    await page.loadCitations();
    assert.deepEqual(answered(), []);
});

test('responses from before links were saved do not mark a request, but still show both texts', async () => {
    const { page, answered } = loadList(['r1']);
    page.citations = [{ id: 'c1', description: 'Response to request: Why\n\nBecause' }];
    await page.loadCitations();
    assert.deepEqual(answered(), []);

    const html = page.descriptionHtml('Response to request: <b>Why</b>\n\nBecause');
    assert.match(html, /<div class="original-request">&lt;b&gt;Why&lt;\/b&gt;<\/div>/);
    assert.match(html, /<div class="response">Because<\/div>/);
});
