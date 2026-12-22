// Styles for the panel, lists, recording UI and dialogs.
// Injected as <style> tags so they come after YouTube's own stylesheets.

function injectStyles(css) {
    const el = document.createElement('style');
    el.textContent = css;
    document.head.appendChild(el);
}

injectStyles(`
    #citation-controls {
        max-height: 80vh;
        display: flex;
        flex-direction: column;
        overflow-y: auto;
        background-color: var(--cp-surface);
        border: 1px solid rgba(var(--cp-tint), 0.1);
        border-radius: 4px;
    }
    
    .citations-scroll-container {
        overflow-y: auto;
        padding: 0;
        display: flex;
        flex-direction: column;
        margin-top: -8px; /* Reduce space after header */
    }

    .header-actions {
        padding: 0 16px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 8px; /* Reduced from default */
    }

    #add-form-container {
        padding: 12px 16px; /* Reduced top/bottom padding */
        background-color: var(--cp-surface);
        border-bottom: 1px solid rgba(var(--cp-tint), 0.1);
    }
    
    #citations-container,
    #citation-requests-container {
        padding: 8px 16px 16px; /* Reduced top padding */
        overflow-y: auto;
    }

    .section-header {
        font-weight: 500;
        padding: 8px 16px; /* Reduced padding */
        border-bottom: 1px solid rgba(var(--cp-tint), 0.1);
        margin-bottom: 12px; /* Reduced margin */
        color: var(--cp-text-strong);
        font-size: 14px;
        background-color: var(--cp-surface-bar);
        border-radius: 4px;
    }

    .citation-item:first-child {
        margin-top: 8px; /* Add a small margin to first item */
    }

    .citation-item {
        margin-bottom: 12px; /* Reduced from 16px */
        border: 1px solid rgba(var(--cp-tint), 0.1);
        border-radius: 8px;
        background-color: var(--cp-surface);
        transition: background-color 0.2s ease;
        overflow: hidden;
        box-shadow: 0 1px 3px rgba(0,0,0,0.08);
    }

    .citation-item:hover {
        background-color: var(--cp-surface-muted);
    }

    .active-citation {
        border-left: 4px solid var(--cp-link);
        background-color: var(--cp-surface-muted);
    }

    .vote-controls {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .vote-btn {
        background: none;
        border: none;
        padding: 4px 8px;
        cursor: pointer;
        color: var(--cp-text-muted);
        transition: all 0.2s ease;
        display: flex;
        align-items: center;
    }

    .vote-btn:hover .vote-icon {
        color: var(--cp-text-strong);
    }

    .vote-btn.upvote-btn .vote-icon {
        color: var(--cp-text-muted);
    }

    .vote-btn.downvote-btn .vote-icon {
        color: var(--cp-text-muted);
    }

    .vote-btn.upvote-btn:hover .vote-icon {
        color: var(--cp-link);
    }

    .vote-btn.downvote-btn:hover .vote-icon {
        color: var(--cp-danger);
    }

    .vote-btn.upvote-btn.voted .vote-icon {
        color: var(--cp-link);
    }

    .vote-btn.downvote-btn.voted .vote-icon {
        color: var(--cp-danger);
    }

    .vote-score {
        font-weight: 500;
        color: var(--cp-text-muted);
        min-width: 20px;
        text-align: center;
    }

    .action-btn {
        padding: 8px 16px;
        border: none;
        border-radius: 18px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s ease;
        color: white;
        min-width: 100px;
        text-align: center;
        display: inline-flex;
        align-items: center;
        justify-content: center;
    }

    .action-btn.delete-btn {
        background-color: #dc3545;
    }

    .action-btn.respond-btn {
        background-color: #1a73e8;
    }

    .action-btn:hover {
        opacity: 0.9;
    }

    .add-btn {
        padding: 8px 16px;
        border: none;
        border-radius: 18px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s ease;
        background-color: #1a73e8;
        color: white;
    }

    .add-btn:hover {
        opacity: 0.9;
    }

    .citation-title, .request-title {
        padding: 12px 16px;
        font-size: 16px;
        font-weight: 500;
        background-color: var(--cp-surface-muted);
        border-bottom: 1px solid rgba(var(--cp-tint),0.1);
        color: var(--cp-text-body);
    }

    .time-range {
        margin-bottom: 8px;
        font-size: 14px;
        color: var(--cp-text-meta);
        display: flex;
        align-items: center;
    }

    .timestamp-link {
        color: var(--cp-link);
        cursor: pointer;
        text-decoration: none;
    }

    .timestamp-link:hover {
        text-decoration: underline;
    }

    .time-separator {
        margin: 0 6px;
        color: var(--cp-text-meta);
    }

    .citation-meta, .request-meta {
        font-size: 13px;
        color: var(--cp-text-meta);
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 12px;
    }

    .username-link {
        color: var(--cp-link);
        text-decoration: none;
    }

    .username-link:hover {
        text-decoration: underline;
    }

    .citation-description, .request-description {
        margin-top: 12px;
        font-size: 14px;
        line-height: 1.5;
        color: var(--cp-text-body);
    }

    .citation-source {
        margin-top: 12px;
        font-size: 13px;
    }

    .citation-source a {
        color: var(--cp-link);
        text-decoration: none;
        word-break: break-all;
    }

    .citation-source a:hover {
        text-decoration: underline;
    }
`);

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
        transition: opacity 0.3s ease, transform 0.2s ease;
        border: 1px solid rgba(255, 255, 255, 0.2);
        backdrop-filter: blur(4px);
        will-change: transform;
    }

    .simple-tooltip:after {
        content: '';
        position: absolute;
        top: 100%;
        left: 50%;
        transform: translateX(-50%);
        border: 6px solid transparent;
        border-top-color: rgba(0, 0, 0, 0.9);
    }

    .simple-tooltip .extension-name {
        color: #4285f4;
        font-weight: 500;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
    }
`);

injectStyles(`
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

injectStyles(`
    .extension-header {
        display: flex;
        align-items: center;
        padding: 8px;
        background-color: var(--cp-surface-bar);
        border-radius: 4px 4px 0 0;
    }

    .toggle-extension-btn {
        background: none;
        border: none;
        padding: 4px 8px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        margin-right: 8px;
        color: var(--cp-text-muted);
        transition: transform 0.2s ease;
    }

    .toggle-extension-btn:hover {
        color: var(--cp-text-strong);
    }

    .toggle-icon {
        font-size: 16px;
        transition: transform 0.2s ease;
    }

    .extension-content {
        transition: max-height 0.3s ease-out;
    }

    .extension-content.collapsed {
        max-height: 0;
        overflow: hidden;
    }
`);

injectStyles(`
    .recorded-segments-panel {
        position: fixed;
        bottom: 24px; /* low enough not to cover the citation panel */
        right: 0;
        background-color: var(--cp-surface);
        border: 1px solid rgba(var(--cp-tint), 0.1);
        border-radius: 4px 0 0 4px;
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
        z-index: 2000;
        transition: transform 0.3s ease;
        width: 460px;
        max-width: 95%;
        display: flex;
        overflow: visible; /* Changed from hidden to allow button to maintain size */
    }
    
    .recorded-segments-panel.collapsed {
        transform: translateX(calc(100% - 20px));
    }
    
    .recorded-segments-panel .toggle-btn {
        position: absolute;
        left: -20px; /* Position button outside the panel */
        top: 0;
        transform: none;
        background: #1a73e8;
        color: white;
        border: none;
        border-radius: 4px 0 0 4px;
        padding: 0;
        cursor: pointer;
        width: 20px;
        height: 100%;
        min-height: 40px; /* Added minimum height */
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        margin: 0;
        z-index: 1; /* Ensure button stays above other elements */
    }
    
    .recorded-segments-panel .panel-content {
        padding: 16px;
        width: 100%;
        margin-left: 0; /* Removed margin since button is now outside */
        max-height: 80vh;
        overflow-y: auto;
        min-width: 430px;
        border-left: none; /* Removed since button is outside */
    }
    
    .recorded-segment {
        padding: 16px;
        border: 1px solid rgba(var(--cp-tint), 0.1);
        border-radius: 4px;
        margin-bottom: 12px;
        background-color: var(--cp-surface-muted);
    }
    
    .recorded-segment .time-range {
        font-weight: 500;
        margin-bottom: 8px;
        cursor: pointer;
        color: var(--cp-link);
    }
    
    .recorded-segment .time-range:hover {
        text-decoration: underline;
    }
    
    .recorded-segment .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }
    
    .recorded-segment .actions button {
        flex: 1;
        padding: 8px 16px;
        border: none;
        border-radius: 4px;
        font-size: 13px;
        cursor: pointer;
        min-width: 80px;
        white-space: nowrap;
        font-weight: 500;
    }
    
    .recorded-segment .actions .cite-btn,
    .recorded-segment .actions .request-btn {
        background-color: #1a73e8;
        color: white;
    }
    
    .recorded-segment .actions .delete-btn {
        background-color: var(--cp-danger-fill);
        color: white;
    }
`);

injectStyles(`
    .report-dialog {
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: var(--cp-surface);
        padding: 24px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        z-index: 10000;
        width: 400px;
        max-width: 90vw;
    }

    .report-dialog-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.5);
        z-index: 9999;
    }

    .report-dialog h3 {
        margin: 0 0 16px;
        color: var(--cp-text-body);
        font-size: 18px;
    }

    .report-dialog select,
    .report-dialog textarea {
        width: 100%;
        padding: 8px 12px;
        margin-bottom: 16px;
        border: 1px solid var(--cp-field-border);
        border-radius: 4px;
        font-size: 14px;
    }

    .report-dialog textarea {
        min-height: 100px;
        resize: vertical;
    }

    .report-dialog-buttons {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
    }

    .report-dialog-buttons button {
        padding: 8px 16px;
        border: none;
        border-radius: 4px;
        font-size: 14px;
        cursor: pointer;
    }

    .report-dialog-buttons .cancel-btn {
        background: var(--cp-button);
        color: var(--cp-text-body);
    }

    .report-dialog-buttons .submit-btn {
        background: #1a73e8;
        color: white;
    }

    .action-buttons {
        display: flex;
        gap: 8px;
    }

    .action-btn.report-btn {
        background-color: var(--cp-danger-fill);
    }
`);

// Panel sizing. The panel must never be wider than YouTube's sidebar column.
injectStyles(`
    #citation-controls {
        box-sizing: border-box;
        width: 100%;
        overflow-x: hidden;
    }

    #citation-controls *,
    .report-dialog * {
        box-sizing: border-box;
    }

    #citation-controls.in-theater {
        position: absolute;
        top: 0;
        right: 0;
        z-index: 999;
        max-height: 100%;
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
    }

    #citation-controls .button-container {
        flex: 1;
        min-width: 0;
        padding: 0;
    }

    #citation-controls .button-container button {
        flex: 1 1 auto;
        min-width: 0;
        justify-content: center;
        padding: 8px;
    }

    .card-layout {
        display: flex;
        flex-direction: column;
        min-height: 200px;
        overflow-wrap: anywhere;
    }

    .card-body {
        flex: 1;
        padding: 16px;
    }

    .card-footer {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        padding: 0 16px 16px;
    }

    .citation-meta, .request-meta {
        flex-wrap: wrap;
    }

    /* The add button, category filter and sort menu share one line. */
    #citation-controls .header-actions {
        flex-wrap: nowrap;
        gap: 4px;
        padding: 0 8px;
    }

    #citation-controls .sort-icon {
        display: none;
    }

    #citation-controls .sort-button {
        gap: 0;
        padding: 8px 4px 8px 8px;
    }

    #citation-controls .category-filter {
        flex: 0 1 115px;
        min-width: 0;
        padding: 8px;
    }

    #citation-controls .add-btn,
    #citation-controls .sort-container {
        flex-shrink: 0;
        white-space: nowrap;
    }

    #citation-controls .action-buttons {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
    }

    #citation-controls .action-buttons .action-btn {
        justify-content: center;
        min-width: 0;
        height: 32px;
        margin: 0;
        padding: 0 14px;
        border-radius: 18px;
    }
`);
