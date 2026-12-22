// Styles for the panel, lists, recording UI and dialogs. Colours and form fields are in
// youtube_extension_style.css.
// Injected as <style> tags so they come after YouTube's own stylesheets.

function injectStyles(css) {
    const el = document.createElement('style');
    el.textContent = css;
    document.head.appendChild(el);
}

// Shared by everything the extension adds to the page.
injectStyles(`
    #citation-controls,
    .recorded-segments-panel,
    .report-dialog,
    .cp-dialog,
    .cp-toast {
        font-family: "Roboto", "Arial", sans-serif;
        font-size: 14px;
        line-height: 20px;
    }

    #citation-controls *,
    .recorded-segments-panel *,
    .report-dialog * {
        box-sizing: border-box;
    }

    #citation-controls button,
    .recorded-segments-panel button,
    .report-dialog button,
    .cp-dialog button {
        font-family: inherit;
        cursor: pointer;
    }

    #citation-controls button:focus-visible,
    .recorded-segments-panel button:focus-visible,
    .report-dialog button:focus-visible,
    .cp-dialog button:focus-visible {
        outline: 2px solid var(--cp-accent);
        outline-offset: 2px;
    }

    /* Main buttons: one per place, for the most likely next step */
    #citation-controls .add-btn,
    #citation-controls .submit-btn,
    #citation-controls .respond-btn,
    .recorded-segments-panel .cite-btn,
    .recorded-segments-panel .request-btn,
    .report-dialog .submit-btn {
        height: 32px;
        padding: 0 14px;
        background: var(--cp-primary);
        border: none;
        border-radius: 18px;
        color: white;
        font-size: 13px;
        font-weight: 500;
        white-space: nowrap;
    }

    #citation-controls .add-btn:hover,
    #citation-controls .submit-btn:hover,
    #citation-controls .respond-btn:hover,
    .recorded-segments-panel .cite-btn:hover,
    .recorded-segments-panel .request-btn:hover,
    .report-dialog .submit-btn:hover {
        background-image: linear-gradient(rgba(0, 0, 0, 0.15), rgba(0, 0, 0, 0.15));
    }

    #citation-controls .submit-btn:disabled {
        opacity: 0.6;
        cursor: default;
    }

    #citation-controls .cancel-btn,
    .report-dialog .cancel-btn {
        height: 32px;
        padding: 0 14px;
        font-size: 13px;
        font-weight: 500;
    }

    /* Quiet buttons, so they don't compete with the citation itself */
    #citation-controls .report-btn,
    #citation-controls .delete-btn,
    .recorded-segments-panel .delete-btn {
        height: 32px;
        padding: 0 10px;
        background: none;
        border: none;
        border-radius: 18px;
        color: var(--cp-text-muted);
        font-size: 13px;
        font-weight: 500;
    }

    #citation-controls .delete-btn,
    .recorded-segments-panel .delete-btn {
        color: var(--cp-danger);
    }

    #citation-controls .report-btn:hover,
    #citation-controls .delete-btn:hover,
    .recorded-segments-panel .delete-btn:hover {
        background-color: rgba(var(--cp-tint), 0.08);
    }
`);

// The panel. It must never be wider than YouTube's sidebar column. Only the list scrolls, so the
// tabs and toolbar always stay in view.
injectStyles(`
    #citation-controls {
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        width: 100%;
        max-height: 80vh;
        margin-bottom: 16px;
        overflow: hidden;
        background-color: var(--cp-surface);
        border: 1px solid rgba(var(--cp-tint), 0.1);
        border-radius: 12px;
        color: var(--cp-text);
    }

    /* Stops above the player's own buttons */
    #citation-controls.in-theater {
        position: absolute;
        top: 0;
        right: 0;
        z-index: 999;
        max-height: calc(100% - 64px);
        margin: 0;
        border-radius: 0 0 0 12px;
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
    }

    .extension-header {
        display: flex;
        flex-shrink: 0;
        align-items: stretch;
        padding: 0 8px;
        background-color: var(--cp-surface-bar);
        border-bottom: 1px solid rgba(var(--cp-tint), 0.1);
    }

    .toggle-extension-btn {
        padding: 0 10px;
        background: none;
        border: none;
        color: var(--cp-text-muted);
        font-size: 14px;
    }

    .toggle-extension-btn:hover {
        color: var(--cp-text-strong);
    }

    .button-container {
        display: flex;
        flex: 1;
        min-width: 0;
    }

    .button-container .tab-btn {
        display: flex;
        flex: 1 1 auto;
        align-items: center;
        justify-content: center;
        gap: 8px;
        min-width: 0;
        padding: 12px 8px;
        background: none;
        border: none;
        border-bottom: 3px solid transparent;
        color: var(--cp-text-muted);
        font-size: 14px;
        font-weight: 500;
    }

    .button-container .tab-btn:hover,
    .button-container .tab-btn.active {
        color: var(--cp-text);
    }

    .button-container .tab-btn.active {
        border-bottom-color: var(--cp-text);
    }

    #citation-controls .tab-btn.disabled {
        opacity: 0.5;
        cursor: default;
    }

    .tab-counter {
        min-width: 20px;
        padding: 0 6px;
        background-color: var(--cp-counter);
        border-radius: 10px;
        color: var(--cp-text-muted);
        font-size: 12px;
    }

    .tab-btn.active .tab-counter {
        background-color: var(--cp-text);
        color: var(--cp-text-inverse);
    }

    .extension-content {
        display: flex;
        flex-direction: column;
        min-height: 0;
    }

    /* Wraps when YouTube's sidebar is very narrow */
    #citation-controls .header-actions {
        display: flex;
        flex-shrink: 0;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        padding: 12px;
        border-bottom: 1px solid rgba(var(--cp-tint), 0.1);
    }

    #citation-controls .add-btn {
        margin-right: auto;
    }

    .citations-scroll-container {
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain; /* reaching the end doesn't scroll the page */
        scrollbar-width: thin;
    }

    #citations-container,
    #citation-requests-container {
        padding: 12px;
    }

    .no-items-message {
        margin: 0;
        padding: 24px 0;
        color: var(--cp-text-muted);
        font-size: 14px;
        text-align: center;
    }

    .section-header {
        margin: 4px 0 8px;
        color: var(--cp-text-muted);
        font-size: 13px;
        font-weight: 500;
    }

    .citation-item + .section-header {
        margin-top: 20px;
    }
`);

// The category filter and the sort menu
injectStyles(`
    .cp-dropdown {
        min-width: 0;
    }

    .cp-dropdown-button {
        display: flex;
        align-items: center;
        max-width: 125px;
        height: 32px;
        padding: 0 4px 0 10px;
        background: none;
        border: none;
        border-radius: 18px;
        color: var(--cp-accent);
        font-size: 13px;
        font-weight: 500;
    }

    .cp-dropdown-button:hover,
    .cp-dropdown-button[aria-expanded="true"] {
        background-color: rgba(var(--cp-accent-tint), 0.1);
    }

    .cp-dropdown-text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .cp-dropdown-caret {
        flex-shrink: 0;
    }

    .cp-dropdown-menu {
        position: fixed;
        inset: auto;
        min-width: 180px;
        margin: 0;
        padding: 8px 0;
        overflow-y: auto;
        background: var(--cp-surface-raised);
        border: none;
        border-radius: 12px;
        box-shadow: 0 2px 12px rgba(0, 0, 0, 0.3);
    }

    .cp-dropdown-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        width: 100%;
        padding: 8px 16px;
        background: none;
        border: none;
        color: var(--cp-text);
        font-size: 14px;
        line-height: 20px;
        text-align: left;
    }

    .cp-dropdown-item::after {
        content: '✓';
        color: var(--cp-accent);
        visibility: hidden;
    }

    .cp-dropdown-item[aria-checked="true"]::after {
        visibility: visible;
    }

    .cp-dropdown-item:hover {
        background-color: rgba(var(--cp-tint), 0.08);
    }

    #citation-controls .cp-dropdown-item:focus-visible {
        outline-offset: -2px;
    }
`);

// Citation and request cards
injectStyles(`
    .citation-item {
        margin-bottom: 12px;
        padding: 12px;
        background-color: var(--cp-surface);
        border: 1px solid rgba(var(--cp-tint), 0.15);
        border-radius: 8px;
        overflow-wrap: anywhere;
        transition: background-color 0.2s ease;
    }

    .citation-item:hover {
        background-color: var(--cp-surface-muted);
    }

    .citation-item.active-citation {
        padding-left: 9px;
        background-color: var(--cp-highlight);
        border-left: 4px solid var(--cp-link);
    }

    .citation-title, .request-title {
        margin-bottom: 4px;
        color: var(--cp-text-body);
        font-size: 15px;
        font-weight: 500;
    }

    .time-range {
        color: var(--cp-text-meta);
        font-size: 13px;
    }

    .time-separator {
        margin: 0 2px;
    }

    .timestamp-link,
    .recorded-segment .time-range {
        padding: 0;
        background: none;
        border: none;
        color: var(--cp-link);
        font-size: 13px;
    }

    .timestamp-link:hover,
    .recorded-segment .time-range:hover {
        text-decoration: underline;
    }

    .citation-meta, .request-meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        column-gap: 6px;
        color: var(--cp-text-meta);
        font-size: 13px;
    }

    .answered-badge {
        background-color: rgba(30, 142, 62, 0.12);
        color: #137333;
    }

    :root[dark] .answered-badge {
        background-color: rgba(129, 201, 149, 0.16);
        color: #81c995;
    }

    .answered-badge[hidden] {
        display: none;
    }

    .username-link,
    .citation-source a {
        color: var(--cp-link);
        text-decoration: none;
    }

    .username-link:hover,
    .citation-source a:hover {
        text-decoration: underline;
    }

    .citation-description, .request-description {
        margin-top: 8px;
        color: var(--cp-text-body);
        font-size: 14px;
    }

    .original-request {
        padding: 8px 12px;
        background-color: rgba(var(--cp-tint), 0.05);
        border-left: 3px solid var(--cp-accent);
        border-radius: 4px;
        color: var(--cp-text-body);
        font-size: 13px;
        overflow-wrap: anywhere;
    }

    .original-request::before {
        content: "Original request";
        display: block;
        color: var(--cp-text-meta);
        font-size: 12px;
        font-weight: 500;
    }

    .citation-description .response {
        margin-top: 8px;
    }

    .citation-source {
        margin-top: 8px;
        font-size: 13px;
    }

    .card-footer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        margin-top: 8px;
    }

    .vote-controls,
    .action-buttons {
        display: flex;
        align-items: center;
        gap: 4px;
    }

    .vote-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        padding: 0;
        background: none;
        border: none;
        border-radius: 50%;
        color: var(--cp-text-muted);
        font-size: 14px;
    }

    .vote-btn:hover {
        background-color: rgba(var(--cp-tint), 0.08);
    }

    .upvote-btn.voted {
        background-color: rgba(var(--cp-accent-tint), 0.12);
        color: var(--cp-link);
    }

    .downvote-btn.voted {
        background-color: rgba(217, 48, 37, 0.12);
        color: var(--cp-danger);
    }

    .vote-score {
        min-width: 20px;
        color: var(--cp-text-muted);
        font-size: 13px;
        font-weight: 500;
        text-align: center;
    }
`);

// Record button in the player, and the tooltip that introduces it
injectStyles(`
    .simple-tooltip {
        position: absolute;
        background: rgba(0, 0, 0, 0.9);
        color: white;
        padding: 8px 12px;
        border-radius: 4px;
        font-size: 13px;
        z-index: 10000;
        max-width: 220px;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.3s ease;
        border: 1px solid rgba(255, 255, 255, 0.2);
    }

    .simple-tooltip:after {
        content: '';
        position: absolute;
        top: 100%;
        left: calc(50% + var(--arrow-offset, 0px));
        transform: translateX(-50%);
        border: 6px solid transparent;
        border-top-color: rgba(0, 0, 0, 0.9);
    }

    .simple-tooltip .extension-name {
        color: #6cbcff;
        font-weight: 500;
    }

    .citation-record-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 2px;
        border-radius: 4px;
        background: rgba(0, 0, 0, 0.6);
        margin: 0 4px;
        border: 1px solid rgba(255, 0, 0, 0.5);
    }

    .record-start-btn.recording-active .citation-record-btn {
        animation: pulse 2s infinite;
    }

    @keyframes pulse {
        0% { background: rgba(0, 0, 0, 0.6); border-color: rgba(255, 0, 0, 0.5); }
        50% { background: rgba(255, 0, 0, 0.2); border-color: rgba(255, 0, 0, 0.8); }
        100% { background: rgba(0, 0, 0, 0.6); border-color: rgba(255, 0, 0, 0.5); }
    }

    .citation-record-btn:hover {
        background: rgba(255, 0, 0, 0.2);
        border-color: rgba(255, 0, 0, 0.8);
    }
`);

// Recorded segments
injectStyles(`
    .recorded-segments-panel {
        position: fixed;
        right: 0;
        bottom: 24px; /* low enough not to cover the citation panel */
        z-index: 2000;
        width: 380px;
        max-width: calc(100% - 20px);
        background-color: var(--cp-surface);
        border: 1px solid rgba(var(--cp-tint), 0.1);
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
        transition: transform 0.3s ease;
    }

    .recorded-segments-panel.collapsed {
        transform: translateX(100%);
    }

    .recorded-segments-panel .toggle-btn {
        position: absolute;
        top: 0;
        left: -20px; /* stays visible when the panel is collapsed */
        width: 20px;
        height: 100%;
        padding: 0;
        background: var(--cp-primary);
        border: none;
        border-radius: 8px 0 0 8px;
        color: white;
        font-size: 12px;
    }

    .recorded-segments-panel .panel-content {
        max-height: 50vh;
        padding: 16px 16px 4px;
        overflow-y: auto;
    }

    .recorded-segments-panel h3 {
        margin: 0 0 12px;
        color: var(--cp-text);
        font-size: 16px;
        font-weight: 500;
    }

    .recorded-segment {
        margin-bottom: 12px;
        padding: 12px;
        background-color: var(--cp-surface-muted);
        border: 1px solid rgba(var(--cp-tint), 0.1);
        border-radius: 8px;
    }

    .recorded-segment .time-range {
        margin-bottom: 8px;
        font-size: 14px;
        font-weight: 500;
    }

    .recorded-segment .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    .recorded-segment .delete-btn {
        margin-left: auto;
    }
`);

// Report window
injectStyles(`
    .report-dialog {
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        z-index: 10000;
        box-sizing: border-box;
        width: 400px;
        max-width: 90vw;
        padding: 24px;
        background: var(--cp-surface);
        border-radius: 12px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    }

    .report-dialog-overlay {
        position: fixed;
        inset: 0;
        z-index: 9999;
        background: rgba(0, 0, 0, 0.5);
    }

    .report-dialog h3 {
        margin: 0 0 16px;
        color: var(--cp-text-body);
        font-size: 18px;
        font-weight: 500;
    }

    .report-dialog select,
    .report-dialog textarea {
        margin-bottom: 16px;
    }

    .report-dialog-buttons {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
    }
`);
