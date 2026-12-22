// State shared by the content scripts.

let currentTime = 0;                // playback position in seconds
let currentVideoId = null;
let currentCitations = null;        // what the list shows; null = nothing rendered yet
let currentRequests = null;
let currentSortOption = 'upvotes';  // 'upvotes' or 'recent'
let storedSecondaryWidth = 0;       // sidebar width, reused in theater mode
