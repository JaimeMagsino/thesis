// The "Add Citation" and "Add Request" forms.

const FORM_PAGES = {
    citation: { page: 'youtube_extension_citation.html', id: 'citation-form', label: 'Add Citation' },
    request: { page: 'youtube_extension_request.html', id: 'request-form', label: 'Add Request' }
};
let formLoadCount = 0;

function activeFormType() {
    return document.getElementById('citation-requests-container')?.style.display === 'block' ? 'request' : 'citation';
}

function closeForm() {
    formLoadCount++; // ignore a form that is still loading
    clearTimeline();
    const container = document.getElementById('add-form-container');
    if (container) {
        container.style.display = 'none';
        container.replaceChildren();
    }
    const button = document.getElementById('add-item-btn');
    if (button) button.textContent = `+ ${FORM_PAGES[activeFormType()].label}`;
}

// Switches to the right tab, loads the form and fills in the given fields ({ fieldId: value }).
// Resolves to the form, or null if it was closed or replaced while loading.
async function openForm(type, values = {}) {
    const { page, id } = FORM_PAGES[type];
    selectTab(type);
    const load = ++formLoadCount;

    const html = await (await fetch(chrome.runtime.getURL(page))).text();
    const container = document.getElementById('add-form-container');
    if (!container || load !== formLoadCount) return null;

    // Only the heading and form: the rest of the file is for opening it as a page.
    const formPage = new DOMParser().parseFromString(html, 'text/html');
    container.replaceChildren(formPage.querySelector('h2'), formPage.getElementById(id));
    container.style.display = 'block';
    document.getElementById('add-item-btn').textContent = 'Close form';

    const form = document.getElementById(id);
    form.querySelector('button[type="submit"]').classList.add('submit-btn');
    addCategoryField(form);
    addCancelButton(form, closeForm);

    for (const [field, value] of Object.entries(values)) {
        const el = form.querySelector(`#${field}`);
        if (el) el.value = value;
    }
    form.addEventListener('submit', event => submitForm(event, type));
    return form;
}

async function submitForm(event, type) {
    event.preventDefault();
    const form = event.currentTarget;
    const field = name => form.querySelector(`#${name}`).value.trim();
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn.disabled) return;
    submitBtn.disabled = true;

    try {
        if (isAdPlaying()) throw new Error('Please wait for the ad to finish, then submit again.');
        const videoDuration = Math.floor(document.querySelector('video')?.duration || 0);
        if (!videoDuration) throw new Error('Could not determine video duration. Please try again.');

        const username = await getYouTubeUsername();
        if (!username) throw new Error(`You must be logged in to submit a ${type}. Please log in to your YouTube account.`);

        const timestampStart = field('timestampStart');
        const timestampEnd = field('timestampEnd');
        validateTimestamps(timestampStart, timestampEnd, videoDuration);

        const data = {
            videoId: getVideoId(),
            timestampStart,
            timestampEnd,
            username,
            category: readCategory(form),
            dateAdded: new Date().toISOString()
        };

        if (type === 'citation') {
            const source = safeUrl(field('source'));
            if (!source) throw new Error('Please enter a valid source URL starting with http:// or https://');
            const original = form.dataset.originalRequest;
            data.citationTitle = field('citationTitle');
            data.source = source;
            data.description = original ? `${original}\n\n${field('description')}` : field('description');
            // Links a response to its request. Left out of ordinary citations.
            if (form.dataset.requestId) data.requestId = form.dataset.requestId;
            await sendToBackground({ type: 'addCitation', data });
            closeForm();
            showToast('Citation added successfully!', 'success');
            loadCitations();
        } else {
            data.title = field('title');
            data.reason = field('reason');
            await sendToBackground({ type: 'addRequest', data });
            closeForm();
            showToast('Citation request submitted successfully!', 'success');
            loadCitationRequests();
        }
    } catch (error) {
        console.error(`Error submitting ${type}:`, error);
        showToast(error.message || `Error submitting ${type}. Please try again.`, 'error');
    } finally {
        submitBtn.disabled = false;
    }
}

function validateTimestamps(startTime, endTime, videoDuration) {
    const format = /^\d{2}:[0-5]\d:[0-5]\d$/;
    if (!format.test(startTime) || !format.test(endTime)) {
        throw new Error('Please enter timestamps in the format HH:MM:SS (e.g., 00:15:30)');
    }
    if (parseTimestamp(startTime) >= parseTimestamp(endTime)) {
        throw new Error('Start timestamp must be less than end timestamp');
    }
    if (parseTimestamp(endTime) > videoDuration) {
        throw new Error(`End timestamp cannot exceed video duration (${formatTime(videoDuration)})`);
    }
}

// Opens the citation form with the request's details filled in and its text shown for reference.
async function respondWithCitation(request) {
    const form = await openForm('citation', {
        citationTitle: request.title || '',
        timestampStart: request.timestampStart,
        timestampEnd: request.timestampEnd
    });
    if (!form) return;

    // The text is saved as "<prefix> <request>\n\n<response>", so it can't contain a blank line itself.
    const reason = String(request.reason || '').replace(/\n\s*\n/g, '\n').trim();
    form.dataset.originalRequest = `${RESPONSE_PREFIX} ${reason}`;
    form.dataset.requestId = request.id;

    const original = document.createElement('div');
    original.className = 'original-request';
    original.textContent = reason;
    const label = document.createElement('div');
    label.className = 'response-label';
    label.textContent = 'Your response:';

    const description = form.querySelector('#description');
    description.placeholder = 'Enter your response to the citation request...';
    description.before(original, label);
    description.focus();
}
