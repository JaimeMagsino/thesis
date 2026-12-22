// Messages and confirmations shown to the user.

// Only one toast is shown at a time, so a new one replaces the old one.
let dialogToastEl = null;
let dialogToastTimer = null;

// type: 'success' | 'error' | 'info'
function showToast(message, type = 'info') {
    if (dialogToastTimer) clearTimeout(dialogToastTimer);
    if (dialogToastEl) dialogToastEl.remove();

    const toast = document.createElement('div');
    toast.className = `cp-toast cp-toast-${type}`;
    // Errors use 'alert' so screen readers announce them straight away.
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.textContent = message;
    document.body.appendChild(toast);
    dialogToastEl = toast;

    // Errors stay longer so the user has time to read them.
    const duration = type === 'error' ? 7000 : 4000;
    dialogToastTimer = setTimeout(() => {
        toast.remove();
        if (dialogToastEl === toast) dialogToastEl = null;
    }, duration);
}

// Resolves to true when the user confirms, false otherwise.
function showConfirm(message, { confirmText = 'Confirm', danger = false } = {}) {
    return new Promise(resolve => {
        // Restored on close so keyboard users land back where they were.
        const previouslyFocused = document.activeElement;

        const overlay = document.createElement('div');
        overlay.className = 'cp-dialog-overlay';

        const dialog = document.createElement('div');
        dialog.className = 'cp-dialog';
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-label', message);

        const text = document.createElement('p');
        text.className = 'cp-dialog-message';
        text.textContent = message;

        const buttons = document.createElement('div');
        buttons.className = 'cp-dialog-buttons';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'cp-dialog-cancel';
        cancelBtn.textContent = 'Cancel';

        const confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = danger ? 'cp-dialog-confirm cp-dialog-danger' : 'cp-dialog-confirm';
        confirmBtn.textContent = confirmText;

        buttons.append(cancelBtn, confirmBtn);
        dialog.append(text, buttons);
        overlay.appendChild(dialog);

        function close(result) {
            document.removeEventListener('keydown', onKeydown, true);
            overlay.remove();
            if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
            resolve(result);
        }

        // Capture phase, so Escape and Tab are handled before YouTube sees them.
        function onKeydown(event) {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                close(false);
                return;
            }
            if (event.key === 'Tab') {
                // Only two buttons, so Tab in either direction just swaps focus.
                event.preventDefault();
                if (document.activeElement === cancelBtn) {
                    confirmBtn.focus();
                } else {
                    cancelBtn.focus();
                }
                return;
            }
            // Keeps keys typed in the dialog away from YouTube's shortcuts (k, space, f...).
            event.stopPropagation();
        }

        cancelBtn.addEventListener('click', () => close(false));
        confirmBtn.addEventListener('click', () => close(true));
        overlay.addEventListener('click', event => {
            if (event.target === overlay) close(false);
        });
        document.addEventListener('keydown', onKeydown, true);

        document.body.appendChild(overlay);
        cancelBtn.focus();
    });
}

// Adds a Cancel button next to the form's submit button. Calls onCancel when clicked.
function addCancelButton(form, onCancel) {
    // The form is rebuilt from HTML each time it opens, but guard anyway.
    if (form.querySelector('.cancel-btn')) return;

    const submitBtn = form.querySelector('button[type="submit"]');
    if (!submitBtn) return;

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'cancel-btn';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', () => onCancel());

    submitBtn.insertAdjacentElement('afterend', cancelBtn);
}

injectStyles(`
    .cp-toast {
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%);
        max-width: 90vw;
        padding: 12px 20px;
        border-radius: 8px;
        background: #323232;
        color: white;
        font-size: 14px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
        z-index: 10003;
    }

    .cp-toast-success {
        background: #188038;
    }

    .cp-toast-error {
        background: #d93025;
    }

    .cp-dialog-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.5);
        z-index: 10001;
    }

    .cp-dialog {
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 400px;
        max-width: 90vw;
        padding: 24px;
        border-radius: 8px;
        background: var(--cp-surface);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        z-index: 10002;
    }

    .cp-dialog-message {
        margin: 0 0 24px;
        color: var(--cp-text-body);
        font-size: 14px;
        line-height: 1.5;
    }

    .cp-dialog-buttons {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
    }

    .cp-dialog-buttons button {
        padding: 8px 16px;
        border: none;
        border-radius: 18px;
        font-size: 14px;
        cursor: pointer;
    }

    .cp-dialog-cancel {
        background: var(--cp-button);
        color: var(--cp-text-body);
    }

    .cp-dialog-confirm {
        background: var(--cp-primary);
        color: white;
    }

    .cp-dialog-danger {
        background: var(--cp-danger-fill);
    }

    /* Gap only after the form's submit button; the report dialog reuses .cancel-btn. */
    .submit-btn + .cancel-btn {
        margin-left: 8px;
    }

    .cancel-btn {
        padding: 8px 16px;
        border: none;
        border-radius: 18px;
        background: var(--cp-button);
        color: var(--cp-text-body);
        font-size: 14px;
        cursor: pointer;
    }
`);
