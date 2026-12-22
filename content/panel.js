// The citation panel beside the video: layout, tabs, toolbar and theater mode.

const PANEL_HTML = `
    <div class="extension-header">
        <button id="toggle-extension" class="toggle-extension-btn" title="Collapse or expand" aria-label="Collapse or expand" aria-expanded="true">
            <span class="toggle-icon">▼</span>
        </button>
        <div class="button-container">
            <button id="citation-requests-btn" class="tab-btn">
                Citation Requests
                <span class="tab-counter" id="requests-counter">0</span>
            </button>
            <button id="citations-btn" class="tab-btn">
                Citations
                <span class="tab-counter" id="citations-counter">0</span>
            </button>
        </div>
    </div>
    <div id="extension-content" class="extension-content">
        <div class="header-actions">
            <button id="add-item-btn" class="add-btn">+ Add Citation</button>
        </div>
        <div class="citations-scroll-container">
            <div id="add-form-container" style="display: none;"></div>
            <div id="citations-container"></div>
            <div id="citation-requests-container"></div>
        </div>
    </div>
`;

function findSidebar() {
    return document.querySelector('div#secondary.style-scope.ytd-watch-flexy');
}

function insertPanel(sidebar) {
    document.getElementById('citation-controls')?.remove();
    currentCitations = null;
    currentRequests = null;

    const panel = document.createElement('div');
    panel.id = 'citation-controls';
    panel.className = 'citation-controls';
    panel.innerHTML = PANEL_HTML;
    sidebar.prepend(panel);

    setupCollapse(panel);
    const toolbar = panel.querySelector('.header-actions');
    setupCategoryFilter(toolbar, renderLists);
    setupSortMenu(toolbar);
    document.getElementById('citation-requests-btn').addEventListener('click', () => selectTab('request'));
    document.getElementById('citations-btn').addEventListener('click', () => selectTab('citation'));
    document.getElementById('add-item-btn').addEventListener('click', () => {
        const isOpen = document.getElementById('add-form-container').style.display !== 'none';
        if (isOpen) closeForm();
        else openForm(activeFormType());
    });

    watchLayout(sidebar);
    placePanel();
    selectTab('citation');
    loadCitationRequests(); // fills in the counter on the other tab
}

function selectTab(type) {
    const isRequests = type === 'request';
    document.getElementById('citation-requests-btn').classList.toggle('active', isRequests);
    document.getElementById('citations-btn').classList.toggle('active', !isRequests);
    document.getElementById('citations-container').style.display = isRequests ? 'none' : 'block';
    document.getElementById('citation-requests-container').style.display = isRequests ? 'block' : 'none';
    closeForm();
    if (isRequests) loadCitationRequests();
    else loadCitations();
}

function setCollapsed(collapsed) {
    document.getElementById('extension-content').style.display = collapsed ? 'none' : '';
    document.querySelector('#toggle-extension .toggle-icon').textContent = collapsed ? '▶' : '▼';
    document.getElementById('toggle-extension').setAttribute('aria-expanded', !collapsed);
    document.querySelectorAll('#citation-controls .tab-btn').forEach(btn => {
        btn.disabled = collapsed;
        btn.classList.toggle('disabled', collapsed);
    });
}

function setupCollapse(panel) {
    panel.querySelector('#toggle-extension').addEventListener('click', () => {
        setCollapsed(document.getElementById('extension-content').style.display !== 'none');
    });
}

function setupSortMenu(toolbar) {
    toolbar.append(createDropdown({
        label: 'Sort by',
        options: [{ value: 'upvotes', text: 'Most Upvoted' }, { value: 'recent', text: 'Newest first' }],
        value: currentSortOption,
        onChange: value => {
            currentSortOption = value;
            renderLists();
        }
    }));
}

// In theater mode the sidebar moves below the video, so the panel floats over the player instead.
function placePanel() {
    const panel = document.getElementById('citation-controls');
    const sidebar = findSidebar();
    if (!panel || !sidebar) return;

    const playerContainer = document.querySelector('#ytd-player');
    const isTheater = document.querySelector('ytd-watch-flexy')?.hasAttribute('theater') && playerContainer;
    panel.classList.toggle('in-theater', !!isTheater);
    if (isTheater) {
        panel.style.width = `${storedSecondaryWidth || 400}px`;
        if (panel.parentElement !== playerContainer) playerContainer.append(panel);
    } else {
        panel.style.width = '';
        if (panel.parentElement !== sidebar) sidebar.prepend(panel);
        storedSecondaryWidth = panel.offsetWidth || storedSecondaryWidth;
    }
}

let layoutObservers = [];

function watchLayout(sidebar) {
    layoutObservers.forEach(observer => observer.disconnect());
    const resize = new ResizeObserver(placePanel);
    resize.observe(sidebar);
    const theater = new MutationObserver(placePanel);
    const page = document.querySelector('ytd-watch-flexy');
    if (page) theater.observe(page, { attributes: true, attributeFilter: ['theater'] });
    layoutObservers = [resize, theater];
}
