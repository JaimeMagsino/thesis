const test = require('node:test');
const assert = require('node:assert');
const { loadBackground } = require('./helpers');

const VIDEO = 'video123';
const CITATIONS = `citations_${VIDEO}`;
const REQUESTS = `requests_${VIDEO}`;
const REPORTS = `reports_${VIDEO}`;

function plain(value) {
    return JSON.parse(JSON.stringify(value));
}

function citationData(overrides = {}) {
    return {
        videoId: VIDEO,
        citationTitle: 'Source title',
        source: 'https://example.com/article',
        description: 'A note',
        username: 'alice',
        category: 'Science',
        timestampStart: '00:00:10',
        timestampEnd: '00:00:20',
        dateAdded: '2026-01-01T10:00:00.000Z',
        ...overrides,
    };
}

function requestData(overrides = {}) {
    return {
        videoId: VIDEO,
        title: 'Need a source',
        reason: 'Please cite this claim',
        username: 'bob',
        category: 'Science',
        timestampStart: '00:01:00',
        timestampEnd: '00:01:10',
        dateAdded: '2026-01-02T10:00:00.000Z',
        ...overrides,
    };
}

async function addCitation(bg, overrides) {
    const response = plain(await bg.send({ type: 'addCitation', data: citationData(overrides) }));
    assert.strictEqual(response.success, true, response.error);
    return response.id;
}

async function addRequest(bg, overrides) {
    const response = plain(await bg.send({ type: 'addRequest', data: requestData(overrides) }));
    assert.strictEqual(response.success, true, response.error);
    return response.id;
}

function vote(bg, itemId, itemType, voteType) {
    return bg.send({ type: 'updateVotes', videoId: VIDEO, itemId, itemType, voteType }).then(plain);
}

async function citationScore(bg, id) {
    const { citations } = plain(await bg.send({ type: 'getCitations', videoId: VIDEO }));
    return citations.find(citation => citation.id === id).voteScore;
}

test('an added citation and request can be read back with their fields', async () => {
    const bg = loadBackground();
    const citationId = await addCitation(bg);
    const requestId = await addRequest(bg);

    const citationResponse = plain(await bg.send({ type: 'getCitations', videoId: VIDEO }));
    assert.strictEqual(citationResponse.success, true);
    assert.strictEqual(citationResponse.citations.length, 1);
    const [citation] = citationResponse.citations;
    assert.strictEqual(citation.id, citationId);
    assert.strictEqual(citation.citationTitle, 'Source title');
    assert.strictEqual(citation.source, 'https://example.com/article');
    assert.strictEqual(citation.username, 'alice');
    assert.strictEqual(citation.description, 'A note');
    assert.strictEqual(citation.voteScore, 0);
    assert.ok(!Number.isNaN(Date.parse(citation.timestamp)), 'timestamp should be an ISO date');

    const requestResponse = plain(await bg.send({ type: 'getCitationRequests', videoId: VIDEO }));
    assert.strictEqual(requestResponse.success, true);
    assert.strictEqual(requestResponse.requests.length, 1);
    const [request] = requestResponse.requests;
    assert.strictEqual(request.id, requestId);
    assert.strictEqual(request.title, 'Need a source');
    assert.strictEqual(request.reason, 'Please cite this claim');
    assert.strictEqual(request.dateAdded, '2026-01-02T10:00:00.000Z');
    assert.strictEqual(request.voteScore, 0);
});

test('reading a list longer than one page returns every item', async () => {
    const bg = loadBackground();
    const ids = [];
    for (let i = 0; i < 5; i++) {
        ids.push(await addCitation(bg, { citationTitle: `Title ${i}` }));
    }

    const response = plain(await bg.send({ type: 'getCitations', videoId: VIDEO }));
    assert.strictEqual(response.success, true);
    assert.strictEqual(response.citations.length, 5);
    assert.deepEqual(response.citations.map(citation => citation.id).sort(), [...ids].sort());

    const pageRequests = bg.firestore.requests.filter(request => request.method === 'GET' && request.pathname.endsWith(`/${CITATIONS}`));
    assert.strictEqual(pageRequests.length, 3, 'five items at two per page need three list requests');
});

test('an upvote raises the score, and voting up again removes the vote', async () => {
    const bg = loadBackground();
    const id = await addCitation(bg);

    const up = await vote(bg, id, 'citation', 'up');
    assert.strictEqual(up.success, true);
    assert.strictEqual(up.newScore, 1);
    assert.strictEqual(up.newVote, 'up');
    assert.strictEqual(await citationScore(bg, id), 1);

    const removed = await vote(bg, id, 'citation', 'up');
    assert.strictEqual(removed.success, true);
    assert.strictEqual(removed.newScore, 0);
    assert.strictEqual(removed.newVote, null);
    assert.strictEqual(await citationScore(bg, id), 0);
    assert.deepEqual(plain(bg.storage[`citation_votes_uid1_${VIDEO}`]), {});
});

test('switching a vote from up to down lowers the score by two', async () => {
    const bg = loadBackground();
    const id = await addCitation(bg);
    await vote(bg, id, 'citation', 'up');

    const switched = await vote(bg, id, 'citation', 'down');
    assert.strictEqual(switched.success, true);
    assert.strictEqual(switched.newScore, -1);
    assert.strictEqual(switched.newVote, 'down');
    assert.strictEqual(await citationScore(bg, id), -1);
});

test('a vote keeps changes other people made to the score after it was read', async () => {
    const bg = loadBackground();
    const id = await addCitation(bg);
    assert.strictEqual(await citationScore(bg, id), 0);

    bg.firestore.incrementField(CITATIONS, id, 'voteScore', 4); // another user votes after the read

    const result = await vote(bg, id, 'citation', 'up');
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.newScore, 5);
    assert.strictEqual(await citationScore(bg, id), 5);
});

test('two identical votes sent at the same time by one user leave the score where it started', async () => {
    const bg = loadBackground();
    const id = await addCitation(bg);
    bg.firestore.incrementField(CITATIONS, id, 'voteScore', 5);

    const [first, second] = await Promise.all([
        vote(bg, id, 'citation', 'up'),
        vote(bg, id, 'citation', 'up'),
    ]);
    assert.strictEqual(first.success, true);
    assert.strictEqual(second.success, true);
    assert.strictEqual(second.newVote, null);
    assert.strictEqual(await citationScore(bg, id), 5);
    assert.deepEqual(plain(bg.storage[`citation_votes_uid1_${VIDEO}`]), {});
});

test('citation votes and request votes are stored separately', async () => {
    const bg = loadBackground();
    const citationId = await addCitation(bg);
    const requestId = await addRequest(bg);

    await vote(bg, citationId, 'citation', 'up');
    await vote(bg, requestId, 'request', 'down');

    assert.deepEqual(plain(bg.storage[`citation_votes_uid1_${VIDEO}`]), { [citationId]: 'up' });
    assert.deepEqual(plain(bg.storage[`request_votes_uid1_${VIDEO}`]), { [requestId]: 'down' });

    const citationVotes = plain(await bg.send({ type: 'getUserVotes', videoId: VIDEO, itemType: 'citation' }));
    const requestVotes = plain(await bg.send({ type: 'getUserVotes', videoId: VIDEO, itemType: 'request' }));
    assert.deepEqual(citationVotes.votes, { [citationId]: 'up' });
    assert.deepEqual(requestVotes.votes, { [requestId]: 'down' });

    const { requests } = plain(await bg.send({ type: 'getCitationRequests', videoId: VIDEO }));
    assert.strictEqual(requests.find(request => request.id === requestId).voteScore, -1);
    assert.strictEqual(await citationScore(bg, citationId), 1);
});

test('each vote is saved in the database under the voter, and removed with it', async () => {
    const bg = loadBackground();
    const id = await addCitation(bg);
    const votes = `${CITATIONS}/${id}/votes`;

    await vote(bg, id, 'citation', 'down');
    assert.deepEqual(bg.firestore.getDocument(votes, 'uid1'), { value: -1 });
    await vote(bg, id, 'citation', 'down');
    assert.deepEqual(bg.firestore.listIds(votes), []);
});

test('a vote that this browser forgot is not counted twice', async () => {
    const bg = loadBackground();
    const id = await addCitation(bg);
    await vote(bg, id, 'citation', 'up');
    delete bg.storage[`citation_votes_uid1_${VIDEO}`];

    const again = await vote(bg, id, 'citation', 'up');
    assert.deepEqual([again.success, again.newScore, again.newVote], [true, 1, 'up']);
});

test('voting on a missing item reports failure and stores no vote', async () => {
    const bg = loadBackground();
    const result = await vote(bg, 'missing-id', 'citation', 'up');

    assert.strictEqual(result.success, false);
    assert.ok(result.error, 'an error message should be returned');
    assert.strictEqual(bg.storage[`citation_votes_uid1_${VIDEO}`]?.['missing-id'], undefined);
    assert.deepEqual(bg.firestore.listIds(CITATIONS), []);
});

test('the browser that added a citation owns it and can delete it', async () => {
    const bg = loadBackground();
    const id = await addCitation(bg);
    const { citations } = plain(await bg.send({ type: 'getCitations', videoId: VIDEO }));
    assert.strictEqual(citations[0].isOwn, true);

    const result = plain(await bg.send({ type: 'deleteCitation', citationId: id, videoId: VIDEO }));
    assert.strictEqual(result.success, true);
    assert.deepEqual(bg.firestore.listIds(CITATIONS), []);
});

test('citations from other browsers, or without an owner, are not marked as own', async () => {
    const bg = loadBackground();
    await addCitation(bg);
    bg.firestore.addDocument(CITATIONS, 'other', { citationTitle: { stringValue: 'x' }, ownerUid: { stringValue: 'someone' }, isOwn: { booleanValue: true } });
    bg.firestore.addDocument(CITATIONS, 'old', { citationTitle: { stringValue: 'x' }, username: { stringValue: 'alice' } });

    const { citations } = plain(await bg.send({ type: 'getCitations', videoId: VIDEO }));
    assert.strictEqual(citations.filter(citation => citation.isOwn).length, 1);
    assert.strictEqual(citations.find(citation => citation.id === 'other').isOwn, false);
    assert.strictEqual(citations.find(citation => citation.id === 'old').isOwn, false);
});

test('a response keeps the ID of its request, and other citations have none', async () => {
    const bg = loadBackground();
    const requestId = await addRequest(bg);
    const response = await addCitation(bg, { requestId });
    const ordinary = await addCitation(bg);
    bg.firestore.addDocument(CITATIONS, 'old', {
        citationTitle: { stringValue: 'x' }, description: { stringValue: 'Response to request: Why\n\nBecause' }
    });

    const { citations } = plain(await bg.send({ type: 'getCitations', videoId: VIDEO }));
    const byId = id => citations.find(citation => citation.id === id);
    assert.strictEqual(byId(response).requestId, requestId);
    assert.ok(!('requestId' in byId(ordinary)));
    assert.ok(!('requestId' in byId('old')));
    assert.ok(!('requestId' in bg.firestore.getDocument(CITATIONS, ordinary)));
});

test('the browser that added a request owns it and can delete it, and responses stay', async () => {
    const bg = loadBackground();
    const id = await addRequest(bg);
    const response = await addCitation(bg, { requestId: id });
    const { requests } = plain(await bg.send({ type: 'getCitationRequests', videoId: VIDEO }));
    assert.strictEqual(requests[0].isOwn, true);

    const result = plain(await bg.send({ type: 'deleteRequest', requestId: id, videoId: VIDEO }));
    assert.strictEqual(result.success, true);
    assert.deepEqual(bg.firestore.listIds(REQUESTS), []);
    assert.deepEqual(bg.firestore.listIds(CITATIONS), [response]);
});

test('requests from other browsers, or without an owner, are not marked as own', async () => {
    const bg = loadBackground();
    const own = await addRequest(bg);
    bg.firestore.addDocument(REQUESTS, 'other', { title: { stringValue: 'x' }, ownerUid: { stringValue: 'someone' }, isOwn: { booleanValue: true } });
    bg.firestore.addDocument(REQUESTS, 'old', { title: { stringValue: 'x' }, username: { stringValue: 'bob' } });

    const { requests } = plain(await bg.send({ type: 'getCitationRequests', videoId: VIDEO }));
    assert.deepEqual(requests.filter(request => request.isOwn).map(request => request.id), [own]);

    // A browser that never signed in owns nothing, not even requests without an owner.
    delete bg.storage.firebaseAuth;
    const visitor = plain(await bg.send({ type: 'getCitationRequests', videoId: VIDEO }));
    assert.ok(visitor.requests.every(request => request.isOwn === false));
});

test('reading does not sign in, and never changes old citations', async () => {
    const bg = loadBackground();
    bg.firestore.addDocument(CITATIONS, 'old', { source: { stringValue: 'Old title' } });

    const { citations } = plain(await bg.send({ type: 'getCitations', videoId: VIDEO }));
    assert.strictEqual(citations[0].citationTitle, 'Old title');
    assert.strictEqual(citations[0].source, undefined);
    assert.strictEqual(bg.firestore.signIns.signUp, 0);
    assert.ok(bg.firestore.requests.every(request => request.method === 'GET'));
});

test('changes made at the same moment share one sign-in and carry its token', async () => {
    const bg = loadBackground();
    await Promise.all([addCitation(bg), addRequest(bg), addCitation(bg)]);

    assert.strictEqual(bg.firestore.signIns.signUp, 1);
    const changes = bg.firestore.requests.filter(request => request.method !== 'GET');
    assert.ok(changes.length === 3 && changes.every(request => request.headers.Authorization === 'Bearer token1'));
});

function expiredSignIn() {
    return { firebaseAuth: { uid: 'uid1', idToken: 'old', refreshToken: 'refresh', expiresAt: Date.now() - 1000 } };
}

test('an expired sign-in is renewed and keeps the same owner', async () => {
    const bg = loadBackground({ storage: expiredSignIn() });
    const id = await addCitation(bg);

    assert.deepEqual(plain(bg.firestore.signIns), { signUp: 0, refresh: 1 });
    assert.strictEqual(bg.firestore.getDocument(CITATIONS, id).ownerUid, 'uid1');
    assert.strictEqual(bg.storage.firebaseAuth.idToken, 'refreshed');
});

test('a sign-in is only replaced when Firebase says it no longer exists', async () => {
    const gone = loadBackground({ storage: expiredSignIn() });
    gone.firestore.failRefreshWith('USER_NOT_FOUND');
    await addCitation(gone);
    assert.strictEqual(gone.firestore.signIns.signUp, 1);

    const busy = loadBackground({ storage: expiredSignIn() });
    busy.firestore.failRefreshWith('INTERNAL_ERROR');
    const result = plain(await busy.send({ type: 'addCitation', data: citationData() }));
    assert.strictEqual(result.success, false);
    assert.strictEqual(busy.firestore.signIns.signUp, 0);
    assert.strictEqual(busy.storage.firebaseAuth.uid, 'uid1');
});

test('a report is saved with its item, reason and a pending status', async () => {
    const bg = loadBackground();
    const result = plain(await bg.send({
        type: 'reportItem',
        data: { videoId: VIDEO, itemId: 'c1', itemType: 'citation', reason: 'spam', additionalInfo: 'details here' },
    }));
    assert.strictEqual(result.success, true);
    assert.strictEqual(typeof result.reportId, 'string');

    const report = bg.firestore.getDocument(REPORTS, result.reportId);
    assert.strictEqual(report.videoId, VIDEO);
    assert.strictEqual(report.itemId, 'c1');
    assert.strictEqual(report.itemType, 'citation');
    assert.strictEqual(report.reason, 'spam');
    assert.strictEqual(report.additionalInfo, 'details here');
    assert.strictEqual(report.status, 'pending');
    assert.ok(!Number.isNaN(Date.parse(report.timestamp)), 'timestamp should be an ISO date');
});

test('a report without a reason fails and saves nothing', async () => {
    const bg = loadBackground();
    const result = plain(await bg.send({
        type: 'reportItem',
        data: { videoId: VIDEO, itemId: 'c1', itemType: 'citation', reason: '' },
    }));
    assert.strictEqual(result.success, false);
    assert.strictEqual(result.error, 'Missing required fields for report');
    assert.deepEqual(bg.firestore.listIds(REPORTS), []);
});

test('a video ID containing a slash cannot change the request path', async () => {
    const bg = loadBackground();
    const videoId = 'abc/../../other';
    const prefix = '/v1/projects/test-project/databases/(default)/documents/';

    const added = plain(await bg.send({
        type: 'addCitation',
        data: citationData({ videoId }),
    }));
    assert.strictEqual(added.success, true, added.error);

    const listed = plain(await bg.send({ type: 'getCitations', videoId }));
    assert.strictEqual(listed.success, true);
    assert.strictEqual(listed.citations.length, 1);

    assert.ok(bg.firestore.requests.length >= 2);
    for (const request of bg.firestore.requests) {
        assert.ok(request.pathname.startsWith(prefix), `unexpected path ${request.pathname}`);
        const collectionPart = request.pathname.slice(prefix.length);
        assert.ok(!collectionPart.includes('/'), `the video ID added path segments: ${collectionPart}`);
        assert.strictEqual(collectionPart, 'citations_abc%2F..%2F..%2Fother');
    }
});
