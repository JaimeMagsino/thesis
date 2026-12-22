// Recording and citation markers on YouTube's progress bar, and ad detection while recording.

// Last known position and duration of the real video. An ad replaces both on the <video> element,
// so these keep the values from before the ad started.
let timelineVideoId = null;
let timelineLastTime = 0;
let timelineLastDuration = 0;

// The previous video, while it may still be loaded after the video ID in the URL has changed.
let timelineLeftover = null;

// Runs while a recording is in progress so the end marker can follow playback.
let timelineTimer = null;

// What the citation markers were last drawn from, so they are redrawn only when something changed.
let citationMarkersDrawn = null;

injectStyles(`
    .cp-timeline {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 50; /* above YouTube's progress bar layers */
    }

    .cp-timeline-range {
        position: absolute;
        top: 0;
        height: 100%;
        background-color: rgba(26, 115, 232, 0.5);
    }

    .cp-timeline-start,
    .cp-timeline-end {
        position: absolute;
        top: 0;
        width: 3px;
        height: 100%;
        margin-left: -1.5px; /* centre the marker on its time */
        background-color: #1a73e8;
    }

    /* Saved citations. The recording markers above are drawn on top of these. */
    .cp-citation-markers {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 40;
    }

    .cp-citation-marker {
        position: absolute;
        top: 0;
        box-sizing: border-box;
        min-width: 3px; /* keeps very short ranges visible */
        height: 100%;
        border-left: 2px solid #00e5b0;
        background-color: rgba(0, 229, 176, 0.4);
    }
`);

// True while YouTube is playing an ad.
function isAdPlaying() {
    const player = document.getElementById('movie_player');
    return !!player && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting'));
}

// Forgets the old video's values when the video ID in the URL changes.
function timelineSyncVideo() {
    const videoId = getVideoId();
    if (videoId === timelineVideoId) return;
    if (timelineVideoId && timelineLastDuration) {
        const src = document.querySelector('#movie_player video')?.currentSrc;
        timelineLeftover = { videoId: timelineVideoId, src, duration: timelineLastDuration };
    }
    timelineVideoId = videoId;
    timelineLastTime = 0;
    timelineLastDuration = 0;
}

// True while the player still holds the previous video, just after moving to another one.
function timelineIsLeftover(video) {
    return !!timelineLeftover && timelineLeftover.videoId !== timelineVideoId
        && timelineLeftover.src === video.currentSrc && timelineLeftover.duration === video.duration;
}

// Position in the actual video. During an ad this is the last position before the ad.
function getContentTime() {
    timelineSyncVideo();
    const video = document.querySelector('#movie_player video');
    if (!video) return 0;
    if (isAdPlaying()) return timelineLastTime;
    return video.currentTime;
}

// Converts a time to a percentage of the duration, clamped to 0-100.
function timelinePercent(seconds, duration) {
    return Math.min(100, Math.max(0, (seconds / duration) * 100));
}

// Returns the marker container inside the progress bar, creating it if needed. Null if there is no bar.
function timelineContainer() {
    const bar = document.querySelector('#movie_player .ytp-progress-bar');
    if (!bar) return null;

    let container = bar.querySelector(':scope > .cp-timeline');
    if (!container) {
        // Remove any container left on an older progress bar.
        document.querySelectorAll('.cp-timeline').forEach(el => el.remove());
        container = document.createElement('div');
        container.className = 'cp-timeline';
        container.innerHTML = `
            <div class="cp-timeline-range"></div>
            <div class="cp-timeline-start"></div>
            <div class="cp-timeline-end"></div>
        `;
        bar.appendChild(container);
    }
    return container;
}

// Draws the range and both markers. Does nothing while the duration or the progress bar is unknown.
function timelineDraw(startTime, endTime) {
    // A paused video sends no events, so read its duration directly when no ad is playing.
    const duration = isAdPlaying() ? timelineLastDuration : document.querySelector('#movie_player video')?.duration;
    if (!(duration > 0)) return;
    const container = timelineContainer();
    if (!container) return;

    const from = timelinePercent(Math.min(startTime, endTime), duration);
    const to = timelinePercent(Math.max(startTime, endTime), duration);
    const range = container.querySelector('.cp-timeline-range');
    range.style.left = `${from}%`;
    range.style.width = `${to - from}%`;
    container.querySelector('.cp-timeline-start').style.left = `${timelinePercent(startTime, duration)}%`;
    container.querySelector('.cp-timeline-end').style.left = `${timelinePercent(endTime, duration)}%`;
}

// Called when recording starts. The end marker should follow playback until showTimelineRange.
function startTimelineRecording(startTime) {
    clearTimeline();
    timelineDraw(startTime, getContentTime());
    timelineTimer = setInterval(() => {
        // Playback during an ad does not move the end marker.
        if (isAdPlaying()) return;
        timelineDraw(startTime, getContentTime());
    }, 250);
}

// Shows a finished segment.
function showTimelineRange(startTime, endTime) {
    clearTimeline();
    timelineDraw(startTime, endTime);
}

// Removes the recording markers (not the citation markers) and stops following playback.
function clearTimeline() {
    clearInterval(timelineTimer);
    timelineTimer = null;
    document.querySelectorAll('.cp-timeline').forEach(el => el.remove());
}

// Duration of the actual video, or 0 while it is unknown and for live streams.
function getContentDuration() {
    timelineSyncVideo();
    // Live streams often report a finite duration, but it keeps growing, so positions would be wrong.
    if (document.querySelector('#movie_player .ytp-time-display.ytp-live')) return 0;
    if (isAdPlaying()) return timelineLastDuration;
    const video = document.querySelector('#movie_player video');
    if (!video || timelineIsLeftover(video)) return 0;
    return Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
}

// Like parseTimestamp, but returns null for text that is not a time instead of 0.
function parseMarkerTime(timestamp) {
    return /^\s*\d+(:\d+){0,2}\s*$/.test(timestamp ?? '') ? parseTimestamp(timestamp) : null;
}

// Converts citations to positions on the progress bar, in percent. Skips times that make no sense.
function citationMarkerRanges(citations, duration) {
    if (!citations || !Number.isFinite(duration) || duration <= 0) return [];
    return citations.flatMap(({ timestampStart, timestampEnd }) => {
        const start = parseMarkerTime(timestampStart);
        const end = parseMarkerTime(timestampEnd);
        if (start === null || end === null || end < start || start >= duration) return [];
        const left = timelinePercent(start, duration);
        return [{ left, width: timelinePercent(end, duration) - left }];
    });
}

// Keeps the citation markers up to date. Called every second by main.js.
function updateCitationMarkers() {
    const videoId = getVideoId();
    const bar = document.querySelector('#movie_player .ytp-progress-bar');
    // Right after moving to another video, the loaded citations still belong to the previous one.
    const citations = videoId && videoId === currentVideoId ? currentCitations : null;
    const duration = getContentDuration();

    const last = citationMarkersDrawn;
    if (last && last.citations === citations && last.videoId === videoId && last.duration === duration
        && last.bar === bar && (!last.layer || last.layer.parentNode === bar)) return;

    last?.layer?.remove();
    const ranges = bar ? citationMarkerRanges(citations, duration) : [];
    let layer = null;
    if (ranges.length) {
        layer = document.createElement('div');
        layer.className = 'cp-citation-markers';
        layer.append(...ranges.map(({ left, width }) => {
            const marker = document.createElement('div');
            marker.className = 'cp-citation-marker';
            // The 3px minimum width must not run past the end of the bar.
            marker.style.left = `min(${left}%, calc(100% - 3px))`;
            marker.style.width = `${width}%`;
            return marker;
        }));
        bar.appendChild(layer);
    }
    citationMarkersDrawn = { citations, videoId, duration, bar, layer };
}

function timelineRemember(event) {
    const video = event.target;
    // Only the main player: hovering over a thumbnail plays a preview in another <video>.
    if (video.tagName !== 'VIDEO' || !video.closest('#movie_player')) return;
    timelineSyncVideo();
    // Ad events describe the ad, so they must not change the remembered values.
    if (isAdPlaying() || timelineIsLeftover(video)) return;
    timelineLastTime = video.currentTime;
    if (Number.isFinite(video.duration) && video.duration > 0) timelineLastDuration = video.duration;
}

// Capture phase, because media events do not bubble. Using document means a replaced <video> still works.
// 'seeking' is needed too: skipping ahead can start an ad before the video plays at the new position.
document.addEventListener('timeupdate', timelineRemember, true);
document.addEventListener('seeking', timelineRemember, true);
