// Finds the signed-in YouTube handle (e.g. @someone).

// Finding the handle can briefly open YouTube's account menu, so it is remembered until the page
// reloads (switching accounts always reloads the page).
let knownUsername = null;
let usernameLookup = null;

async function getYouTubeUsername() {
    if (knownUsername) return knownUsername;
    usernameLookup ??= detectYouTubeUsername().finally(() => { usernameLookup = null; });
    knownUsername = await usernameLookup;
    return knownUsername;
}

// The top bar is often added after the video, so give it a few seconds to appear.
async function waitForTopbar() {
    for (let i = 0; i < 40; i++) {
        const topbar = document.querySelector('ytd-topbar-menu-button-renderer');
        if (topbar) return topbar;
        await new Promise(resolve => setTimeout(resolve, 250));
    }
    return null;
}

async function detectYouTubeUsername() {
    try {
        // Try to get the handle from ytd-topbar-menu-button-renderer which contains account info
        const accountInfo = await waitForTopbar();
        if (!accountInfo) {
            console.log('Account info element not found - user likely not logged in');
            return null;
        }

        // Access YouTube's internal API through the element
        if (accountInfo.__data && accountInfo.__data.data) {
            const accountData = accountInfo.__data.data;
            if (accountData.channelHandle) {
                console.log('Found user handle from YouTube API:', accountData.channelHandle);
                return accountData.channelHandle.startsWith('@') ? 
                    accountData.channelHandle : 
                    `@${accountData.channelHandle}`;
            }
        }

        // Method 2: Try to get from the page without opening menu
        const possibleElements = [
            document.querySelector('ytd-guide-entry-renderer[line-end-style="handle"] #guide-entry-title'),
            document.querySelector('yt-formatted-string#channel-handle'),
            document.querySelector('[id="channel-handle"]')
        ];

        for (const element of possibleElements) {
            if (element && element.textContent) {
                const handle = element.textContent.trim();
                if (handle.startsWith('@')) {
                    console.log('Found user handle from page:', handle);
                    return handle;
                }
            }
        }

        // Method 3 (Last Resort): Quick menu open/close
        console.log('Attempting quick menu open to get handle...');
        const avatarButton = document.querySelector('ytd-masthead button#avatar-btn');
        if (!avatarButton) return null;

        let foundHandle = null;
        
        try {
            // Create a promise that will resolve when we find the handle
            const handlePromise = new Promise((resolve) => {
                let timeoutId;
                
                const observer = new MutationObserver((mutations, obs) => {
                    const menuHandle = document.querySelector('ytd-active-account-header-renderer yt-formatted-string#channel-handle');
                    if (menuHandle && menuHandle.textContent) {
                        const handle = menuHandle.textContent.trim();
                        if (handle.startsWith('@')) {
                            clearTimeout(timeoutId);
                            obs.disconnect();
                            resolve(handle);
                        }
                    }
                });

                observer.observe(document.body, {
                    childList: true,
                    subtree: true,
                    attributes: false,
                    characterData: false
                });

                // Set a longer timeout to give more time for the menu to open
                timeoutId = setTimeout(() => {
                    observer.disconnect();
                    resolve(null);
                }, 1000); // Increased to 1000ms

                // Click to open and ensure the click event is properly triggered
                avatarButton.click();
                // Double-check if menu opened
                setTimeout(() => {
                    const menu = document.querySelector('ytd-popup-container tp-yt-iron-dropdown[focused]');
                    if (!menu) {
                        console.log('Menu did not open, trying click again');
                        avatarButton.click();
                    }
                }, 100);
            });

            foundHandle = await handlePromise;
        } finally {
            // Always ensure menu is closed, even if there was an error
            const isMenuOpen = document.querySelector('ytd-popup-container tp-yt-iron-dropdown[focused]');
            if (isMenuOpen) {
                const closeButton = document.querySelector('ytd-masthead button#avatar-btn');
                if (closeButton) {
                    closeButton.click();
                }
            }
        }

        if (foundHandle) {
            console.log('Found user handle from quick menu open:', foundHandle);
            return foundHandle;
        }

        console.log('Could not find user handle');
        return null;
    } catch (error) {
        console.error('Error getting YouTube username:', error);
        return null;
    }
}
