// sidepanel.js code file

document.addEventListener('DOMContentLoaded', () => {
    // Get references to UI elements
    const consentSection = document.getElementById('consentSection');
    const recordingSection = document.getElementById('recordingSection');

    const agreeBtn = document.getElementById('agreeBtn');
    const disagreeBtn = document.getElementById('disagreeBtn');

    const recordButton = document.getElementById('recordButton');
    const cancelButton = document.getElementById('cancelButton');
    const statusMessage = document.getElementById('statusMessage');
    const summaryDisplay = document.getElementById('summaryDisplay');

    // Function to update UI based on recording status
    function updateUI(isRecording, error = null, summary = null) {
        if (isRecording) {
            // Show recording section, hide consent section
            consentSection.style.display = 'none';
            recordingSection.style.display = 'flex';

            recordButton.textContent = 'Stop Recording';
            recordButton.classList.add('stop');
            statusMessage.textContent = 'Summarization in progress - we are capturing key points to help you stay focused.';
            statusMessage.style.color = 'green';
            recordButton.disabled = false;
            cancelButton.style.display = 'inline-block';
        } else {
            // Determine which section to show based on error/summary presence
            if (error || summary) {
                consentSection.style.display = 'none';
                recordingSection.style.display = 'flex';
            } else {
                consentSection.style.display = 'flex';
                recordingSection.style.display = 'none';
            }

            recordButton.textContent = 'I Agree';
            recordButton.classList.remove('stop');
            if (error) {
                statusMessage.textContent = `Error: ${error}`;
                statusMessage.style.color = 'red';
                summaryDisplay.textContent = '';
            } else if (summary) {
                statusMessage.textContent = 'Summary generated!';
                statusMessage.style.color = 'blue';
            } else {
                statusMessage.textContent = 'Ready to summarize. Click "I Agree" to start.';
                statusMessage.style.color = 'black';
                summaryDisplay.textContent = '';
            }
            recordButton.disabled = false;
            cancelButton.style.display = 'inline-block';
        }

        // Display summary if provided or retrieved from storage
        if (summary) {
            summaryDisplay.textContent = `Summary:\n${summary}`;
        }
    }

    // Initial check when side panel opens to reflect current recording status
    chrome.runtime.sendMessage({ action: 'getRecordingStatus' }, (response) => {
        if (response) {
            console.log("SidePanel: Initial recording status:", response.isRecording, "Error:", response.error);
            updateUI(response.isRecording, response.error);
        } else {
            console.log("SidePanel: No response for initial recording status. Assuming not recording.");
            updateUI(false, "Could not get status. Please try again.");
        }
    });

    // --- Event Listeners ---

    // Initial 'I Agree' button in the consent section
    agreeBtn.addEventListener('click', () => {
        console.log("SidePanel: User clicked 'I Agree' on consent message.");
        // Switch to the recording section UI immediately
        consentSection.style.display = 'none';
        recordingSection.style.display = 'flex';
        statusMessage.textContent = 'Attempting to start recording... Please wait.';
        statusMessage.style.color = 'orange';
        recordButton.disabled = true;
        cancelButton.disabled = true;

        chrome.runtime.sendMessage({ action: 'startFullRecording' }, (response) => {
            console.log("SidePanel: Initial response from startFullRecording request:", response);
            if (response && response.status === 'error') {
                updateUI(false, response.error);
                recordButton.disabled = false;
                cancelButton.disabled = false;
            }
        });
    });

    // Initial 'Cancel' button in the consent section
    disagreeBtn.addEventListener('click', () => {
        console.log("SidePanel: User clicked 'Cancel' on consent message.");
        chrome.runtime.sendMessage({ action: 'cancelRecordingFromSidePanel' }, () => {
            // Do not close side panel; let user reopen it if needed
            updateUI(false, 'Recording cancelled.');
        });
    });

    // 'I Agree' / 'Stop Recording' button in the recording section
    recordButton.addEventListener('click', () => {
        if (recordButton.textContent === 'I Agree') {
            statusMessage.textContent = 'Attempting to start recording... Please wait.';
            statusMessage.style.color = 'orange';
            recordButton.disabled = true;
            cancelButton.disabled = true;

            chrome.runtime.sendMessage({ action: 'startFullRecording' }, (response) => {
                console.log("SidePanel: Initial response from startFullRecording request (fallback):", response);
                if (response && response.status === 'error') {
                    updateUI(false, response.error);
                    recordButton.disabled = false;
                    cancelButton.disabled = false;
                }
            });
        } else if (recordButton.textContent === 'Stop Recording') {
            statusMessage.textContent = 'Stopping recording and generating summary...';
            statusMessage.style.color = 'orange';
            recordButton.disabled = true;
            cancelButton.disabled = true;

            chrome.runtime.sendMessage({ action: 'stopRecording' }, (response) => {
                console.log("SidePanel: Response from stopRecording:", response);
            });
        }
    });

    // 'Cancel' button in the recording section
    cancelButton.addEventListener('click', () => {
        statusMessage.textContent = 'Cancelling recording...';
        statusMessage.style.color = 'orange';
        recordButton.disabled = true;
        cancelButton.disabled = true;

        chrome.runtime.sendMessage({ action: 'cancelRecordingFromSidePanel' }, () => {
            updateUI(false, 'Recording cancelled.');
        });
    });

    // Listener for real-time updates from background.js
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message.action === 'recordingStartedUpdate') {
            console.log("SidePanel: Received recordingStartedUpdate message from background.");
            updateUI(true);
            recordButton.disabled = false;
            cancelButton.disabled = false;
        } else if (message.action === 'recordingErrorUpdate') {
            console.error("SidePanel: Received recordingErrorUpdate message from background:", message.error);
            updateUI(false, message.error);
            recordButton.disabled = false;
            cancelButton.disabled = false;
        } else if (message.action === 'recordingCancelled') {
            console.log("SidePanel: Received recordingCancelled message from background.");
            updateUI(false, 'Recording cancelled.');
            summaryDisplay.textContent = '';
            recordButton.disabled = false;
            cancelButton.disabled = false;
        } else if (message.action === 'summarySaved') {
            console.log("SidePanel: Received summarySaved message from background. Summary:", message.summary);
            updateUI(false, null, message.summary);
            recordButton.disabled = false;
            cancelButton.disabled = false;
        }
    });

    // Retrieve and display previous session summary if available from storage
    chrome.storage.local.get('meetingSummary', (data) => {
        if (data.meetingSummary) {
            const currentStatus = statusMessage.textContent;
            if (!currentStatus.includes("active") && !currentStatus.includes("Error")) {
                summaryDisplay.textContent = `Last Session Summary:\n${data.meetingSummary}`;
            }
        }
    });
});