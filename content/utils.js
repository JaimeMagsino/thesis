// Small shared helpers. Loaded first, so every other content script can use them.

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

// Anything written by a user must go through this before it is put in innerHTML.
function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => HTML_ESCAPES[char]);
}

// Returns a normalized http(s) URL, or null for anything else (e.g. javascript: links).
function safeUrl(value) {
    try {
        const url = new URL(String(value ?? '').trim());
        return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
    } catch {
        return null;
    }
}

function usernameHtml(username) {
    const name = String(username || 'Anonymous');
    if (name === 'Anonymous') return 'Anonymous';
    const handle = encodeURIComponent(name.replace(/^@/, ''));
    return `<a href="https://www.youtube.com/@${handle}" target="_blank" rel="noopener noreferrer" class="username-link">${escapeHtml(name)}</a>`;
}

// Links to the source when it is a real web address, otherwise shows it as plain text.
function sourceHtml(source) {
    if (!source) return '';
    const url = safeUrl(source);
    const text = escapeHtml(source);
    const content = url
        ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`
        : text;
    return `<div class="citation-source">${content}</div>`;
}

function formatDate(value) {
    const date = new Date(value);
    if (isNaN(date.getTime())) return 'Unknown date';
    return new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
}

// Seconds -> HH:MM:SS
function formatTime(seconds) {
    const total = Math.floor(seconds);
    return [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60]
        .map(part => String(part).padStart(2, '0'))
        .join(':');
}

// HH:MM:SS -> seconds (0 when it can't be read)
function parseTimestamp(timestamp) {
    const seconds = String(timestamp ?? '').split(':').reduce((total, part) => total * 60 + parseInt(part, 10), 0);
    return Number.isFinite(seconds) ? seconds : 0;
}

function getVideoId() {
    return new URLSearchParams(window.location.search).get('v');
}

// Sends a message to background.js and throws if it reports a failure.
async function sendToBackground(message) {
    const response = await chrome.runtime.sendMessage(message);
    if (!response?.success) {
        throw new Error(response?.error || 'The extension did not respond. Please reload the page.');
    }
    return response;
}
