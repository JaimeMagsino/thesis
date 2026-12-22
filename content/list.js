// Loading, sorting and showing citations and requests.

const RESPONSE_PREFIX = 'Response to request:';

function sortItems(items, sortBy) {
    const isCurrent = item =>
        currentTime >= parseTimestamp(item.timestampStart) && currentTime <= parseTimestamp(item.timestampEnd);
    const time = item => new Date(item.dateAdded).getTime() || 0;
    const score = item => Number(item.voteScore) || 0;
    const compare = (a, b) =>
        (sortBy === 'upvotes' ? score(b) - score(a) : 0) || time(b) - time(a);

    // Items for the moment being watched always come first.
    return [
        ...items.filter(isCurrent).sort(compare),
        ...items.filter(item => !isCurrent(item)).sort(compare)
    ];
}

function setCounter(id, count) {
    const counter = document.getElementById(id);
    if (counter) counter.textContent = count;
}

async function loadCitations() {
    const videoId = getVideoId();
    const container = document.getElementById('citations-container');
    if (!container || !videoId) return;

    try {
        const [{ citations }, { votes }] = await Promise.all([
            sendToBackground({ type: 'getCitations', videoId }),
            sendToBackground({ type: 'getUserVotes', videoId, itemType: 'citation' })
        ]);
        // The user may have moved to another video, or YouTube may have rebuilt the panel.
        if (videoId !== getVideoId() || !container.isConnected) return;

        setCounter('citations-counter', citations.length);
        const next = citations.map(item => ({ ...item, userVote: votes[item.id] || null }));
        if (JSON.stringify(next) !== JSON.stringify(currentCitations)) {
            currentCitations = next;
            renderCitations();
            updateAnsweredLabels();
        }
    } catch (error) {
        console.error('Error loading citations:', error);
        if (currentCitations === null) showListMessage(container, 'Citations could not be loaded. Please reload the page.');
    }
}

async function loadCitationRequests() {
    const videoId = getVideoId();
    const container = document.getElementById('citation-requests-container');
    if (!container || !videoId) return;

    try {
        const [{ requests }, { votes }] = await Promise.all([
            sendToBackground({ type: 'getCitationRequests', videoId }),
            sendToBackground({ type: 'getUserVotes', videoId, itemType: 'request' })
        ]);
        if (videoId !== getVideoId() || !container.isConnected) return;

        setCounter('requests-counter', requests.length);
        const next = requests.map(item => ({ ...item, userVote: votes[item.id] || null }));
        if (JSON.stringify(next) !== JSON.stringify(currentRequests)) {
            currentRequests = next;
            renderRequests();
        }
    } catch (error) {
        console.error('Error loading citation requests:', error);
        if (currentRequests === null) showListMessage(container, 'Requests could not be loaded. Please reload the page.');
    }
}

function showListMessage(container, text) {
    const message = document.createElement('p');
    message.className = 'no-items-message';
    message.textContent = text;
    container.replaceChildren(message);
}

function renderCitations() {
    renderList('citations-container', currentCitations, createCitationElement, 'No citations found for this video.');
}

function renderRequests() {
    renderList('citation-requests-container', currentRequests, createRequestElement, 'No citation requests available.');
}

// A request is answered when a loaded citation is linked to it. Responses from before links were
// saved have no requestId, so they don't count.
function isAnswered(requestId) {
    return (currentCitations || []).some(citation => citation.requestId === requestId);
}

// Citations can load or change after the requests are drawn. This leaves the cards in place.
function updateAnsweredLabels() {
    document.querySelectorAll('#citation-requests-container .answered-badge').forEach(label => {
        label.hidden = !isAnswered(label.dataset.requestId);
    });
}

// Redraws both lists, e.g. after changing the sort order or filter.
function renderLists() {
    renderCitations();
    renderRequests();
}

function renderList(containerId, items, createElement, emptyText) {
    const container = document.getElementById(containerId);
    if (!container || !items) return;

    const visible = filterByCategory(items);
    if (visible.length === 0) {
        showListMessage(container, items.length === 0 ? emptyText : 'Nothing matches this filter.');
        return;
    }
    container.replaceChildren(...sortItems(visible, currentSortOption).map(createElement));
    arrangeByPlayback(container, true);
}

// Marks the items for the current moment and keeps them in their own section at the top.
function arrangeByPlayback(container, force = false) {
    const items = [...container.querySelectorAll('.citation-item')];
    if (items.length === 0) return;

    let changed = force;
    items.forEach(item => {
        if (!force && item.matches(':hover')) return; // don't move a card under the mouse
        const active = currentTime >= Number(item.dataset.start) && currentTime <= Number(item.dataset.end);
        if (active !== item.classList.contains('active-citation')) {
            item.classList.toggle('active-citation', active);
            changed = true;
        }
    });
    if (!changed) return;

    const header = text => {
        const el = document.createElement('div');
        el.className = 'section-header';
        el.textContent = text;
        return el;
    };
    const compare = (a, b) =>
        (currentSortOption === 'upvotes' ? Number(b.dataset.score) - Number(a.dataset.score) : 0)
        || Number(b.dataset.added) - Number(a.dataset.added);
    const active = items.filter(item => item.classList.contains('active-citation')).sort(compare);
    const other = items.filter(item => !item.classList.contains('active-citation')).sort(compare);
    const otherTitle = container.id === 'citations-container' ? 'Other Citations' : 'Other Requests';

    container.replaceChildren(
        ...(active.length ? [header('Current Timestamps'), ...active] : []),
        ...(other.length ? [header(otherTitle), ...other] : [])
    );
}

function updateHighlighting() {
    for (const id of ['citations-container', 'citation-requests-container']) {
        const container = document.getElementById(id);
        if (container && container.style.display !== 'none') arrangeByPlayback(container);
    }
}

// Older and newer responses both store the request text in the description.
function descriptionHtml(description) {
    const text = String(description ?? '');
    if (!text.startsWith(RESPONSE_PREFIX)) return escapeHtml(text);

    const separator = text.indexOf('\n\n');
    const request = (separator === -1 ? text : text.slice(0, separator)).replace(RESPONSE_PREFIX, '').trim();
    const response = separator === -1 ? text : text.slice(separator + 2).trim();
    return `
        <div class="original-request">${escapeHtml(request)}</div>
        <div class="response">${escapeHtml(response)}</div>`;
}

// Shared layout for citation and request cards. Everything from the database is escaped here.
function createCard(item, itemType, { title, body, buttons }) {
    const isCitation = itemType === 'citation';
    const card = document.createElement('div');
    card.className = 'citation-item';
    card.dataset.start = parseTimestamp(item.timestampStart);
    card.dataset.end = parseTimestamp(item.timestampEnd);
    card.dataset.score = Number(item.voteScore) || 0;
    card.dataset.added = new Date(item.dateAdded).getTime() || 0;

    const timestamp = value =>
        `<button type="button" class="timestamp-link" title="Play from here" data-time="${parseTimestamp(value)}">${escapeHtml(value)}</button>`;

    card.innerHTML = `
        <div class="card-layout">
            <div class="${isCitation ? 'citation-title' : 'request-title'}">${escapeHtml(title)}</div>
            <div class="card-body">
                <div class="time-range">
                    ${timestamp(item.timestampStart)}
                    <span class="time-separator">to</span>
                    ${timestamp(item.timestampEnd)}
                </div>
                <div class="${isCitation ? 'citation-meta' : 'request-meta'}">
                    <span>${usernameHtml(item.username)}</span>
                    <span>•</span>
                    <span>${formatDate(item.dateAdded)}</span>
                    ${categoryBadgeHtml(item)}
                </div>
                ${body}
            </div>
            <div class="card-footer">
                <div class="vote-controls">
                    <button class="vote-btn upvote-btn"><span class="vote-icon">▲</span></button>
                    <span class="vote-score"></span>
                    <button class="vote-btn downvote-btn"><span class="vote-icon">▼</span></button>
                </div>
                <div class="action-buttons">
                    ${buttons}
                    <button class="action-btn report-btn" title="Report ${itemType}">Report</button>
                </div>
            </div>
        </div>`;

    card.querySelectorAll('.timestamp-link').forEach(link => {
        link.addEventListener('click', () => {
            const video = document.querySelector('video');
            if (!video) return;
            video.currentTime = Number(link.dataset.time);
            video.play();
        });
    });

    const controls = card.querySelector('.vote-controls');
    controls.dataset.itemId = item.id;
    applyVoteToControls(controls, item.userVote, Number(item.voteScore) || 0);
    controls.querySelector('.upvote-btn').addEventListener('click', () => handleVote(item.id, 'up', itemType));
    controls.querySelector('.downvote-btn').addEventListener('click', () => handleVote(item.id, 'down', itemType));
    card.querySelector('.report-btn').addEventListener('click', () => showReportDialog(item.id, itemType));
    return card;
}

function createCitationElement(citation) {
    // The oldest citations kept their title in "source", so don't show the same text twice.
    const source = citation.source === citation.citationTitle && !safeUrl(citation.source) ? '' : citation.source;
    const card = createCard(citation, 'citation', {
        title: citation.citationTitle || 'Untitled Citation',
        body: `<div class="citation-description">${descriptionHtml(citation.description)}</div>${sourceHtml(source)}`,
        buttons: citation.isOwn
            ? '<button class="action-btn delete-btn" title="Delete citation">Delete</button>' : ''
    });
    card.querySelector('.delete-btn')?.addEventListener('click', () => deleteCitation(citation.id));
    return card;
}

function createRequestElement(request) {
    const card = createCard(request, 'request', {
        title: request.title || 'Untitled Request',
        body: `<div class="request-description">${escapeHtml(request.reason)}</div>`,
        buttons: `
            <button class="action-btn respond-btn" title="Respond with Citation">Respond</button>
            ${request.isOwn ? '<button class="action-btn delete-btn" title="Delete request">Delete</button>' : ''}`
    });
    const answered = document.createElement('span');
    answered.className = 'category-badge answered-badge';
    answered.textContent = 'Answered';
    answered.dataset.requestId = request.id;
    answered.hidden = !isAnswered(request.id);
    card.querySelector('.request-meta').append(answered);

    card.querySelector('.respond-btn').addEventListener('click', () => respondWithCitation(request));
    card.querySelector('.delete-btn')?.addEventListener('click', () => deleteRequest(request.id));
    return card;
}

async function deleteCitation(citationId) {
    const confirmed = await showConfirm(
        'Are you sure you want to delete this citation? This action cannot be undone.',
        { confirmText: 'Delete', danger: true }
    );
    if (!confirmed) return;

    try {
        await sendToBackground({ type: 'deleteCitation', citationId, videoId: getVideoId() });
        showToast('Citation deleted.', 'success');
        loadCitations();
    } catch (error) {
        console.error('Error deleting citation:', error);
        showToast(error.message || 'Failed to delete citation. Please try again.', 'error');
    }
}

async function deleteRequest(requestId) {
    const confirmed = await showConfirm(
        'Are you sure you want to delete this request? Responses to it will stay in the Citations tab. This action cannot be undone.',
        { confirmText: 'Delete', danger: true }
    );
    if (!confirmed) return;

    try {
        await sendToBackground({ type: 'deleteRequest', requestId, videoId: getVideoId() });
        showToast('Request deleted.', 'success');
        loadCitationRequests();
    } catch (error) {
        console.error('Error deleting request:', error);
        showToast(error.message || 'Failed to delete request. Please try again.', 'error');
    }
}
