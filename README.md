# YouTube Citation Extension

A browser extension that adds a citation panel to YouTube videos. Viewers can use it to:

- add a citation: a source that supports, corrects or explains something said in the video
- request a citation for a part of the video that needs one
- vote on what other people have added

Each citation or request belongs to a part of the video, with a start and an end time. Everything is saved in a shared online database (Firebase Firestore), so everyone who uses the extension sees the same lists.

## Installation

The extension is not in a web store, so you load it from a folder on your computer.

1. Download this repository as a ZIP file and extract it, or clone it with Git.
2. Open the extensions page:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the project folder (the one that contains `manifest.json`).
5. Open a YouTube video. If the video was already open, reload the page.

There is nothing to build or install first. Keep the folder where it is, because the browser loads the extension from there. After changing the code, click the reload button on the extension's card and then reload the YouTube page.

## How to use it

The panel appears beside the video, above YouTube's suggested videos. In theater mode, it appears over the player. It has two tabs, **Citation Requests** and **Citations**, each with a count. The small arrow at the top collapses and expands the panel.

Anyone can read the lists. To add, vote or report, you must be signed in to YouTube and have a YouTube handle (such as `@name`). Your handle is shown on the citations and requests you add.

### Add a citation

1. Open the **Citations** tab and click **+ Add Citation**.
2. Enter a title, a start and end time, a source link and a description. All of these are required.
3. Choose a category if one fits.
4. Click **Submit**.

Write times as `HH:MM:SS`, for example `00:01:23`. The end must be after the start and within the length of the video. The source link must start with `http://` or `https://`. If an ad is playing, wait for it to finish before you submit.

### Request a citation

1. Open the **Citation Requests** tab and click **+ Add Request**.
2. Enter a title, a start and end time, and the reason a citation is needed. You can also choose a category.
3. Click **Submit Request**.

### Respond to a request

Click **Respond** on a request. The citation form opens with the title and times already filled in, and shows the text of the request. Add a source link and your response, then submit. Your response is saved in the **Citations** tab, together with the text of the request. The request stays in its own list, with an **Answered** label for as long as it has at least one response. Responses added before this label existed are not linked to their request, so they do not count.

### Vote

Click **▲** to vote up or **▼** to vote down. Click the same arrow again to remove your vote, or the other arrow to change it.

Each browser has one vote per citation or request. Votes are saved in the database together with the score, and nobody else can see how you voted. The extension recognizes the browser, not your YouTube account, so removing the extension and installing it again gives you a new vote.

### Categories and filter

The categories are:

- Statistics & Data
- Quote / Misattribution
- Historical Claim
- Scientific Claim
- Context / Methodology
- Other
- Uncategorized (used when you do not choose one)

The category appears as a label on the citation or request, except for Uncategorized. To see only one category, choose it from the **All categories** menu at the top of the panel. The filter applies to both tabs.

### Sort

Open the sort menu at the top right of the panel, which shows the current order, and choose **Most Upvoted** or **Newest first**. Items for the moment you are watching always appear first, under **Current Timestamps**. Click a time on any item to play the video from there.

### Citations on the progress bar

Green markers on the video's progress bar show which parts of the video have citations. Requests are not marked. The markers do not get in the way of clicking or dragging the bar, and they are not shown on live streams. The blue range is different: it marks the segment you are recording or using in a form.

### Record a segment

Instead of typing the times, you can mark them while you watch:

1. Click the red record button in the player controls, next to the video time.
2. Click it again when the part you want ends. The segment is marked on the progress bar while you record.
3. In the **Citation Segments** panel that opens, click **Add Citation** or **Add Request**. The form opens with the times filled in.

You can record several segments. Click a segment's times to play it, or **Delete** to remove it. Segments are not saved: they are cleared when you open another video or reload the page.

### Report

Click **Report** on a citation or request, select a reason, add details if you want, and click **Submit Report**. Reports are saved in the database. The extension has no screen for reviewing them.

### Delete your own citations and requests

Click **Delete** on a citation or request you added, then confirm. This cannot be undone. The button appears only in the browser you used to add it, because the extension recognizes the browser, not your YouTube account. You cannot delete it from another browser, or after removing the extension and installing it again. Citations and requests added before this check existed have no owner and cannot be deleted from the extension.

Deleting a request does not delete the responses to it. They stay in the **Citations** tab, together with the text of the request.

## How the code is organized

The extension is written in plain JavaScript (Manifest V3) with no build step.

| File or folder | Purpose |
| --- | --- |
| `manifest.json` | Describes the extension to the browser: its permissions and which scripts to load |
| `background.js` | Runs in the background, signs the browser in to Firebase, and handles all reading from and writing to the database |
| `config.js` | Firebase project settings |
| `firestore.rules` | Security rules that decide who can read and change what in the database |
| `firebase.json` | Settings for testing the rules on your own computer |
| `content/` | The scripts that run on YouTube pages (see below) |
| `youtube_extension_citation.html` | The citation form |
| `youtube_extension_request.html` | The request form |
| `youtube_extension_style.css` | Shared styles |
| `popup.html`, `popup.js` | The help window that opens when you click the extension's icon |
| `tests/` | Automated tests |

The scripts in `content/` send messages to `background.js`, which talks to the database. They share one global scope and load in the order listed in `manifest.json`:

| File in `content/` | Purpose |
| --- | --- |
| `utils.js` | Small shared helpers, such as making user text safe to display and formatting times |
| `state.js` | Values shared by the other scripts |
| `styles.js` | Styles added to the YouTube page |
| `dialogs.js` | Pop-up messages, confirmations and the form's Cancel button |
| `username.js` | Finds the signed-in user's YouTube handle |
| `timeline.js` | Progress bar markers and ad detection |
| `dropdown.js` | The drop-down menu used by the category filter and the sort menu |
| `categories.js` | Category picker, labels and filter |
| `voting.js` | Up and down votes |
| `report.js` | Report window |
| `list.js` | Loads, sorts and shows citations and requests; deletes your own |
| `forms.js` | Opens, checks and submits the forms; handles responses to requests |
| `recording.js` | Record button and recorded segments |
| `panel.js` | Panel layout, tabs, sort menu and theater mode |
| `main.js` | Starts everything when a video page opens |

## Database setup

The Firestore security rules are kept in `firestore.rules`. The setup steps are at the top of that file.

## Running the tests

You need a current LTS version of [Node.js](https://nodejs.org). In the project folder, run:

```
npm test
```

You do not need to run `npm install`. The tests use Node's built-in test runner and a fake database held in memory, so they never touch the real one. They cover the database code in `background.js`, the time checks in `content/forms.js` and the helpers in `content/utils.js`. They do not open a browser.

The database rules have their own tests, which `npm test` skips. They run the extension's database code against a local copy of Firestore, not the real database. You need Java 25 or newer, and an internet connection the first time, because the command downloads Firebase's tools:

```
npm run test:rules
```

The browser tests in `e2e/` load the extension in a real browser and try the main things people do in the panel: reading the lists, adding a citation or request, responding, voting and deleting. They use a fake watch page and a fake database, so they never touch YouTube or the real database. Install the test tool once, then run them:

```
npm install
npm run test:e2e
```

On Windows they use Microsoft Edge, which is already installed. On other systems, run `npx playwright install chromium` once first. To use another browser, set the environment variable `E2E_BROWSER` to `msedge` or `chromium`. The fake page only has the parts of YouTube that the extension needs, so still check changes to the panel by hand on YouTube.

GitHub runs `npm test` and `npm run test:rules` on every pull request and every push to `main`. The browser tests only run on your own computer.

## Disclaimer

This extension was made as part of its me and my team's thesis. Some features may be incomplete. Its main purpose is to show how an extension like this could support learning and help developers by giving assistance in real time. It can still be improved.
