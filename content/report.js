// Report dialog for citations and requests.

// Function to show report dialog
async function showReportDialog(itemId, itemType) {
    // Check if user is logged in first
    const username = await getYouTubeUsername();
    if (!username) {
        showToast('You must be logged in to report. Please log in to your YouTube account.', 'error');
        return;
    }

    // Create overlay
    const overlay = document.createElement('div');
    overlay.className = 'report-dialog-overlay';
    
    // Create dialog
    const dialog = document.createElement('div');
    dialog.className = 'report-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', `Report ${itemType}`);
    dialog.innerHTML = `
        <h3>Report ${itemType === 'citation' ? 'Citation' : 'Request'}</h3>
        <select id="report-reason" aria-label="Reason" required>
            <option value="">Select a reason</option>
            <option value="inappropriate_content">Inappropriate Content</option>
            <option value="spam">Spam</option>
            <option value="misinformation">Misinformation</option>
            <option value="harassment">Harassment</option>
            <option value="other">Other</option>
        </select>
        <textarea id="report-details" aria-label="Additional details" maxlength="2000" placeholder="Please provide additional details (optional)"></textarea>
        <div class="report-dialog-buttons">
            <button class="cancel-btn">Cancel</button>
            <button class="submit-btn">Submit Report</button>
        </div>
    `;
    
    // Add to page
    document.body.appendChild(overlay);
    document.body.appendChild(dialog);
    
    const previouslyFocused = document.activeElement;
    const close = () => {
        document.removeEventListener('keydown', onKeydown, true);
        overlay.remove();
        dialog.remove();
        previouslyFocused?.focus?.();
    };
    // Capture phase, so Escape is handled before YouTube sees it.
    const onKeydown = event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        close();
    };
    document.addEventListener('keydown', onKeydown, true);
    dialog.querySelector('.cancel-btn').addEventListener('click', close);
    dialog.querySelector('#report-reason').focus();
    
    // Handle submit
    const submitBtn = dialog.querySelector('.submit-btn');
    submitBtn.addEventListener('click', async () => {
        const reason = dialog.querySelector('#report-reason').value;
        const details = dialog.querySelector('#report-details').value;
        
        if (!reason) {
            showToast('Please select a reason for reporting', 'error');
            return;
        }
        
        try {
            await sendToBackground({
                type: 'reportItem',
                data: { videoId: getVideoId(), itemId, itemType, reason, additionalInfo: details, username }
            });
            showToast('Report submitted successfully', 'success');
            close();
        } catch (error) {
            console.error('Error submitting report:', error);
            showToast('Failed to submit report. Please try again.', 'error');
        }
    });
    
    // Close on overlay click
    overlay.addEventListener('click', close);
}
