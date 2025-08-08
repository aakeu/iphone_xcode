// background.js

console.log("UnifiedMeetingSummarizer: background.js loaded");

const OFFSCREEN_DOCUMENT_PATH = 'offscreen/recorder.html';

// Global state variables for the service worker
let isRecording = false; // Tracks if any recording is currently active
let userMediaAudioBase64 = null; // Stores base64 of user's microphone audio
let tabAudioBase64 = null; // Stores base64 of tab's audio
let recordingError = null; // Stores any error message related to recording

// Set a consistent recording duration for meetings (e.g., 2 hours)
const recordingDurationMs = 2 * 60 * 60 * 1000; // 2 hours in milliseconds

/**
 * Ensures the offscreen document is open.
 * The offscreen document is used for privileged operations like tab audio capture
 * that cannot be done directly from the service worker.
 */
async function setupOffscreenDocument() {
    console.log("Background: Checking for offscreen document...");
    const contexts = await chrome.runtime.getContexts({});
    const offscreenDocumentExists = contexts.some(
        (c) => c.contextType === 'OFFSCREEN_DOCUMENT' && c.documentUrl.endsWith(OFFSCREEN_DOCUMENT_PATH)
    );

    if (!offscreenDocumentExists) {
        console.log("Background: Creating offscreen document...");
        await chrome.offscreen.createDocument({
            url: OFFSCREEN_DOCUMENT_PATH,
            reasons: ['USER_MEDIA'], // Reason for offscreen document usage (required for getUserMedia)
            justification: 'Recording audio from active tab for meeting summarization.'
        });
        console.log("Background: Offscreen document created.");
    } else {
        console.log("Background: Offscreen document already exists.");
    }
}

/**
 * Closes the offscreen document if it's currently open.
 * This helps free up resources when recording is not active.
 */
async function closeOffscreenDocument() {
    console.log("Background: Attempting to close offscreen document...");
    const contexts = await chrome.runtime.getContexts({});
    const offscreenDocumentExists = contexts.some(
        (c) => c.contextType === 'OFFSCREEN_DOCUMENT' && c.documentUrl.endsWith(OFFSCREEN_DOCUMENT_PATH)
    );

    if (offscreenDocumentExists) {
        await chrome.offscreen.closeDocument();
        console.log("Background: Offscreen document closed.");
    } else {
        console.log("Background: Offscreen document was not open.");
    }
}

/**
 * Converts a Base64 string to a Blob object.
 * Useful for handling audio data received from content scripts/offscreen document.
 * @param {string} base64 - The Base64 string of the data.
 * @param {string} type - The MIME type of the data (e.g., 'audio/webm').
 * @returns {Blob} The Blob representation of the data.
 */
function base64ToBlob(base64, type = 'application/octet-stream') {
    const byteCharacters = atob(base64);
    const byteArrays = [];
    for (let offset = 0; offset < byteCharacters.length; offset += 512) {
        const slice = byteCharacters.slice(offset, offset + 512);
        const byteNumbers = new Array(slice.length);
        for (let i = 0; i < slice.length; i++) {
            byteNumbers[i] = slice.charCodeAt(i);
        }
        byteArrays.push(new Uint8Array(byteNumbers));
    }
    return new Blob(byteArrays, { type });
}

/**
 * Processes both user microphone audio and tab audio, transcribes them,
 * and then sends the combined transcript for summarization.
 */
async function processAllAudioAndSummarize() {
    let combinedTranscript = "";

    // Process user microphone audio
    if (userMediaAudioBase64) {
        console.log("Background: Processing user media audio for transcription.");
        const userAudioBlob = base64ToBlob(userMediaAudioBase64, 'audio/webm');
        try {
            const userTranscript = await sendToAssemblyAI(userAudioBlob);
            combinedTranscript += `[Speaker A (Host)]: ${userTranscript}\n\n`;
            console.log("Background: User media transcribed.");
        } catch (err) {
            console.error("Background: Failed to transcribe user media audio:", err);
            combinedTranscript += "[Transcription Error for Host Audio]\n\n";
        }
    } else {
        console.log("Background: No user media audio to process.");
    }

    // Process tab audio
    if (tabAudioBase64) {
        console.log("Background: Processing tab audio for transcription.");
        const tabAudioBlob = base64ToBlob(tabAudioBase64, 'audio/webm');
        try {
            const tabTranscript = await sendToAssemblyAI(tabAudioBlob);
            combinedTranscript += `[Speaker B (Participants)]: ${tabTranscript}\n\n`;
            console.log("Background: Tab audio transcribed.");
        } catch (err) {
            console.error("Background: Failed to transcribe tab audio:", err);
            combinedTranscript += "[Transcription Error for Participants Audio]\n\n";
        }
    } else {
        console.log("Background: No tab audio to process.");
    }

    if (!combinedTranscript.trim()) {
        throw new Error("No transcript generated from either audio source. Cannot summarize.");
    }

    console.log("Background: Combined transcript prepared. Length:", combinedTranscript.length);
    console.log("Background: Sending combined transcript to DeepSeek for summarization.");
    const summary = await sendToDeepSeekAPI(combinedTranscript);
    console.log("Background: Summary received from DeepSeek.");

    return summary;
}

/**
 * Sends an audio Blob to AssemblyAI for transcription.
 * @param {Blob} audioBlob - The audio data as a Blob.
 * @returns {Promise<string>} A promise that resolves with the transcribed text.
 */
async function sendToAssemblyAI(audioBlob) {
    if (!audioBlob || audioBlob.size === 0) {
        throw new Error("No audio blob provided or audio blob is empty for AssemblyAI.");
    }
    // TODO: Replace with your actual AssemblyAI API Key
    const ASSEMBLY_API_KEY = "87c2bf3b211b4a73b23d4d21e64218b4";
    if (!ASSEMBLY_API_KEY || ASSEMBLY_API_KEY === "YOUR_ASSEMBLYAI_API_KEY") {
        console.error("AssemblyAI: API key not set. Please update background.js with your key.");
        throw new Error("AssemblyAI API key is missing.");
    }

    try {
        console.log("AssemblyAI: Uploading audio...");
        const uploadRes = await fetch("https://api.assemblyai.com/v2/upload", {
            method: "POST",
            headers: { Authorization: ASSEMBLY_API_KEY },
            body: audioBlob,
        });
        const uploadData = await uploadRes.json();
        if (!uploadData.upload_url) {
            throw new Error(`AssemblyAI Upload failed: ${JSON.stringify(uploadData)}`);
        }
        console.log("AssemblyAI: Audio uploaded. Upload URL:", uploadData.upload_url);

        console.log("AssemblyAI: Requesting transcription...");
        const transcriptionRes = await fetch("https://api.assemblyai.com/v2/transcript", {
            method: "POST",
            headers: {
                Authorization: ASSEMBLY_API_KEY,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ audio_url: uploadData.upload_url }),
        });
        const transcriptionData = await transcriptionRes.json();
        if (!transcriptionData.id) {
            throw new Error(`AssemblyAI Transcription request failed: ${JSON.stringify(transcriptionData)}`);
        }
        const transcriptId = transcriptionData.id;
        console.log("AssemblyAI: Transcription requested. Transcript ID:", transcriptId);

        let transcriptText = "";
        while (true) {
            await new Promise(res => setTimeout(res, 3000)); // Poll every 3 seconds
            const pollRes = await fetch(`https://api.assemblyai.com/v2/transcript/${transcriptId}`, {
                headers: { Authorization: ASSEMBLY_API_KEY },
            });
            const pollData = await pollRes.json();

            if (pollData.status === "completed") {
                transcriptText = pollData.text;
                console.log("AssemblyAI: Transcription completed.");
                break;
            } else if (pollData.status === "error") {
                throw new Error(`AssemblyAI error during transcription: ${pollData.error}`);
            } else {
                console.log(`AssemblyAI: Transcription status: ${pollData.status}...`);
            }
        }
        return transcriptText;

    } catch (err) {
        console.error("UnifiedMeetingSummarizer: AssemblyAI API failed:", err);
        throw err;
    }
}

/**
 * Sends transcribed text to DeepSeek API for summarization.
 * @param {string} transcriptText - The combined transcript text.
 * @returns {Promise<string>} A promise that resolves with the generated summary.
 */
async function sendToDeepSeekAPI(transcriptText) {
    if (!transcriptText || transcriptText.trim().length === 0) {
        throw new Error("No transcript text provided for summarization.");
    }
    // TODO: Replace with your actual DeepSeek API Key
    const DEEPSEEK_API_KEY = "sk-6ddc6415e9284e2098093e7b4c5a5b3e";
    if (!DEEPSEEK_API_KEY || DEEPSEEK_API_KEY === "YOUR_DEEPSEEK_API_KEY") {
        console.error("DeepSeek: API key not set. Please update background.js with your key.");
        throw new Error("DeepSeek API key is missing.");
    }

    try {
        console.log("DeepSeek: Sending text for summarization...");
        const summaryRes = await fetch("https://api.deepseek.com/chat/completions", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                model: "deepseek-chat",
                messages: [
                    {
                        role: "user",
                        content: `Summarize the following meeting transcript, focusing on key discussion points, decisions, and action items. Keep the summary concise, ideally under 300 words. Format it clearly with bullet points if appropriate:\n\n${transcriptText}`,
                    },
                ],
                max_tokens: 500
            }),
        });

        if (!summaryRes.ok) {
            const errorSummary = await summaryRes.text();
            throw new Error(`DeepSeek Summary API error: ${summaryRes.status} - ${errorSummary}`);
        }

        const summaryData = await summaryRes.json();
        const summary = summaryData.choices?.[0]?.message?.content || "No summary generated by DeepSeek.";
        console.log("DeepSeek: Summary received.");
        return summary;
    } catch (err) {
        console.error("UnifiedMeetingSummarizer: DeepSeek API failed:", err);
        throw err;
    }
}

/**
 * Main message listener for the background service worker.
 * Handles communication from content scripts and side panel.
 */
chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
    console.log("Background: Received message:", message.action, message);

    // Handles requests from side panel to get current recording status
    if (message.action === 'getRecordingStatus') {
        sendResponse({ isRecording: isRecording, error: recordingError });
        return true; // Keep the message channel open for sendResponse
    }

    // Handles initial user intent from content script (when "Yes" is clicked on the page)
    if (message.action === 'userIntendsToSummarize') {
        // Store current tabId persistently in local storage to survive service worker restarts
        await chrome.storage.local.set({ currentMeetingTabId: sender.tab.id });
        console.log("Background: User indicated intention to summarize. Stored tab ID:", sender.tab.id);
        sendResponse({ status: 'userIntentionReceived' });
        return true;
    }

    // Handles request from side panel to start full recording (mic + tab)
    if (message.action === 'startFullRecording') {
        // Retrieve currentTabId from local storage
        const { currentMeetingTabId } = await chrome.storage.local.get('currentMeetingTabId');

        if (!currentMeetingTabId) {
            const errMsg = "Please visit a meeting page (Google Meet, Zoom, or Teams) and click 'Yes' on the in-page prompt before starting the recording.";
            console.error("Background: No active tab ID found in storage.", errMsg);
            recordingError = errMsg;
            isRecording = false; // Ensure state is false on error
            chrome.runtime.sendMessage({ action: 'recordingErrorUpdate', error: recordingError }); // Update side panel
            sendResponse({ status: "error", error: recordingError }); // Respond to sidepanel.js immediately
            return true;
        }

        // Reset state for a new recording attempt
        isRecording = true; // Optimistically set to true, will be set to false on error
        userMediaAudioBase64 = null;
        tabAudioBase64 = null;
        recordingError = null;

        let micRecordingSuccessful = false;
        // 1. Tell content.js to start microphone recording
        try {
            console.log("Background: Sending startMicRecording to content.js on tab:", currentMeetingTabId);
            // Wait for content.js to confirm microphone started
            const micResponse = await chrome.tabs.sendMessage(currentMeetingTabId, { action: 'startMicRecording' });
            console.log("Background: Mic recording response from content.js:", micResponse);
            if (!micResponse || micResponse.status !== 'micRecordingStarted') {
                throw new Error(`Content script failed to start microphone. Status: ${micResponse?.status || 'no response'}`);
            }
            micRecordingSuccessful = true;
        } catch (error) {
            const errMsg = `Background: Error starting microphone recording on content.js: ${error.message}`;
            console.error(errMsg);
            recordingError = errMsg;
            isRecording = false; // Set to false on error
            chrome.runtime.sendMessage({ action: 'recordingErrorUpdate', error: recordingError }); // Update side panel
            sendResponse({ status: "error", error: recordingError }); // Respond to sidepanel.js immediately
            return true;
        }

        let tabRecordingSuccessful = false;
        // 2. Initiate tab recording via offscreen document
        try {
            console.log("Background: Attempting to get streamId for tab:", currentMeetingTabId);
            const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: currentMeetingTabId });

            if (!streamId) {
                throw new Error("Failed to get streamId for tabCapture. Ensure tab has active content and permissions.");
            }

            console.log("Background: Successfully got streamId:", streamId);

            await setupOffscreenDocument(); // Ensure offscreen document is ready
            console.log("Background: Sending startRecording message to offscreen document.");
            // Pass the recordingDurationMs to the offscreen document
            chrome.runtime.sendMessage({
                target: 'offscreen',
                type: 'startRecording',
                data: {
                    streamId: streamId,
                    tabId: currentMeetingTabId,
                    duration: recordingDurationMs // Pass the 2-hour duration
                }
            });
            tabRecordingSuccessful = true;
        } catch (error) {
            console.error('Background: Error getting streamId or starting tab recording:', error);
            recordingError = `Failed to start tab recording: ${error.message}`;
            isRecording = false; // Set to false on error
            chrome.runtime.sendMessage({ action: 'recordingErrorUpdate', error: recordingError }); // Update side panel
            sendResponse({ status: "error", error: recordingError }); // Respond to sidepanel.js immediately
            return true;
        }

        // IMPORTANT: If both mic and tab recording initiation are successful, send confirmation to the side panel
        if (micRecordingSuccessful && tabRecordingSuccessful) {
            console.log("Background: Both recording streams initiated successfully. Sending recordingStartedUpdate.");
            isRecording = true; // Confirm recording is truly considered active
            chrome.runtime.sendMessage({ action: 'recordingStartedUpdate' }); // Inform the side panel to update its UI
            sendResponse({ status: "Full recording initiated and confirmed" }); // Final response to side panel
        } else {
            // This fallback should ideally be caught by specific error blocks above, but included for robustness.
            const errMsg = "Background: Recording failed to fully initiate for unknown reasons.";
            console.error(errMsg);
            recordingError = errMsg;
            isRecording = false;
            chrome.runtime.sendMessage({ action: 'recordingErrorUpdate', error: recordingError });
            sendResponse({ status: "error", error: recordingError });
        }
        return true;
    }

    // Handles user microphone audio data received from content.js
    if (message.action === 'processUserAudio' && message.audioBase64) {
        console.log("Background: Received user media audio (microphone) from content.js.");
        userMediaAudioBase64 = message.audioBase64;
        console.log("Background: User media audio length:", userMediaAudioBase64.length);
        sendResponse({ status: "User audio received" });
        return true;
    }

    // Handles tab audio data received from offscreen document
    if (message.action === 'tabAudioRecorded' && message.audioBase64) {
        console.log("Background: Received tab audio from offscreen document.");
        tabAudioBase64 = message.audioBase64;
        console.log("Background: Tab audio length:", tabAudioBase64.length);
        sendResponse({ status: "Tab audio received" });
        return true;
    }

    // Handles request from side panel to stop recording
    if (message.action === "stopRecording") {
        console.log("Background: Received stopRecording request from side panel.");

        const { currentMeetingTabId } = await chrome.storage.local.get('currentMeetingTabId');

        // 1. Tell content.js to stop user media recording
        if (currentMeetingTabId) {
            try {
                await chrome.tabs.sendMessage(currentMeetingTabId, { action: 'stopAllRecordings' });
                console.log("Background: Sent stopAllRecordings to content.js.");
            } catch (e) {
                console.warn("Background: Could not send stopAllRecordings to content.js (tab might be closed or script unloaded):", e);
            }
        }

        // 2. Tell offscreen document to stop tab recording
        try {
            chrome.runtime.sendMessage({
                target: 'offscreen',
                type: 'stopRecording'
            });
            console.log("Background: Sent stopRecording message to offscreen document.");
        } catch (error) {
            console.warn("Background: Could not send stopRecording to offscreen document (it might already be closed):", error);
        }

        isRecording = false; // Update global state
        recordingError = null; // Clear any error
        await chrome.storage.local.remove('currentMeetingTabId'); // Clear stored tab ID

        // Allow a short delay for final audio chunks to be sent and processed
        setTimeout(async () => {
            console.log("Background: Processing recordings after stop signal...");
            if (!userMediaAudioBase64 && !tabAudioBase64) {
                const msg = "No audio data was captured from either source to summarize.";
                console.warn("Background:", msg);
                chrome.storage.local.set({ meetingSummary: msg });
                chrome.runtime.sendMessage({ action: 'summarySaved', summary: msg }); // Inform side panel of "no audio"
                sendResponse({ status: "No audio captured", summary: msg }); // Respond to side panel
                await closeOffscreenDocument();
                return;
            }

            try {
                const summary = await processAllAudioAndSummarize();
                console.log("Background: Final summary generated:", summary);
                chrome.storage.local.set({ meetingSummary: summary }, () => {
                    console.log("UnifiedMeetingSummarizer: Summary saved to chrome.storage");
                    chrome.runtime.sendMessage({ action: 'summarySaved', summary: summary }); // Inform side panel of summary
                    sendResponse({ status: "Summary saved", summary }); // Respond to side panel
                });
            } catch (err) {
                console.error("Background: Error during AI processing:", err);
                const errMsg = `Error generating summary: ${err.message}`;
                chrome.storage.local.set({ meetingSummary: errMsg });
                chrome.runtime.sendMessage({ action: 'recordingErrorUpdate', error: errMsg }); // Inform side panel of error
                sendResponse({ status: "Error", summary: errMsg }); // Respond to side panel
            } finally {
                // Ensure the offscreen document is closed regardless of transcription/summarization success/failure
                await closeOffscreenDocument();
            }
        }, 2000); // Give a moment for final audio chunks to be processed
        return true;
    }

    // Handles recording errors reported from content script or offscreen document
    if (message.action === 'recordingError') {
        console.error("Background: Received recording error:", message.error);
        isRecording = false; // Update global state
        recordingError = message.error;
        chrome.storage.local.set({ meetingSummary: `Recording failed: ${message.error}` });
        chrome.runtime.sendMessage({ action: 'recordingErrorUpdate', error: message.error }); // Update side panel
        const { currentMeetingTabId } = await chrome.storage.local.get('currentMeetingTabId');
        if (currentMeetingTabId) { // Tell content script to remove its prompt
            chrome.tabs.sendMessage(currentMeetingTabId, { action: 'cancelUserIntention' }).catch(e => console.warn("Failed to send cancelUserIntention to content.js", e));
        }
        await closeOffscreenDocument();
        await chrome.storage.local.remove('currentMeetingTabId'); // Clear stored tab ID
        return true;
    }

    // Handles cancellation from content script or side panel
    if (message.action === 'cancelRecording' || message.action === 'cancelRecordingFromSidePanel') {
        console.log("Background: User cancelled recording or intention from content script or side panel.");
        isRecording = false; // Update global state
        userMediaAudioBase64 = null;
        tabAudioBase64 = null;
        recordingError = null;
        chrome.storage.local.set({ meetingSummary: "Recording cancelled by user." });
        const { currentMeetingTabId } = await chrome.storage.local.get('currentMeetingTabId');
        if (currentMeetingTabId) { // Tell content script to remove its prompt
            chrome.tabs.sendMessage(currentMeetingTabId, { action: 'cancelUserIntention' }).catch(e => console.warn("Failed to send cancelUserIntention to content.js", e));
        }
        await closeOffscreenDocument();
        chrome.runtime.sendMessage({ action: 'recordingCancelled' }); // Update side panel
        await chrome.storage.local.remove('currentMeetingTabId'); // Clear stored tab ID
        sendResponse({ status: 'cancelled' }); // Respond to sender
        return true;
    }
});

// Open side panel when the extension icon is clicked
chrome.action.onClicked.addListener((tab) => {
    chrome.sidePanel.open({ windowId: tab.windowId });
});

