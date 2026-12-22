// Messages and confirmations shown to the user.
// Placeholder: plain browser dialogs for now.

// type: 'success' | 'error' | 'info'
function showToast(message, type = 'info') {
    alert(message);
}

// Resolves to true when the user confirms, false otherwise.
async function showConfirm(message, { confirmText = 'Confirm', danger = false } = {}) {
    return confirm(message);
}

// Adds a Cancel button next to the form's submit button. Calls onCancel when clicked.
function addCancelButton(form, onCancel) {
}
