// Starts everything. Loaded last, once every other script is defined.

// YouTube changes videos without reloading the page, so this runs again on each navigation.
function startOnWatchPage() {
    if (!location.pathname.startsWith('/watch')) return;

    const attempt = setInterval(() => {
        const sidebar = findSidebar();
        if (!sidebar || !document.querySelector('video') || !document.querySelector('ytd-watch-metadata')) return;
        clearInterval(attempt);

        const videoChanged = currentVideoId !== getVideoId();
        currentVideoId = getVideoId();
        currentTime = 0;
        if (videoChanged || !document.getElementById('citation-controls')) {
            clearTimeline();
            insertPanel(sidebar);
            clearRecordedSegments();
            onVideoLoad();
        }
        ensureRecordingFeatureWorks();
    }, 250);
    setTimeout(() => clearInterval(attempt), 30000);
}

document.addEventListener('yt-navigate-finish', startOnWatchPage);
startOnWatchPage();

setInterval(() => {
    updateCitationMarkers(); // also without the panel, so old markers are removed
    if (!document.getElementById('citation-controls')) return;
    currentTime = getContentTime();
    updateHighlighting();
}, 1000);
