const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const { loadContentScripts, clone } = require('./helpers');

// Just enough of an element for timeline.js.
class FakeElement {
    constructor() {
        this.className = '';
        this.style = {};
        this.children = [];
        this.parentNode = null;
        this.parts = new Map();
    }

    append(...nodes) {
        for (const node of nodes) this.appendChild(node);
    }

    appendChild(node) {
        node.parentNode = this;
        this.children.push(node);
    }

    remove() {
        if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(child => child !== this);
        this.parentNode = null;
    }

    byClass(name) {
        return this.children.filter(child => child.className === name);
    }

    // The recording container looks for its own child; its parts come from innerHTML.
    querySelector(selector) {
        if (selector === ':scope > .cp-timeline') return this.byClass('cp-timeline')[0] || null;
        if (!this.parts.has(selector)) this.parts.set(selector, new FakeElement());
        return this.parts.get(selector);
    }
}

// A page with a player, as seen by the content scripts.
function createPage({ videoId = 'video1', duration = 100 } = {}) {
    const listeners = {};
    const classes = new Set();
    const page = {
        bar: new FakeElement(),
        video: { tagName: 'VIDEO', closest: () => true, currentSrc: 'blob:1', currentTime: 0, duration },
        live: false,
        layersCreated: 0,
    };
    const window = { location: { search: `?v=${videoId}` } };
    const document = {
        createElement() {
            page.layersCreated++;
            return new FakeElement();
        },
        getElementById: id => (id === 'movie_player' ? { classList: { contains: name => classes.has(name) } } : null),
        querySelector(selector) {
            if (selector === '#movie_player video') return page.video;
            if (selector === '#movie_player .ytp-progress-bar') return page.bar;
            if (selector === '#movie_player .ytp-time-display.ytp-live') return page.live ? new FakeElement() : null;
            throw new Error(`Unexpected selector ${selector}`);
        },
        querySelectorAll: selector => (page.bar ? page.bar.byClass(selector.slice(1)) : []),
        addEventListener(type, listener) {
            listeners[type] = listener;
        },
    };
    const context = loadContentScripts(['content/utils.js', 'content/state.js', 'content/timeline.js'], {
        window, document, injectStyles() {}, setInterval: () => 1, clearInterval() {},
    });

    page.context = context;
    page.setAd = playing => (playing ? classes.add('ad-showing') : classes.delete('ad-showing'));
    page.goTo = id => { window.location.search = id ? `?v=${id}` : ''; };
    page.play = () => listeners.timeupdate({ target: page.video });
    page.load = (id, citations) => {
        context.loaded = { id, citations };
        vm.runInContext('currentVideoId = loaded.id; currentCitations = loaded.citations;', context);
    };
    page.update = () => context.updateCitationMarkers();
    page.layers = () => page.bar.byClass('cp-citation-markers');
    page.widths = () => (page.layers()[0]?.children || []).map(marker => marker.style.width);
    return page;
}

const cite = (timestampStart, timestampEnd) => ({ timestampStart, timestampEnd });
const TEN_TO_THIRTY = [cite('00:00:10', '00:00:30')];

const { context: timeline } = createPage();
// Copied because arrays from the sandbox have a different prototype.
const rangesOf = (citations, duration) => clone(timeline.citationMarkerRanges(citations, duration));

test('ranges are percentages of the duration', () => {
    assert.deepStrictEqual(rangesOf([cite('00:00:50', '00:01:40')], 200), [{ left: 25, width: 25 }]);
});

test('overlapping citations each keep their own range', () => {
    assert.deepStrictEqual(rangesOf([cite('00:00:10', '00:00:40'), cite('00:00:20', '00:00:30')], 100),
        [{ left: 10, width: 30 }, { left: 20, width: 10 }]);
});

test('a range past the end of the video is shortened, and one that starts there is skipped', () => {
    assert.deepStrictEqual(rangesOf([cite('00:01:30', '00:05:00')], 100), [{ left: 90, width: 10 }]);
    assert.deepStrictEqual(rangesOf([cite('00:01:40', '00:05:00')], 100), []);
});

test('invalid times are skipped without affecting valid citations', () => {
    const invalid = [
        cite('', '00:00:10'), cite('abc', '00:00:10'), cite('00:00:10', undefined), cite(null, null),
        cite('00:00:10', '1:x'), cite('-00:00:05', '00:00:10'), cite('00:00:30', '00:00:10'),
    ];
    assert.deepStrictEqual(rangesOf([...invalid, ...TEN_TO_THIRTY], 100), [{ left: 10, width: 20 }]);
});

test('there are no ranges without citations or a finite duration', () => {
    assert.deepStrictEqual(rangesOf(null, 100), []);
    assert.deepStrictEqual(rangesOf([], 100), []);
    for (const duration of [Infinity, NaN, 0, undefined]) {
        assert.deepStrictEqual(rangesOf(TEN_TO_THIRTY, duration), []);
    }
});

test('markers are drawn once and only redrawn after a change', () => {
    const page = createPage();
    page.load('video1', TEN_TO_THIRTY);
    page.update();
    assert.deepStrictEqual(page.widths(), ['20%']);
    const created = page.layersCreated;
    page.update();
    assert.strictEqual(page.layersCreated, created);

    page.video.duration = 200;
    page.update();
    assert.deepStrictEqual(page.widths(), ['10%']);
    assert.strictEqual(page.layers().length, 1);
});

test('a very short range stays inside the bar', () => {
    const page = createPage();
    page.load('video1', [cite('00:01:39', '00:01:39')]);
    page.update();
    assert.strictEqual(page.layers()[0].children[0].style.left, 'min(99%, calc(100% - 3px))');
});

test('deleting citations removes their markers', () => {
    const page = createPage();
    page.load('video1', [...TEN_TO_THIRTY, cite('00:00:40', '00:00:45')]);
    page.update();
    assert.deepStrictEqual(page.widths(), ['20%', '5%']);
    page.load('video1', TEN_TO_THIRTY);
    page.update();
    assert.deepStrictEqual(page.widths(), ['20%']);
    page.load('video1', []);
    page.update();
    assert.strictEqual(page.layers().length, 0);
});

test('markers return when YouTube replaces or empties the progress bar', () => {
    const page = createPage();
    page.load('video1', TEN_TO_THIRTY);
    page.update();

    const oldBar = page.bar;
    page.bar = new FakeElement();
    page.update();
    assert.strictEqual(page.layers().length, 1);
    assert.strictEqual(oldBar.children.length, 0);

    page.layers()[0].remove();
    page.update();
    assert.strictEqual(page.layers().length, 1);

    page.bar = null;
    page.update(); // must not throw
});

test('recording markers and citation markers do not remove each other', () => {
    const page = createPage();
    page.load('video1', TEN_TO_THIRTY);
    page.update();
    page.context.showTimelineRange(5, 15);
    assert.strictEqual(page.bar.byClass('cp-timeline').length, 1);

    page.load('video1', [cite('00:00:10', '00:00:20')]);
    page.update();
    assert.strictEqual(page.bar.byClass('cp-timeline').length, 1);

    page.context.clearTimeline();
    assert.strictEqual(page.bar.byClass('cp-timeline').length, 0);
    assert.deepStrictEqual(page.widths(), ['10%']);
});

test('an ad does not change the markers', () => {
    const page = createPage();
    page.load('video1', TEN_TO_THIRTY);
    page.play();
    page.update();
    page.setAd(true);
    page.video.currentSrc = 'blob:ad';
    page.video.duration = 15;
    page.play();
    page.update();
    assert.deepStrictEqual(page.widths(), ['20%']);
});

test('nothing is drawn during an ad before the video, until the real duration is known', () => {
    const page = createPage({ duration: 15 });
    page.setAd(true);
    page.load('video1', TEN_TO_THIRTY);
    page.play();
    page.update();
    assert.strictEqual(page.layers().length, 0);

    page.setAd(false);
    page.video.duration = 100;
    page.update();
    assert.deepStrictEqual(page.widths(), ['20%']);
});

test('markers disappear while the next video loads and when leaving the video', () => {
    const page = createPage();
    page.load('video1', TEN_TO_THIRTY);
    page.update();
    page.goTo('video2');
    page.update();
    assert.strictEqual(page.layers().length, 0);

    page.goTo('video1');
    page.update();
    assert.strictEqual(page.layers().length, 1);
    page.goTo(null);
    page.update();
    assert.strictEqual(page.layers().length, 0);
});

test('the previous video\'s duration is not used for the next video', () => {
    const page = createPage();
    page.play();
    page.goTo('video2');
    page.play(); // the previous video is still playing
    page.load('video2', TEN_TO_THIRTY);
    page.update();
    assert.strictEqual(page.layers().length, 0);

    page.setAd(true);
    page.video.currentSrc = 'blob:ad';
    page.video.duration = 15;
    page.update();
    assert.strictEqual(page.layers().length, 0);

    page.setAd(false);
    page.video.currentSrc = 'blob:2';
    page.video.duration = 200;
    page.update();
    assert.deepStrictEqual(page.widths(), ['10%']);
});

test('going back to a video that kept playing in the miniplayer still works', () => {
    const page = createPage();
    page.load('video1', TEN_TO_THIRTY);
    page.play();
    page.goTo(null);
    page.play();
    page.goTo('video1');
    page.update();
    assert.deepStrictEqual(page.widths(), ['20%']);
});

test('live streams have no markers, with or without a finite duration', () => {
    for (const duration of [Infinity, 50000]) {
        const page = createPage({ duration });
        page.live = true;
        page.load('video1', TEN_TO_THIRTY);
        page.play();
        page.update();
        assert.strictEqual(page.layers().length, 0);
    }
});
