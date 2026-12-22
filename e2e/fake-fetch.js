// Loaded in the extension's service worker before background.js (see extension.js).
// It hands every request to the fake database in the test process, whatever address it was meant for.
// The worker can be stopped and started again by the browser, and this still runs first each time.

/* global FAKE_BACKEND, realFetch */
globalThis.fetch = async (url, options = {}) => {
    const answer = await realFetch(FAKE_BACKEND, {
        method: 'POST',
        body: JSON.stringify({
            url: String(url?.url ?? url),
            options: { method: options.method, headers: options.headers, body: options.body }
        })
    });
    const { status, body } = await answer.json();
    return new Response(body, { status });
};
