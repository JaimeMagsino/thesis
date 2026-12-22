const test = require('node:test');
const assert = require('node:assert');
const { loadContentScripts } = require('./helpers');

// forms.js calls parseTimestamp and formatTime from utils.js, so both are loaded in one sandbox.
const context = loadContentScripts(['content/utils.js', 'content/forms.js']);

const FORMAT_ERROR = 'Please enter timestamps in the format HH:MM:SS (e.g., 00:15:30)';
const ORDER_ERROR = 'Start timestamp must be less than end timestamp';

test('validateTimestamps accepts a start before an end inside the video', () => {
    assert.doesNotThrow(() => context.validateTimestamps('00:00:10', '00:00:20', 100));
});

test('validateTimestamps accepts an end exactly at the video duration', () => {
    assert.doesNotThrow(() => context.validateTimestamps('00:00:10', '00:01:30', 90));
});

test('validateTimestamps rejects timestamps that are not HH:MM:SS', () => {
    assert.throws(() => context.validateTimestamps('0:10', '00:00:20', 100), { message: FORMAT_ERROR });
    assert.throws(() => context.validateTimestamps('00:00:10', '20', 100), { message: FORMAT_ERROR });
    assert.throws(() => context.validateTimestamps('', '00:00:20', 100), { message: FORMAT_ERROR });
    assert.throws(() => context.validateTimestamps('00:00:10', '00:00:20abc', 100), { message: FORMAT_ERROR });
});

test('validateTimestamps rejects minutes or seconds of 60 or more', () => {
    assert.throws(() => context.validateTimestamps('00:60:00', '01:10:00', 6000), { message: FORMAT_ERROR });
    assert.throws(() => context.validateTimestamps('00:00:10', '00:00:60', 100), { message: FORMAT_ERROR });
});

test('validateTimestamps rejects a start equal to the end', () => {
    assert.throws(() => context.validateTimestamps('00:00:10', '00:00:10', 100), { message: ORDER_ERROR });
});

test('validateTimestamps rejects a start after the end', () => {
    assert.throws(() => context.validateTimestamps('00:00:30', '00:00:10', 100), { message: ORDER_ERROR });
});

test('validateTimestamps rejects an end after the video duration and names the duration', () => {
    assert.throws(
        () => context.validateTimestamps('00:01:00', '00:02:00', 90),
        { message: 'End timestamp cannot exceed video duration (00:01:30)' }
    );
});
