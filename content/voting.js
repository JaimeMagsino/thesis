// Upvotes and downvotes.

const votesInProgress = new Set();

function applyVoteToControls(controls, vote, score) {
    const upvoteBtn = controls.querySelector('.upvote-btn');
    const downvoteBtn = controls.querySelector('.downvote-btn');
    upvoteBtn.classList.toggle('voted', vote === 'up');
    downvoteBtn.classList.toggle('voted', vote === 'down');
    upvoteBtn.title = vote === 'up' ? 'Remove upvote' : 'Upvote';
    downvoteBtn.title = vote === 'down' ? 'Remove downvote' : 'Downvote';
    controls.querySelector('.vote-score').textContent = score;
}

async function handleVote(itemId, voteType, itemType = 'citation') {
    const reload = itemType === 'citation' ? loadCitations : loadCitationRequests;
    if (votesInProgress.has(itemId)) return;
    votesInProgress.add(itemId);
    let undo = () => {};

    try {
        if (!(await getYouTubeUsername())) {
            showToast('You must be logged in to vote. Please log in to your YouTube account.', 'error');
            return;
        }

        const controls = [...document.querySelectorAll('#citation-controls .vote-controls')]
            .find(el => el.dataset.itemId === itemId);
        if (!controls) return;

        // Show the result right away, then correct it with the real score.
        const value = vote => (vote === 'up' ? 1 : vote === 'down' ? -1 : 0);
        const previous = controls.querySelector('.upvote-btn').classList.contains('voted') ? 'up'
            : controls.querySelector('.downvote-btn').classList.contains('voted') ? 'down' : null;
        const next = previous === voteType ? null : voteType;
        const score = parseInt(controls.querySelector('.vote-score').textContent, 10) || 0;
        undo = () => applyVoteToControls(controls, previous, score);
        applyVoteToControls(controls, next, score + value(next) - value(previous));

        const response = await sendToBackground({
            type: 'updateVotes', videoId: getVideoId(), itemId, itemType, voteType
        });
        applyVoteToControls(controls, response.newVote, response.newScore);
    } catch (error) {
        console.error(`Error updating ${itemType} vote:`, error);
        undo();
        showToast('Your vote could not be saved. Please try again.', 'error');
    } finally {
        votesInProgress.delete(itemId);
    }
    reload();
}
