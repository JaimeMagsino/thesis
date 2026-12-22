// Record buttons in the video player, the recorded segments panel, and the intro tooltip.

// Setup Record Buttons to toggle recording and capture timestamps
function setupRecordButtons() {
    console.log('Setting up record buttons...');
    
    // Check if buttons already exist
    if (document.querySelector('.record-start-btn')) {
        console.log('Record buttons already exist, skipping setup');
        return;
    }
    
    // Look for player controls - try multiple selectors for better reliability
    const playerControlsSelectors = [
        '.ytp-left-controls',
        '.ytp-chrome-bottom .ytp-left-controls',
        '#movie_player .ytp-chrome-bottom .ytp-left-controls',
        '#movie_player .ytp-left-controls'
    ];
    
    let playerControls = null;
    
    // Try each selector
    for (const selector of playerControlsSelectors) {
        playerControls = document.querySelector(selector);
        if (playerControls) {
            console.log('Found player controls with selector:', selector);
            break;
        }
    }
    
    // If we still couldn't find controls, return early but log it
    if (!playerControls) {
        console.error('Could not find YouTube player controls. Record buttons not added.');
        return;
    }

    // Find the timestamp element - again with fallback selectors
    const timestampSelectors = [
        '.ytp-time-display',
        '.ytp-time-current',
        '.ytp-time-display > span'
    ];
    
    let timestamp = null;
    
    // Try each timestamp selector
    for (const selector of timestampSelectors) {
        timestamp = playerControls.querySelector(selector);
        if (timestamp) {
            console.log('Found timestamp element with selector:', selector);
            break;
        }
    }

    // If we couldn't find the timestamp element, try to find another anchor point
    if (!timestamp) {
        timestamp = playerControls.querySelector('.ytp-volume-panel') || 
                   playerControls.querySelector('button') ||
                   playerControls.firstChild;
                   
        if (!timestamp) {
            console.error('Could not find suitable anchor for record buttons in player controls');
            return;
        }
        console.log('Using fallback anchor for record buttons');
    }

    // Make sure we have access to the video element
    const player = document.querySelector('video');
    if (!player) {
        console.error('Could not find video element. Record buttons not added.');
        return;
    }

    // Create start record button
    const startRecordBtn = document.createElement('button');
    startRecordBtn.className = 'ytp-button record-start-btn';
    startRecordBtn.title = 'Start Citation Segment';
    startRecordBtn.innerHTML = `
        <div class="citation-record-btn">
            <svg height="100%" viewBox="0 0 36 36" width="100%">
                <rect x="8" y="8" width="20" height="20" rx="2" fill="none" stroke="#ff0000" stroke-width="2"/>
                <circle cx="18" cy="18" r="6" fill="#ff0000"/>
            </svg>
        </div>
    `;

    // Create end record button (initially hidden)
    const endRecordBtn = document.createElement('button');
    endRecordBtn.className = 'ytp-button record-end-btn';
    endRecordBtn.title = 'End Citation Segment';
    endRecordBtn.style.display = 'none';
    endRecordBtn.innerHTML = `
        <div class="citation-record-btn">
            <svg height="100%" viewBox="0 0 36 36" width="100%">
                <rect x="8" y="8" width="20" height="20" rx="2" fill="none" stroke="#ff0000" stroke-width="2"/>
                <path d="M 14 14 L 22 22 M 14 22 L 22 14" stroke="#ff0000" stroke-width="2"/>
            </svg>
        </div>
    `;

    // Insert buttons right after the timestamp
    timestamp.insertAdjacentElement('afterend', startRecordBtn);
    timestamp.insertAdjacentElement('afterend', endRecordBtn);
    
    console.log('Record buttons added to player controls');

    let recordStartTime = null;

    startRecordBtn.addEventListener('click', () => {
        console.log('Start record button clicked');
        recordStartTime = getContentTime();
        startTimelineRecording(recordStartTime);
        startRecordBtn.style.display = 'none';
        endRecordBtn.style.display = '';
        startRecordBtn.classList.add('recording-active');
    });

    endRecordBtn.addEventListener('click', () => {
        console.log('End record button clicked');
        const recordEndTime = getContentTime();
        startRecordBtn.style.display = '';
        endRecordBtn.style.display = 'none';
        startRecordBtn.classList.remove('recording-active');
        
        if (recordStartTime !== null && recordEndTime > recordStartTime) {
            console.log('Recording completed: start=', recordStartTime, 'end=', recordEndTime);
            showTimelineRange(recordStartTime, recordEndTime);
            addRecordedSegment(recordStartTime, recordEndTime);
        } else {
            clearTimeline();
            showToast('The end of a segment must be after its start.', 'error');
        }
        recordStartTime = null;
    });
}

// Function to create and manage recorded segments panel
function setupRecordedSegmentsPanel() {
    // Create panel if it doesn't exist
    let panel = document.querySelector('.recorded-segments-panel');
    if (!panel) {
        panel = document.createElement('div');
        panel.className = 'recorded-segments-panel collapsed';
        panel.style.display = 'none'; // Initially hidden
        panel.innerHTML = `
            <button class="toggle-btn" title="Collapse or expand" aria-label="Collapse or expand">◀</button>
            <div class="panel-content">
                <h3>Citation Segments</h3>
                <div class="segments-container"></div>
            </div>
        `;
        document.body.appendChild(panel);

        // Setup toggle button
        const toggleBtn = panel.querySelector('.toggle-btn');
        toggleBtn.addEventListener('click', () => {
            panel.classList.toggle('collapsed');
            toggleBtn.textContent = panel.classList.contains('collapsed') ? '◀' : '▶';
        });
    }
    return panel;
}

// Function to add a new recorded segment
function addRecordedSegment(startTime, endTime) {
    console.log('Adding recorded segment:', startTime, endTime);
    
    // Create or get the panel
    const panel = setupRecordedSegmentsPanel();
    
    // Make panel visible
    panel.style.display = '';
    
    // Get or create the container
    let container = panel.querySelector('.segments-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'segments-container';
        panel.querySelector('.panel-content').appendChild(container);
    }
    
    // Create segment element
    const segment = document.createElement('div');
    segment.className = 'recorded-segment';
    
    // Format the times
    const formattedStart = formatTime(Math.floor(startTime));
    const formattedEnd = formatTime(Math.floor(endTime));
    
    // Create segment HTML
    segment.innerHTML = `
        <button type="button" class="time-range" title="Play this segment">${formattedStart} - ${formattedEnd}</button>
        <div class="actions">
            <button class="cite-btn">Add Citation</button>
            <button class="request-btn">Add Request</button>
            <button class="delete-btn">Delete</button>
        </div>
    `;

    // Add event listeners for the time range (to seek)
    segment.querySelector('.time-range').addEventListener('click', () => {
        const video = document.querySelector('video');
        if (video) {
            video.currentTime = startTime;
            video.play();
        }
    });

    const openFormForSegment = async (type, focusField) => {
        panel.classList.add('collapsed');
        panel.querySelector('.toggle-btn').textContent = '◀';
        setCollapsed(false);
        const form = await openForm(type, { timestampStart: formattedStart, timestampEnd: formattedEnd });
        if (!form) return;
        showTimelineRange(startTime, endTime);
        form.querySelector(`#${focusField}`).focus();
    };

    // Add Citation button
    segment.querySelector('.cite-btn').addEventListener('click', () => {
        openFormForSegment('citation', 'citationTitle');
    });

    // Add Request button
    segment.querySelector('.request-btn').addEventListener('click', () => {
        openFormForSegment('request', 'title');
    });

    // Delete button
    segment.querySelector('.delete-btn').addEventListener('click', () => {
        segment.remove();
        clearTimeline();
        // Check if container is empty and hide panel if needed
        if (container.children.length === 0) {
            panel.style.display = 'none';
        }
    });

    // Add segment to container
    container.appendChild(segment);
    
    // Make sure panel is expanded
    panel.classList.remove('collapsed');
    const toggleBtn = panel.querySelector('.toggle-btn');
    if (toggleBtn) toggleBtn.textContent = '▶';
    
    console.log('Recorded segment added successfully');
}

// Function to show simple tooltip
function showSimpleTooltip() {
    console.log('Attempting to show tooltip...');
    
    // Prevent multiple tooltips
    if (document.querySelector('.simple-tooltip')) {
        console.log('Tooltip already exists, skipping');
        return;
    }
    
    // Wait for both player and record button to be available
    const checkForElements = setInterval(() => {
        const recordBtn = document.querySelector('.record-start-btn');
        const player = getPlayer();
        console.log('Checking for elements:', {
            recordBtn: recordBtn ? 'found' : 'not found',
            player: player ? 'found' : 'not found'
        });
        
        if (recordBtn && player) {
            clearInterval(checkForElements);
            console.log('Elements found, creating tooltip');
            
            // Create tooltip
            const tooltip = document.createElement('div');
            tooltip.className = 'simple-tooltip';
            tooltip.innerHTML = `
                <span class="extension-name">Citation Tool:</span> 
                Click to start creating citation segments.
            `;
            
            // Add to page first so we can get dimensions
            document.body.appendChild(tooltip);
            console.log('Tooltip added to page');
            
            // Function to update tooltip position
            const updateTooltipPosition = () => {
                const btnRect = recordBtn.getBoundingClientRect();
                const tooltipRect = tooltip.getBoundingClientRect();

                // Centred over the button, but never off the edge of the window
                const center = btnRect.left + btnRect.width / 2;
                const left = Math.max(center, tooltipRect.width / 2 + 8);
                tooltip.style.position = 'fixed';
                tooltip.style.left = `${left}px`;
                tooltip.style.top = `${btnRect.top - tooltipRect.height - 8}px`;
                tooltip.style.setProperty('--arrow-offset', `${center - left}px`);
                tooltip.style.transform = 'translateX(-50%)';
            };

            // Update position initially and on resize/theater mode change
            updateTooltipPosition();
            window.addEventListener('resize', updateTooltipPosition);
            
            // Watch for theater mode changes
            const observer = new MutationObserver(() => {
                updateTooltipPosition();
            });
            
            observer.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ['class']
            });
            
            // Show tooltip immediately
            requestAnimationFrame(() => {
                tooltip.style.opacity = '1';
                console.log('Tooltip fade in');
            });
            
            // Remove after delay
            setTimeout(() => {
                tooltip.style.opacity = '0';
                console.log('Tooltip fade out');
                setTimeout(() => {
                    tooltip.remove();
                    observer.disconnect();
                    window.removeEventListener('resize', updateTooltipPosition);
                    console.log('Tooltip removed');
                }, 300);
            }, 3000);
        }
    }, 500);

    // Clear interval if elements not found
    setTimeout(() => clearInterval(checkForElements), 10000);
}

// Function to get YouTube player
function getPlayer() {
    const player = document.querySelector('#movie_player');
    return player;
}

// Fix and ensure the record functionality works correctly
function ensureRecordingFeatureWorks() {
    console.log('Ensuring recording feature is working correctly...');
    
    // Make sure the record button is setup properly
    setupRecordButtons();
    
    // If the record button is missing, retry after a delay
    const checkRecordButton = setInterval(() => {
        const recordBtn = document.querySelector('.record-start-btn');
        if (!recordBtn) {
            console.log('Record button not found, recreating...');
            setupRecordButtons();
        } else {
            console.log('Record button found, clearing interval');
            clearInterval(checkRecordButton);
        }
    }, 2000);
    
    // Clear the interval after 20 seconds to avoid infinite checking
    setTimeout(() => clearInterval(checkRecordButton), 20000);
}

// Called when the video changes: segments belong to the previous video.
function clearRecordedSegments() {
    // Also drops a recording that was still running. ensureRecordingFeatureWorks adds new buttons.
    document.querySelectorAll('.record-start-btn, .record-end-btn').forEach(btn => btn.remove());
    const panel = document.querySelector('.recorded-segments-panel');
    if (!panel) return;
    panel.querySelector('.segments-container').replaceChildren();
    panel.style.display = 'none';
}

// Shows the intro tooltip once the player is ready.
function onVideoLoad() {
    setTimeout(showSimpleTooltip, 1500);
}
