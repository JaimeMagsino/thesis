// The main things people do in the panel, tried in a real browser. Start with: npm run test:e2e

const { test, expect, openVideo, seedCitation, seedRequest, VIDEO_ID } = require('./extension');

const CITATIONS = `citations_${VIDEO_ID}`;
const REQUESTS = `requests_${VIDEO_ID}`;

const citationCard = (page, text) => page.locator('#citations-container .citation-item', { hasText: text });
const requestCard = (page, text) => page.locator('#citation-requests-container .citation-item', { hasText: text });
const openRequests = page => page.locator('#citation-requests-btn').click();
const openCitations = page => page.locator('#citations-btn').click();

// Fills in the open form. The keys are the ids of the fields.
async function fillForm(form, values) {
    for (const [id, value] of Object.entries(values)) await form.locator(`#${id}`).fill(value);
}

async function addCitation(page, values = {}) {
    await openCitations(page);
    await page.locator('#add-item-btn').click();
    const form = page.locator('#citation-form');
    await fillForm(form, {
        citationTitle: 'My citation', timestampStart: '00:00:10', timestampEnd: '00:00:20',
        source: 'https://example.com/mine', description: 'My description', ...values
    });
    await form.locator('#category').selectOption('Scientific Claim');
    await form.locator('button[type="submit"]').click();
    await expect(page.getByText('Citation added successfully!')).toBeVisible();
    await expect(form).toHaveCount(0);
}

test('the panel appears and lists citations and requests', async ({ page, database }) => {
    seedCitation(database, 'c1', { citationTitle: 'First citation', category: 'Historical Claim' });
    seedCitation(database, 'c2', { citationTitle: 'Second citation' });
    seedCitation(database, 'c3', { citationTitle: 'Third citation' });
    seedRequest(database, 'r1', { title: 'First request' });
    await openVideo(page);

    await expect(page.locator('#citations-counter')).toHaveText('3');
    await expect(page.locator('#requests-counter')).toHaveText('1');
    await expect(page.locator('#citations-container .citation-item')).toHaveCount(3);

    const card = citationCard(page, 'First citation');
    await expect(card).toContainText('What the source says');
    await expect(card).toContainText('@someone');
    await expect(card).toContainText('00:01:00');
    await expect(card).toContainText('Historical Claim');
    await expect(card.getByRole('link', { name: 'https://example.com/source' })).toBeVisible();

    await openRequests(page);
    await expect(requestCard(page, 'First request')).toContainText('Why a source is needed');
    await expect(page.locator('#citations-container')).toBeHidden();
});

test('the panel says so when there is nothing to list', async ({ page }) => {
    await openVideo(page);
    await expect(page.locator('#citations-container')).toHaveText('No citations found for this video.');
    await openRequests(page);
    await expect(page.locator('#citation-requests-container')).toHaveText('No citation requests available.');
});

test('adding a citation saves it and shows it in the list', async ({ page, database }) => {
    await openVideo(page);
    await addCitation(page);

    const card = citationCard(page, 'My citation');
    await expect(card).toContainText('My description');
    await expect(card).toContainText('@tester');
    await expect(card).toContainText('Scientific Claim');
    await expect(page.locator('#citations-counter')).toHaveText('1');

    const [id] = database.listIds(CITATIONS);
    expect(database.getDocument(CITATIONS, id)).toMatchObject({
        citationTitle: 'My citation', source: 'https://example.com/mine', description: 'My description',
        timestampStart: '00:00:10', timestampEnd: '00:00:20', category: 'Scientific Claim',
        username: '@tester', videoId: VIDEO_ID, voteScore: 0
    });
});

test('a citation that ends after the video is refused', async ({ page, database }) => {
    await openVideo(page);
    await page.locator('#add-item-btn').click();
    const form = page.locator('#citation-form');
    await fillForm(form, {
        citationTitle: 'Too late', timestampStart: '00:00:10', timestampEnd: '00:10:01',
        source: 'https://example.com/', description: 'Text'
    });
    await form.locator('button[type="submit"]').click();

    await expect(page.getByRole('alert')).toContainText('cannot exceed video duration (00:10:00)');
    await expect(form.locator('#citationTitle')).toHaveValue('Too late');
    expect(database.listIds(CITATIONS)).toEqual([]);
});

test('adding a request saves it and shows it in the list', async ({ page, database }) => {
    await openVideo(page);
    await openRequests(page);
    await page.locator('#add-item-btn').click();
    const form = page.locator('#request-form');
    await fillForm(form, {
        title: 'My request', timestampStart: '00:00:30', timestampEnd: '00:00:40', reason: 'Is this true?'
    });
    await form.locator('button[type="submit"]').click();

    await expect(page.getByText('Citation request submitted successfully!')).toBeVisible();
    await expect(form).toHaveCount(0);
    await expect(requestCard(page, 'My request')).toContainText('Is this true?');
    await expect(page.locator('#requests-counter')).toHaveText('1');

    const [id] = database.listIds(REQUESTS);
    expect(database.getDocument(REQUESTS, id)).toMatchObject({
        title: 'My request', reason: 'Is this true?', timestampStart: '00:00:30', timestampEnd: '00:00:40',
        username: '@tester', videoId: VIDEO_ID, voteScore: 0
    });
});

test('responding to a request adds a citation that shows the request', async ({ page, database }) => {
    seedRequest(database, 'r1', { title: 'Needs a source', reason: 'Where is this from?' });
    await openVideo(page);
    await openRequests(page);
    await requestCard(page, 'Needs a source').locator('.respond-btn').click();

    const form = page.locator('#citation-form');
    await expect(form.locator('.original-request')).toHaveText('Where is this from?');
    await expect(form.locator('#citationTitle')).toHaveValue('Needs a source');
    await expect(form.locator('#timestampStart')).toHaveValue('00:01:00');
    await expect(form.locator('#timestampEnd')).toHaveValue('00:02:00');
    await fillForm(form, { source: 'https://example.com/answer', description: 'It is from here.' });
    await form.locator('button[type="submit"]').click();

    const card = citationCard(page, 'Needs a source');
    await expect(card.locator('.original-request')).toHaveText('Where is this from?');
    await expect(card.locator('.response')).toHaveText('It is from here.');
    expect(database.listIds(CITATIONS)).toHaveLength(1);
    expect(database.listIds(REQUESTS)).toEqual(['r1']);
});

for (const type of ['citation', 'request']) {
    test(`voting on a ${type} can be done, changed, removed, and is remembered`, async ({ page, database }) => {
        const collection = type === 'citation' ? CITATIONS : REQUESTS;
        if (type === 'citation') seedCitation(database, 'item', { citationTitle: 'Vote here', voteScore: 3 });
        else seedRequest(database, 'item', { title: 'Vote here', voteScore: 3 });

        const card = (type === 'citation' ? citationCard : requestCard)(page, 'Vote here');
        const up = card.locator('.upvote-btn');
        const down = card.locator('.downvote-btn');
        const open = async () => {
            await openVideo(page);
            if (type === 'request') await openRequests(page);
            await expect(card).toBeVisible();
        };
        // The score changes at once, but clicks are ignored until the vote is saved and the list is
        // drawn again. So mark the old card and wait until it is gone.
        const vote = async (button, score) => {
            await card.evaluate(element => { element.dataset.beforeVote = 'true'; });
            await button.click();
            await expect(page.locator('[data-before-vote]')).toHaveCount(0);
            await expect(card.locator('.vote-score')).toHaveText(String(score));
            expect(database.getDocument(collection, 'item').voteScore).toBe(score);
        };

        await open();
        await expect(card.locator('.vote-score')).toHaveText('3');
        await vote(up, 4);
        await expect(up).toHaveClass(/\bvoted\b/);
        await vote(down, 2);
        await expect(down).toHaveClass(/\bvoted\b/);
        await expect(up).not.toHaveClass(/\bvoted\b/);

        await open(); // loads the page again
        await expect(card.locator('.vote-score')).toHaveText('2');
        await expect(down).toHaveClass(/\bvoted\b/);
        await vote(down, 3);
        await expect(down).not.toHaveClass(/\bvoted\b/);
        expect(database.listIds(`${collection}/item/votes`)).toEqual([]);
    });
}

test('people can delete their own citation, and only their own', async ({ page, database }) => {
    seedCitation(database, 'theirs', { citationTitle: 'Their citation' });
    await openVideo(page);
    await addCitation(page);

    const mine = citationCard(page, 'My citation');
    const theirs = citationCard(page, 'Their citation');
    await expect(mine).toBeVisible();
    await expect(theirs.locator('.report-btn')).toBeVisible();
    await expect(theirs.locator('.delete-btn')).toHaveCount(0);

    const dialog = page.getByRole('dialog');
    await mine.locator('.delete-btn').click();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(mine).toBeVisible();
    expect(database.listIds(CITATIONS)).toHaveLength(2);

    await mine.locator('.delete-btn').click();
    await dialog.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('Citation deleted.')).toBeVisible();
    await expect(mine).toHaveCount(0);
    await expect(theirs).toBeVisible();
    await expect(page.locator('#citations-counter')).toHaveText('1');
    expect(database.listIds(CITATIONS)).toEqual(['theirs']);
});

test('HTML in what people write is shown as text', async ({ page, database }) => {
    // If this ever became real HTML, the browser would add the elements and run the script.
    const html = name => `<b class="injected">${name}</b><img class="injected" src="x" onerror="document.title='hacked'">`;
    const text = {
        username: `@${html('user')}`, category: html('category'), timestampStart: html('start'), timestampEnd: html('end')
    };
    seedCitation(database, 'c1', {
        ...text, citationTitle: html('title'), source: html('source'), description: html('description')
    });
    seedCitation(database, 'c2', {
        citationTitle: 'A response', source: `https://example.com/"><b class="injected">link</b>`,
        description: `Response to request: ${html('question')}\n\n${html('answer')}`
    });
    seedCitation(database, 'c3', { citationTitle: 'A script link', source: 'javascript:document.title="hacked"' });
    seedRequest(database, 'r1', { ...text, title: html('title'), reason: html('reason') });
    await openVideo(page);

    const citation = page.locator('#citations-container .citation-item', { has: page.getByText(html('title')) });
    for (const name of ['title', 'source', 'description', 'user', 'start', 'end']) {
        await expect(citation).toContainText(html(name));
    }
    const response = citationCard(page, 'A response');
    await expect(response.locator('.original-request')).toHaveText(html('question'));
    await expect(response.locator('.response')).toHaveText(html('answer'));
    const scriptLink = citationCard(page, 'A script link');
    await expect(scriptLink.locator('.citation-source')).toHaveText('javascript:document.title="hacked"');
    await expect(scriptLink.locator('.citation-source a')).toHaveCount(0);

    // The same for text typed into the form.
    await addCitation(page, { citationTitle: html('typed title'), description: html('typed description') });
    await expect(citationCard(page, html('typed title'))).toContainText(html('typed description'));

    await openRequests(page);
    const request = page.locator('#citation-requests-container .citation-item');
    for (const name of ['title', 'reason', 'user', 'start', 'end']) {
        await expect(request).toContainText(html(name));
    }
    await request.locator('.respond-btn').click();
    await expect(page.locator('#citation-form .original-request')).toHaveText(html('reason'));

    await expect(page.locator('.injected')).toHaveCount(0);
    await expect(page).toHaveTitle('Fake watch page');
});

test('requests to anywhere else are stopped and reported', async ({ page, context, unexpectedRequests }) => {
    await openVideo(page);
    const [worker] = context.serviceWorkers();
    const status = await worker.evaluate(async () => (await fetch('https://example.com/from-worker')).status);
    expect(status).toBe(500);
    await page.evaluate(() => fetch('https://example.com/from-page').catch(() => {}));

    // Taking them off the list keeps this test from failing for what it did on purpose.
    const reported = unexpectedRequests.splice(0);
    expect(reported).toHaveLength(2);
    expect(reported[0]).toContain('https://example.com/from-worker');
    expect(reported[1]).toContain('https://example.com/from-page');
});
