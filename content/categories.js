// Categories for citations and requests: the form picker, the card label and the panel filter.

const CATEGORY_COLORS = {
    'Statistics & Data': { background: 'var(--cp-category-statistics-bg)', text: 'var(--cp-category-statistics)' },
    'Quote / Misattribution': { background: 'var(--cp-category-quote-bg)', text: 'var(--cp-category-quote)' },
    'Historical Claim': { background: 'var(--cp-category-historical-bg)', text: 'var(--cp-category-historical)' },
    'Scientific Claim': { background: 'var(--cp-category-scientific-bg)', text: 'var(--cp-category-scientific)' },
    'Context / Methodology': { background: 'var(--cp-category-context-bg)', text: 'var(--cp-category-context)' },
    'Other': { background: 'var(--cp-category-other-bg)', text: 'var(--cp-category-other)' },
    'Uncategorized': { background: 'var(--cp-category-uncategorized-bg)', text: 'var(--cp-category-uncategorized)' }
};
const CATEGORY_NAMES = Object.keys(CATEGORY_COLORS);
const CATEGORY_DEFAULT = 'Uncategorized';

// The filter choice is kept here, not in the select, because the panel can be rebuilt.
let categoryFilterValue = ''; // '' means all categories

injectStyles(`
    :root {
        --cp-category-statistics: #651fff;
        --cp-category-statistics-bg: rgba(101, 31, 255, 0.12);
        --cp-category-quote: #b34000;
        --cp-category-quote-bg: rgba(179, 64, 0, 0.12);
        --cp-category-historical: #00695c;
        --cp-category-historical-bg: rgba(0, 137, 123, 0.12);
        --cp-category-scientific: #065fd4;
        --cp-category-scientific-bg: rgba(6, 95, 212, 0.12);
        --cp-category-context: #c2185b;
        --cp-category-context-bg: rgba(194, 24, 91, 0.12);
        --cp-category-other: #606060;
        --cp-category-other-bg: rgba(0, 0, 0, 0.07);
        --cp-category-uncategorized: #606060;
        --cp-category-uncategorized-bg: rgba(0, 0, 0, 0.05);
    }

    :root[dark] {
        --cp-category-statistics: #b9a5ff;
        --cp-category-statistics-bg: rgba(179, 157, 255, 0.16);
        --cp-category-quote: #ffab7a;
        --cp-category-quote-bg: rgba(255, 171, 122, 0.16);
        --cp-category-historical: #5fd6c4;
        --cp-category-historical-bg: rgba(77, 208, 189, 0.16);
        --cp-category-scientific: #6cbcff;
        --cp-category-scientific-bg: rgba(108, 188, 255, 0.16);
        --cp-category-context: #ff9dc0;
        --cp-category-context-bg: rgba(255, 143, 184, 0.16);
        --cp-category-other: #c4c4c4;
        --cp-category-other-bg: rgba(255, 255, 255, 0.1);
        --cp-category-uncategorized: #c4c4c4;
        --cp-category-uncategorized-bg: rgba(255, 255, 255, 0.08);
    }

    .form-group select#category {
        width: 100%;
        background-color: rgba(var(--cp-tint), 0.05);
        border: 1px solid transparent;
        border-radius: 4px;
        color: var(--cp-text);
        font-family: "Roboto", "Arial", sans-serif;
        font-size: 14px;
        padding: 8px 12px;
    }

    .category-badge {
        display: inline-block;
        padding: 1px 8px;
        border-radius: 10px;
        font-size: 12px;
        font-weight: 500;
        line-height: 18px;
    }

    .category-filter {
        max-width: 130px;
        background: none;
        border: none;
        border-radius: 18px;
        color: var(--cp-accent);
        cursor: pointer;
        font-family: "Roboto", "Arial", sans-serif;
        font-size: 13px;
        font-weight: 500;
        padding: 8px 12px;
        text-overflow: ellipsis;
        transition: background-color 0.1s;
    }

    .category-filter:hover {
        background-color: rgba(var(--cp-accent-tint), 0.1);
    }
`);

// Anything that is not a known category (missing, or from the database) counts as Uncategorized.
function categoryOf(item) {
    const name = item?.category;
    return CATEGORY_NAMES.includes(name) ? name : CATEGORY_DEFAULT;
}

// Adds a category picker to a citation or request form.
function addCategoryField(form) {
    if (form.querySelector('#category')) return;

    const group = document.createElement('div');
    group.className = 'form-group';

    const label = document.createElement('label');
    label.htmlFor = 'category';
    label.textContent = 'Category:';

    const select = document.createElement('select');
    select.id = 'category';
    select.name = 'category';
    for (const name of CATEGORY_NAMES) {
        select.append(new Option(name, name));
    }
    select.value = CATEGORY_DEFAULT;

    group.append(label, select);
    form.querySelector('button[type="submit"]').before(group);
}

// The category chosen in the form.
function readCategory(form) {
    const value = form.querySelector('#category')?.value;
    return CATEGORY_NAMES.includes(value) ? value : CATEGORY_DEFAULT;
}

// HTML for the category label on a card. item.category is untrusted: escape it.
function categoryBadgeHtml(item) {
    const name = categoryOf(item);
    // Old citations have no category, so they look the same as before.
    if (name === CATEGORY_DEFAULT) return '';

    const colors = CATEGORY_COLORS[name];
    return `<span class="category-badge" style="background-color: ${colors.background}; color: ${colors.text};">${escapeHtml(name)}</span>`;
}

// Adds the filter to the toolbar. Calls onChange when the user picks another category.
function setupCategoryFilter(toolbar, onChange) {
    if (!toolbar) return;
    // The panel is rebuilt on video change, so never leave two filters in one toolbar.
    toolbar.querySelectorAll('.category-filter').forEach(el => el.remove());

    const select = document.createElement('select');
    select.className = 'category-filter';
    select.setAttribute('aria-label', 'Filter by category');
    select.append(new Option('All categories', ''));
    for (const name of CATEGORY_NAMES) {
        select.append(new Option(name, name));
    }
    select.value = categoryFilterValue;

    select.addEventListener('change', () => {
        categoryFilterValue = select.value;
        onChange();
    });

    const sort = toolbar.querySelector('.sort-container');
    if (sort) sort.before(select);
    else toolbar.append(select);
}

// Keeps the items that match the current filter. Does not change the input array.
function filterByCategory(items) {
    if (categoryFilterValue === '') return items;
    return items.filter(item => categoryOf(item) === categoryFilterValue);
}
