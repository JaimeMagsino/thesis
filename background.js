// Import config
importScripts('config.js');

// Initialize Firestore URL
const FIRESTORE_URL = `https://firestore.googleapis.com/v1/projects/${config.firebase.projectId}/databases/(default)/documents`;

// Each browser signs in to Firebase anonymously, so the database rules can tell who added what.
// Users never see this. The sign-in is kept in storage and reused.
let signInInProgress = null;

async function postToGoogle(url, body) {
    const response = await fetch(`${url}?key=${config.firebase.apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    const result = await response.json();
    if (!response.ok) {
        // e.g. CONFIGURATION_NOT_FOUND or ADMIN_ONLY_OPERATION: anonymous sign-in is off in Firebase
        throw new Error(`Could not sign in to the database (${result.error?.message || response.status}).`);
    }
    return result;
}

async function signIn() {
    const { firebaseAuth } = await chrome.storage.local.get('firebaseAuth');
    if (firebaseAuth && Date.now() < firebaseAuth.expiresAt - 60000) return firebaseAuth;

    let auth = null;
    if (firebaseAuth) {
        try {
            const result = await postToGoogle('https://securetoken.googleapis.com/v1/token', {
                grant_type: 'refresh_token', refresh_token: firebaseAuth.refreshToken
            });
            auth = {
                uid: result.user_id, idToken: result.id_token, refreshToken: result.refresh_token,
                expiresAt: Date.now() + Number(result.expires_in) * 1000
            };
        } catch (error) {
            // Only start over when Firebase says this sign-in no longer exists. A new one gets a new
            // ID, and the user can then no longer delete what they added before.
            if (!/TOKEN_EXPIRED|USER_NOT_FOUND|USER_DISABLED|INVALID_REFRESH_TOKEN/.test(error.message)) throw error;
        }
    }
    if (!auth) {
        const result = await postToGoogle('https://identitytoolkit.googleapis.com/v1/accounts:signUp', {
            returnSecureToken: true
        });
        auth = {
            uid: result.localId, idToken: result.idToken, refreshToken: result.refreshToken,
            expiresAt: Date.now() + Number(result.expiresIn) * 1000
        };
    }
    await chrome.storage.local.set({ firebaseAuth: auth });
    return auth;
}

// Returns { uid, idToken }. Requests made at the same moment share one sign-in.
function getAuth() {
    signInInProgress ??= signIn().finally(() => { signInInProgress = null; });
    return signInInProgress;
}

// Sends a change to Firestore as the signed-in browser. Reading needs no sign-in.
async function sendToFirestore(url, options = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (options.method && options.method !== 'GET') {
        headers.Authorization = `Bearer ${(await getAuth()).idToken}`;
    }
    const response = await fetch(url, { ...options, headers });
    const text = await response.text();
    if (!response.ok) {
        console.error('Firestore request failed:', response.status, text);
        throw new Error(response.status === 403
            ? 'The database did not allow this change.'
            : `The database could not be reached or returned an error (${response.status}).`);
    }
    return text ? JSON.parse(text) : {};
}

// Helper function to make requests to Firestore
async function firestoreRequest(collection, docId = null, method = 'GET', data = null) {
    let url = `${FIRESTORE_URL}/${encodeURIComponent(collection)}`;
    if (docId) {
        url += `/${encodeURIComponent(docId)}`;
    }
    url += `?key=${config.firebase.apiKey}`;

    const options = { method };

    if (data) {
        // Convert data to Firestore format
        const firestoreData = {
            fields: Object.entries(data).reduce((acc, [key, value]) => {
                let fieldValue;
                if (typeof value === 'string') {
                    // Special handling for ISO date strings
                    if (key === 'dateAdded' || key === 'timestamp') {
                        fieldValue = { timestampValue: value };
                    } else {
                        fieldValue = { stringValue: value };
                    }
                } else if (typeof value === 'number') {
                    fieldValue = { integerValue: value };
                } else if (typeof value === 'boolean') {
                    fieldValue = { booleanValue: value };
                } else if (value instanceof Date) {
                    fieldValue = { timestampValue: value.toISOString() };
                } else if (value === null || value === undefined) {
                    fieldValue = { nullValue: null };
                } else {
                    fieldValue = { stringValue: String(value) };
                }
                acc[key] = fieldValue;
                return acc;
            }, {})
        };

        options.body = JSON.stringify(firestoreData);
    }

    return sendToFirestore(url, options);
}

// Firestore returns long lists in pages, so keep asking until there are no more.
async function listDocuments(collection) {
    const documents = [];
    let pageToken = '';
    do {
        const params = new URLSearchParams({ pageSize: '300', key: config.firebase.apiKey });
        if (pageToken) params.set('pageToken', pageToken);
        const page = await sendToFirestore(`${FIRESTORE_URL}/${encodeURIComponent(collection)}?${params}`);
        documents.push(...(page.documents || []));
        pageToken = page.nextPageToken || '';
    } while (pageToken);
    return documents;
}

const voteValue = vote => (vote === 'up' ? 1 : vote === 'down' ? -1 : 0);

// Each vote is a document named after the voter, inside the item it belongs to:
// citations_<videoId>/<itemId>/votes/<uid>, with the value 1 or -1.
// Returns this browser's vote as stored in the database: 1, -1, or 0 for none.
async function readOwnVote(itemPath, { uid, idToken }) {
    const response = await fetch(`${FIRESTORE_URL}/${itemPath}/votes/${uid}?key=${config.firebase.apiKey}`, {
        headers: { Authorization: `Bearer ${idToken}` }
    });
    if (response.status === 404) return 0;
    if (!response.ok) throw new Error(`Your vote could not be read (${response.status}).`);
    return Number((await response.json()).fields.value.integerValue);
}

// Saves the vote and changes the score together, so either both happen or neither does. The score
// is added to inside Firestore, so votes made at the same moment all count. Returns the new score.
async function saveVote(itemPath, uid, previousValue, value) {
    const item = `${FIRESTORE_URL.split('/v1/')[1]}/${itemPath}`;
    const vote = `${item}/votes/${uid}`;
    const writes = [{
        transform: {
            document: item,
            fieldTransforms: [{ fieldPath: 'voteScore', increment: { integerValue: String(value - previousValue) } }]
        },
        currentDocument: { exists: true }
    }];
    if (value) writes.push({ update: { name: vote, fields: { value: { integerValue: String(value) } } } });
    else if (previousValue) writes.push({ delete: vote });

    const { writeResults } = await sendToFirestore(`${FIRESTORE_URL}:commit?key=${config.firebase.apiKey}`, {
        method: 'POST',
        body: JSON.stringify({ writes })
    });
    return Number(writeResults[0].transformResults[0].integerValue);
}

// Helper function to convert Firestore response to regular object
function convertFromFirestore(firestoreDoc) {
    if (!firestoreDoc || !firestoreDoc.fields) return null;
    
    return Object.entries(firestoreDoc.fields).reduce((acc, [key, value]) => {
        // Handle different Firestore field types
        try {
            if (value.timestampValue) {
                // Parse and validate the timestamp
                const date = new Date(value.timestampValue);
                if (isNaN(date.getTime())) {
                    console.error('Invalid timestamp value:', { key, value: value.timestampValue });
                    acc[key] = new Date().toISOString();
                } else {
                    acc[key] = date.toISOString();
                }
            } else if (value.stringValue !== undefined) {
                acc[key] = value.stringValue;
            } else if (value.integerValue !== undefined) {
                acc[key] = parseInt(value.integerValue);
            } else if (value.doubleValue !== undefined) {
                acc[key] = value.doubleValue;
            } else if (value.booleanValue !== undefined) {
                acc[key] = value.booleanValue;
            } else {
                console.warn('Unknown field type:', { key, value });
                // For unknown types, try to extract the first value
                const fieldValue = Object.values(value)[0];
                if (fieldValue !== undefined) {
                    acc[key] = fieldValue;
                }
            }
        } catch (error) {
            console.error('Error converting field:', { key, value, error });
            // Provide sensible defaults for errors
            if (key === 'dateAdded') {
                acc[key] = new Date().toISOString();
            } else if (key === 'voteScore') {
                acc[key] = 0;
            } else {
                acc[key] = '';
            }
        }
        return acc;
    }, {});
}

// Listen for messages from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Received message:', request);
    if (request.type === 'addCitation') {
        handleAddCitation(request.data).then(sendResponse);
        return true;
    }
    if (request.type === 'getCitations') {
        handleGetCitations(request.videoId).then(sendResponse);
        return true;
    }
    if (request.type === 'addRequest') {
        handleAddRequest(request.data).then(sendResponse);
        return true;
    }
    if (request.type === 'getCitationRequests') {
        handleGetRequests(request.videoId).then(sendResponse);
        return true;
    }
    if (request.type === 'updateVotes') {
        if (!request.videoId) {
            sendResponse({ success: false, error: 'Video ID is required' });
            return true;
        }
        handleUpdateVotes(request.videoId, request.itemId, request.itemType, request.voteType).then(sendResponse);
        return true;
    }
    if (request.type === 'getUserVotes') {
        handleGetUserVotes(request.videoId, request.itemType).then(sendResponse);
        return true;
    }
    if (request.type === 'deleteCitation') {
        handleDeleteCitation(request.citationId, request.videoId)
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true; // Will respond asynchronously
    }
    if (request.type === 'reportItem') {
        handleReportItem(request.data)
            .then(response => sendResponse(response))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true; // Keep the message channel open for async response
    }
});

async function handleAddCitation(data) {
    try {
        console.log('Adding citation:', data);
        // Ensure source is properly handled
        const citation = {
            ...data,
            source: data.source || null, // Ensure source is explicitly set
            timestamp: new Date().toISOString(),
            voteScore: 0,
            ownerUid: (await getAuth()).uid
        };
        
        console.log('Processed citation data:', citation); // Debug log
        
        const result = await firestoreRequest(`citations_${data.videoId}`, null, 'POST', citation);
        const docId = result.name.split('/').pop();
        console.log('Citation added successfully:', docId);
        return { success: true, id: docId };
    } catch (error) {
        console.error('Error adding citation:', error);
        return { success: false, error: error.message };
    }
}

async function handleGetCitations(videoId) {
    try {
        console.log('Getting citations for video:', videoId);
        // List all documents in the video's citations collection
        const documents = await listDocuments(`citations_${videoId}`);
        
        const { firebaseAuth } = await chrome.storage.local.get('firebaseAuth');

        // Convert Firestore documents to regular objects
        const citations = documents.map(doc => {
            const data = convertFromFirestore(doc);
            const docId = doc.name.split('/').pop();
            
            // The oldest citations kept their title in 'source'
            if (data.source && !data.citationTitle) {
                data.citationTitle = data.source;
                delete data.source;
            }

            return {
                ...data,
                id: docId, // after data, so a stored "id" field can't replace the real one
                isOwn: !!firebaseAuth && data.ownerUid === firebaseAuth.uid
            };
        });

        // Sort by timestamp descending
        citations.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        console.log('Found citations:', citations.length);
        return { success: true, citations };
    } catch (error) {
        console.error('Error getting citations:', error);
        return { success: false, error: error.message };
    }
}

async function handleAddRequest(data) {
    try {
        console.log('Adding request:', data);
        const request = {
            ...data,
            voteScore: 0, // Initialize vote score
            ownerUid: (await getAuth()).uid
        };
        
        const result = await firestoreRequest(`requests_${data.videoId}`, null, 'POST', request);
        const docId = result.name.split('/').pop();
        console.log('Request added successfully:', docId);
        return { success: true, id: docId };
    } catch (error) {
        console.error('Error adding request:', error);
        return { success: false, error: error.message };
    }
}

async function handleGetRequests(videoId) {
    try {
        console.log('Getting requests for video:', videoId);
        // List all documents in the video's requests collection
        const documents = await listDocuments(`requests_${videoId}`);
        
        // Convert Firestore documents to regular objects
        const requests = documents.map(doc => {
            const data = convertFromFirestore(doc);
            
            // Ensure dateAdded is valid
            if (!data.dateAdded) {
                console.warn('Request missing dateAdded, adding current time:', doc.name);
                data.dateAdded = new Date().toISOString();
            } else {
                try {
                    const date = new Date(data.dateAdded);
                    if (isNaN(date.getTime())) {
                        console.warn('Invalid dateAdded value, resetting:', data.dateAdded);
                        data.dateAdded = new Date().toISOString();
                    }
                } catch (error) {
                    console.error('Error parsing dateAdded:', error);
                    data.dateAdded = new Date().toISOString();
                }
            }

            return {
                ...data,
                id: doc.name.split('/').pop(), // after data, so a stored "id" field can't replace it
                voteScore: data.voteScore || 0 // Ensure voteScore exists
            };
        });

        // Sort by dateAdded descending, with error handling
        requests.sort((a, b) => {
            try {
                return new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime();
            } catch (error) {
                console.error('Error sorting by dateAdded:', error);
                return 0;
            }
        });

        return { success: true, requests };
    } catch (error) {
        console.error('Error getting requests:', error);
        return { success: false, error: error.message };
    }
}

// Votes run one at a time, so quick double clicks can't be counted twice.
let voteQueue = Promise.resolve();

function handleUpdateVotes(videoId, itemId, itemType, voteType) {
    const result = voteQueue.then(() => updateVote(videoId, itemId, itemType, voteType));
    voteQueue = result;
    return result;
}

// A copy of this browser's votes, for showing which arrows are pressed. The database has the real ones.
// The uid is part of the name, so a browser that gets a new sign-in starts without votes.
function votesKey(itemType, uid, videoId) {
    return `${itemType}_votes_${uid}_${videoId}`;
}

async function updateVote(videoId, itemId, itemType, voteType) {
    try {
        const auth = await getAuth();
        const storageKey = votesKey(itemType, auth.uid, videoId);
        const userVotes = (await chrome.storage.local.get(storageKey))[storageKey] || {};

        // Voting the same way again removes the vote.
        const newVote = voteType === userVotes[itemId] ? null : voteType;
        const itemPath = `${itemType === 'citation' ? 'citations' : 'requests'}_${videoId}/${itemId}`;
        const previousValue = await readOwnVote(itemPath, auth);
        const newScore = await saveVote(itemPath, auth.uid, previousValue, voteValue(newVote));

        if (newVote) userVotes[itemId] = newVote;
        else delete userVotes[itemId];
        await chrome.storage.local.set({ [storageKey]: userVotes });

        return { success: true, newScore, newVote };
    } catch (error) {
        console.error(`Error updating ${itemType} vote:`, error);
        return { success: false, error: error.message };
    }
}

async function handleGetUserVotes(videoId, itemType = 'citation') {
    try {
        console.log(`Getting ${itemType} votes for video:`, videoId);
        const { firebaseAuth } = await chrome.storage.local.get('firebaseAuth');
        const storageKey = votesKey(itemType, firebaseAuth?.uid, videoId);
        const votes = (await chrome.storage.local.get(storageKey))[storageKey] || {};
        return { success: true, votes };
    } catch (error) {
        console.error(`Error getting ${itemType} votes:`, error);
        return { success: false, error: error.message };
    }
}

// Function to handle citation deletion
async function handleDeleteCitation(citationId, videoId) {
    try {
        console.log('Deleting citation:', citationId, 'from video:', videoId);
        
        // The database rules only allow this for the browser that added the citation.
        await firestoreRequest(`citations_${videoId}`, citationId, 'DELETE');
        
        console.log('Citation deleted successfully');
        return { success: true };
    } catch (error) {
        console.error('Error deleting citation:', error);
        throw error;
    }
}

// Function to handle report submission
async function handleReportItem(data) {
    console.log('Handling report:', data);
    
    // Validate required fields
    if (!data.videoId || !data.itemId || !data.itemType || !data.reason) {
        throw new Error('Missing required fields for report');
    }
    
    try {
        // Create report object
        const report = {
            videoId: data.videoId,
            itemId: data.itemId,
            itemType: data.itemType,
            reason: data.reason,
            additionalInfo: data.additionalInfo || '',
            timestamp: new Date().toISOString(),
            status: 'pending', // Initial status
            ownerUid: (await getAuth()).uid
        };
        
        // Add report to Firestore in the reports collection
        // Note: We need to use the full collection path and ensure proper document creation
        const collectionPath = `reports_${data.videoId}`;
        console.log('Submitting report to collection:', collectionPath);
        
        const response = await firestoreRequest(collectionPath, null, 'POST', report);
        
        if (response.error) {
            console.error('Firestore error:', response.error);
            throw new Error(response.error);
        }
        
        // Log the full response for debugging
        console.log('Full Firestore response:', response);
        
        // Extract the document ID from the response
        const docId = response.name ? response.name.split('/').pop() : null;
        console.log('Created report with ID:', docId);
        
        return { success: true, reportId: docId };
    } catch (error) {
        console.error('Error submitting report:', error);
        throw error;
    }
}
