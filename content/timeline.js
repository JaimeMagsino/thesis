// Markers on YouTube's progress bar, and ad detection while recording.
// Placeholder: no markers yet, and ads are not detected.

// True while YouTube is playing an ad.
function isAdPlaying() {
    return false;
}

// Position in the actual video. During an ad this is the last position before the ad.
function getContentTime() {
    return document.querySelector('video')?.currentTime ?? 0;
}

// Called when recording starts. The end marker should follow playback until showTimelineRange.
function startTimelineRecording(startTime) {
}

// Shows a finished segment.
function showTimelineRange(startTime, endTime) {
}

// Removes all markers and stops following playback.
function clearTimeline() {
}
