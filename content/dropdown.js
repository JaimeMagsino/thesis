// The drop-down menu used by the category filter and the sort menu, so both look and work the same.

let dropdownCount = 0;

// options: [{ value, text }]. Calls onChange with the new value when the user picks another one.
function createDropdown({ label, options, value, onChange }) {
    const root = document.createElement('div');
    root.className = 'cp-dropdown';
    const menuId = `cp-dropdown-menu-${++dropdownCount}`;
    // A popover opens above the whole page, so the panel's edges can't cut it off. The browser
    // also closes it on Escape or a click elsewhere.
    root.innerHTML = `
        <button type="button" class="cp-dropdown-button" popovertarget="${menuId}" aria-haspopup="menu" aria-expanded="false">
            <span class="cp-dropdown-text"></span>
            <svg class="cp-dropdown-caret" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M7 10l5 5 5-5z" fill="currentColor"></path>
            </svg>
        </button>
        <div id="${menuId}" class="cp-dropdown-menu" popover role="menu"></div>`;
    const button = root.querySelector('.cp-dropdown-button');
    const menu = root.querySelector('.cp-dropdown-menu');
    menu.setAttribute('aria-label', label);

    const items = options.map(option => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'cp-dropdown-item';
        item.setAttribute('role', 'menuitemradio');
        item.textContent = option.text;
        item.addEventListener('click', () => {
            menu.hidePopover();
            if (option.value === value) return;
            value = option.value;
            showChoice();
            onChange(value);
        });
        return item;
    });
    menu.append(...items);

    function showChoice() {
        const chosen = Math.max(0, options.findIndex(option => option.value === value));
        items.forEach((item, index) => item.setAttribute('aria-checked', index === chosen));
        button.querySelector('.cp-dropdown-text').textContent = options[chosen].text;
        button.title = `${label}: ${options[chosen].text}`;
        button.setAttribute('aria-label', button.title);
    }
    showChoice();

    // Opens below the button, or above it when there is more room there.
    function placeMenu() {
        const rect = button.getBoundingClientRect();
        const below = window.innerHeight - rect.bottom;
        const openUp = below < 320 && rect.top > below;
        menu.style.top = openUp ? 'auto' : `${rect.bottom + 4}px`;
        menu.style.bottom = openUp ? `${window.innerHeight - rect.top + 4}px` : 'auto';
        menu.style.right = `${Math.max(8, document.documentElement.clientWidth - rect.right)}px`;
        menu.style.maxHeight = `${(openUp ? rect.top : below) - 12}px`;
    }

    // The menu doesn't move with the page, so close it when something behind it scrolls.
    const closeOnMove = event => {
        if (event.target !== menu) menu.hidePopover();
    };
    menu.addEventListener('beforetoggle', event => {
        if (event.newState === 'open') placeMenu();
    });
    menu.addEventListener('toggle', event => {
        const isOpen = event.newState === 'open';
        button.setAttribute('aria-expanded', isOpen);
        const change = isOpen ? 'addEventListener' : 'removeEventListener';
        window[change]('scroll', closeOnMove, true);
        window[change]('resize', closeOnMove);
        if (isOpen) items.find(item => item.getAttribute('aria-checked') === 'true').focus({ preventScroll: true });
    });
    menu.addEventListener('keydown', event => {
        event.stopPropagation(); // the arrow keys would also change YouTube's volume
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const index = items.indexOf(document.activeElement);
        items[(index + step + items.length) % items.length].focus();
    });

    return root;
}
