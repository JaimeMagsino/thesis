// The citation panel beside the video: layout, tabs, toolbar and theater mode.

const PANEL_HTML = `
    <div class="extension-header">
        <button id="toggle-extension" class="toggle-extension-btn" title="Collapse or expand">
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
        <div id="citation-title-container" class="header-container">
            <h3 id="citation-title" class="section-title">Citations</h3>
        </div>
        <div class="header-actions">
            <button id="add-item-btn" class="add-btn">+ Add Citation</button>
            <div class="sort-container">
                <button class="sort-button">
                    <span class="sort-icon">
                        <svg viewBox="0 0 24 24" width="24" height="24">
                            <path d="M21,6H3V5h18V6z M15,11H3v1h12V11z M9,17H3v1h6V17z" fill="currentColor"></path>
                        </svg>
                    </span>
                    <span class="sort-text">Sort by</span>
                    <span class="sort-caret">
                        <svg viewBox="0 0 24 24" width="24" height="24">
                            <path d="M7 10l5 5 5-5z" fill="currentColor"></path>
                        </svg>
                    </span>
                </button>
                <div class="sort-menu" style="display: none;">
                    <button class="sort-menu-item" data-value="upvotes">
                        <span class="sort-menu-text">Most Upvoted</span>
                        <span class="sort-check">✓</span>
                    </button>
                    <button class="sort-menu-item" data-value="recent">
                        <span class="sort-menu-text">Newest first</span>
                        <span class="sort-check">✓</span>
                    </button>
                </div>
            </div>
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
    setupSortMenu(panel);
    setupCategoryFilter(panel.querySelector('.header-actions'), renderLists);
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
    document.getElementById('citation-title').textContent = isRequests ? 'Citation Requests' : 'Citations';
    document.getElementById('citations-container').style.display = isRequests ? 'none' : 'block';
    document.getElementById('citation-requests-container').style.display = isRequests ? 'block' : 'none';
    closeForm();
    if (isRequests) loadCitationRequests();
    else loadCitations();
}

function setCollapsed(collapsed) {
    document.getElementById('extension-content').style.display = collapsed ? 'none' : 'block';
    document.querySelector('#toggle-extension .toggle-icon').textContent = collapsed ? '▶' : '▼';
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

function setupSortMenu(panel) {
    const button = panel.querySelector('.sort-button');
    const menu = panel.querySelector('.sort-menu');
    const setOpen = open => {
        menu.style.display = open ? 'block' : 'none';
        button.classList.toggle('active', open);
    };
    const showChoice = () => menu.querySelectorAll('.sort-menu-item').forEach(item => {
        item.querySelector('.sort-check').style.visibility =
            item.dataset.value === currentSortOption ? 'visible' : 'hidden';
    });
    showChoice();

    button.addEventListener('click', () => setOpen(menu.style.display === 'none'));
    menu.addEventListener('click', event => {
        const item = event.target.closest('.sort-menu-item');
        if (!item) return;
        currentSortOption = item.dataset.value;
        showChoice();
        setOpen(false);
        renderLists();
    });
    document.addEventListener('click', event => {
        if (!event.target.closest('.sort-container')) setOpen(false);
    });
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
