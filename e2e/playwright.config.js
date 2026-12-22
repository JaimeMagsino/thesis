// Settings for the browser tests. Start them with: npm run test:e2e

const path = require('node:path');
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
    testDir: __dirname,
    outputDir: path.join(__dirname, '..', 'test-results'),
    reporter: 'list',
    timeout: 45000,
    expect: { timeout: 10000 },
    // Every test opens its own browser, so run them one at a time.
    workers: 1,
    // A test that only passes on a second try should be fixed, not hidden.
    retries: 0
});
