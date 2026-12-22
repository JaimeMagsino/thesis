const test = require('node:test');
const assert = require('node:assert');
const { loadContentScripts } = require('./helpers');

const utils = loadContentScripts(['content/utils.js']);

test('escapeHtml replaces all five HTML-special characters', () => {
    assert.strictEqual(utils.escapeHtml(`&<>"'`), '&amp;&lt;&gt;&quot;&#39;');
});

test('escapeHtml escapes the ampersand of text that already looks like an entity', () => {
    assert.strictEqual(utils.escapeHtml('a &lt; b'), 'a &amp;lt; b');
});

test('escapeHtml returns an empty string for null and undefined', () => {
    assert.strictEqual(utils.escapeHtml(null), '');
    assert.strictEqual(utils.escapeHtml(undefined), '');
});

test('escapeHtml converts numbers to text without changing them', () => {
    assert.strictEqual(utils.escapeHtml(42), '42');
    assert.strictEqual(utils.escapeHtml(0), '0');
});

test('safeUrl keeps http and https addresses and normalizes them', () => {
    assert.strictEqual(utils.safeUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1');
    assert.strictEqual(utils.safeUrl('http://example.com'), 'http://example.com/');
});

test('safeUrl rejects javascript: addresses', () => {
    assert.strictEqual(utils.safeUrl('javascript:alert(1)'), null);
    assert.strictEqual(utils.safeUrl('JavaScript:alert(1)'), null);
});

test('safeUrl rejects data: addresses', () => {
    assert.strictEqual(utils.safeUrl('data:text/html,<script>alert(1)</script>'), null);
});

test('safeUrl rejects text that is not a web address', () => {
    assert.strictEqual(utils.safeUrl('garbage'), null);
    assert.strictEqual(utils.safeUrl('example.com'), null);
    assert.strictEqual(utils.safeUrl(''), null);
    assert.strictEqual(utils.safeUrl(null), null);
});

test('safeUrl ignores spaces around a valid address', () => {
    assert.strictEqual(utils.safeUrl('   https://example.com  '), 'https://example.com/');
});

test('usernameHtml shows Anonymous as plain text with no link', () => {
    assert.strictEqual(utils.usernameHtml(undefined), 'Anonymous');
    assert.strictEqual(utils.usernameHtml(''), 'Anonymous');
    assert.strictEqual(utils.usernameHtml('Anonymous'), 'Anonymous');
});

test('usernameHtml links a normal username to its YouTube channel', () => {
    const html = utils.usernameHtml('@bob');
    assert.ok(html.includes('href="https://www.youtube.com/@bob"'), html);
    assert.ok(html.includes('>@bob</a>'), html);
});

test('usernameHtml escapes markup in a malicious username', () => {
    const html = utils.usernameHtml('<img src=x onerror=alert(1)>');
    assert.ok(!html.includes('<img'), html);
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'), html);
});

test('usernameHtml keeps quotes and angle brackets out of the link address', () => {
    const html = utils.usernameHtml('"><script>alert(1)</script>');
    assert.ok(!html.includes('<script'), html);
    assert.ok(!html.includes('"><'), html);
    assert.ok(html.includes('href="https://www.youtube.com/@%22%3E%3Cscript%3Ealert(1)%3C%2Fscript%3E"'), html);
});

test('sourceHtml returns nothing for an empty source', () => {
    assert.strictEqual(utils.sourceHtml(''), '');
    assert.strictEqual(utils.sourceHtml(null), '');
});

test('sourceHtml links a web address', () => {
    const html = utils.sourceHtml('https://example.com/article');
    assert.ok(html.includes('<a href="https://example.com/article"'), html);
    assert.ok(html.includes('>https://example.com/article</a>'), html);
});

test('sourceHtml shows a javascript: source as plain escaped text with no link', () => {
    const html = utils.sourceHtml('javascript:alert("x")');
    assert.ok(!html.includes('<a'), html);
    assert.ok(!html.includes('javascript:alert("x")'), html);
    assert.ok(html.includes('javascript:alert(&quot;x&quot;)'), html);
});

test('sourceHtml escapes markup in a source that is plain text', () => {
    const html = utils.sourceHtml('<img src=x onerror=alert(1)>');
    assert.ok(!html.includes('<img'), html);
    assert.ok(html.includes('&lt;img'), html);
});

test('sourceHtml does not let a quote break out of the link address', () => {
    const html = utils.sourceHtml('https://example.com/"onmouseover="alert(1)');
    assert.ok(!/\sonmouseover\s*=/.test(html), html);
    assert.ok(html.includes('href="https://example.com/%22onmouseover=%22alert(1)"'), html);
});

test('formatTime writes seconds as HH:MM:SS', () => {
    assert.strictEqual(utils.formatTime(0), '00:00:00');
    assert.strictEqual(utils.formatTime(59.9), '00:00:59');
    assert.strictEqual(utils.formatTime(3661), '01:01:01');
    assert.strictEqual(utils.formatTime(36000), '10:00:00');
});

test('parseTimestamp reads HH:MM:SS as seconds', () => {
    assert.strictEqual(utils.parseTimestamp('00:15:30'), 930);
    assert.strictEqual(utils.parseTimestamp('1:02:03'), 3723);
});

test('formatTime and parseTimestamp round-trip whole seconds', () => {
    for (const seconds of [0, 1, 59, 60, 61, 3599, 3600, 86399]) {
        assert.strictEqual(utils.parseTimestamp(utils.formatTime(seconds)), seconds);
    }
});

test('parseTimestamp returns 0 for garbage input', () => {
    assert.strictEqual(utils.parseTimestamp('abc'), 0);
    assert.strictEqual(utils.parseTimestamp('12:xx:05'), 0);
    assert.strictEqual(utils.parseTimestamp(''), 0);
    assert.strictEqual(utils.parseTimestamp(null), 0);
    assert.strictEqual(utils.parseTimestamp(undefined), 0);
});

test('formatDate shows a valid date in a readable form', () => {
    assert.strictEqual(utils.formatDate('2026-03-05T12:00:00Z'), 'Mar 5, 2026');
});

test('formatDate shows Unknown date for an invalid date', () => {
    assert.strictEqual(utils.formatDate('not a date'), 'Unknown date');
    assert.strictEqual(utils.formatDate(undefined), 'Unknown date');
});
