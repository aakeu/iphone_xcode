// // content.js code file

// console.log("UnifiedMeetingSummarizer: content.js loaded");

// let userMediaRecorder = null;
// let userMediaAudioChunks = [];
// let recordingTimeoutId = null;


// function checkMeetingPlatform() {
//     console.log("UnifiedMeetingSummarizer: Checking meeting platform");
//     const url = window.location.href;

//     // Refined detection for active meeting URLs
//     // Google Meet: Checks for the standard meeting code pattern (e.g., /abc-defg-hij)
//     const isGoogleMeetActive = /meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/.test(url);
//     // Zoom: Checks for the '/j/' segment which indicates joining a meeting
//     const isZoomActive = url.includes("zoom.us/j/");
//     // Microsoft Teams: Checks for '/l/meetup/' which indicates a Teams meeting link
//     const isTeamsActive = url.includes("teams.microsoft.com/l/meetup/");

//     console.log("UnifiedMeetingSummarizer: URL:", url, { isGoogleMeetActive, isZoomActive, isTeamsActive });

//     if (isGoogleMeetActive || isZoomActive || isTeamsActive) {
//         console.log("UnifiedMeetingSummarizer: Active meeting platform detected, showing prompt.");
//         showSummaryPrompt();
//     } else {
//         // If not on an active meeting page, ensure any existing prompts are removed.
//         console.log("UnifiedMeetingSummarizer: Not on an active meeting page. Ensuring prompts are hidden.");
//         removeSummaryPrompt(); // Remove the initial "Would you like a summary?" prompt
//         removeClickExtensionPrompt(); // Remove the "Click extension icon" prompt
//     }
// }

// async function startUserMediaRecording() {
//     try {
//         console.log("UnifiedMeetingSummarizer: Requesting user microphone access.");
//         const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

//         userMediaRecorder = new MediaRecorder(stream);
//         userMediaAudioChunks = [];

//         userMediaRecorder.ondataavailable = event => {
//             if (event.data.size > 0) {
//                 userMediaAudioChunks.push(event.data);
//                 console.log(`UnifiedMeetingSummarizer: User media data available, chunk size: ${event.data.size}`);
//             }
//         };

//         userMediaRecorder.onstop = () => {
//             const audioBlob = new Blob(userMediaAudioChunks, { type: 'audio/webm' });
//             console.log("UnifiedMeetingSummarizer: User media recording finished, sending to background.");

//             const reader = new FileReader();
//             reader.onloadend = () => {
//                 const base64Audio = reader.result.split(',')[1];
//                 chrome.runtime.sendMessage({ action: 'processUserAudio', audioBase64: base64Audio }, response => {
//                     console.log("UnifiedMeetingSummarizer: Sent user audio to background. Response:", response);
//                 });
//             };
//             reader.readAsDataURL(audioBlob);

//             // Stop all tracks to release microphone
//             stream.getTracks().forEach(track => track.stop());
//             console.log("UnifiedMeetingSummarizer: User media stream tracks stopped.");
//         };

//         userMediaRecorder.start();
//         console.log("UnifiedMeetingSummarizer: User media recording started. State:", userMediaRecorder.state);

//         const maxRecordingDuration = 2 * 60 * 60 * 1000; // 2 hours in milliseconds, consistent with background.js
//         recordingTimeoutId = setTimeout(() => {
//             if (userMediaRecorder && userMediaRecorder.state !== 'inactive') {
//                 userMediaRecorder.stop();
//                 console.log("UnifiedMeetingSummarizer: User media recording stopped by timeout.");
//             }
//         }, maxRecordingDuration);

//         // Add window unload listener only when recording starts
//         window.addEventListener('beforeunload', handleUnload);

//     } catch (err) {
//         console.error("UnifiedMeetingSummarizer: Error accessing microphone:", err);
//         alert("Microphone access failed. Please allow microphone permissions for the extension.");
//         chrome.runtime.sendMessage({ action: 'recordingError', error: 'Microphone access failed.' });
//     }
// }

// function handleUnload() {
//     if (userMediaRecorder && userMediaRecorder.state !== 'inactive') {
//         clearTimeout(recordingTimeoutId);
//         userMediaRecorder.stop();
//         console.log("UnifiedMeetingSummarizer: User media recording stopped on tab unload.");
//     }
//     window.removeEventListener('beforeunload', handleUnload); // Clean up listener
// }

// // Function to show the initial summary prompt
// function showSummaryPrompt() {
//     // Prevent showing if already exists or if click extension prompt is showing
//     if (document.getElementById("summaryPrompt") || document.getElementById("clickExtensionPrompt")) return;

//     const promptDiv = document.createElement("div");
//     promptDiv.id = "summaryPrompt";
//     promptDiv.style = `
//         position: fixed;
//         top: 10px; /* Adjusted to top */
//         right: 10px;
//         background: #fff;
//         border: 2px solid #333;
//         padding: 15px;
//         z-index: 9999;
//         box-shadow: 0 4px 8px rgba(0,0,0,0.2);
//         border-radius: 5px;
//         font-family: sans-serif;
//         color: #333;
//     `;
//     promptDiv.innerHTML = `
//         <p style="margin: 0 0 10px 0; font-weight: bold;">Would you like a summary of this meeting?</p>
//         <button id="startSummary" style="margin-right: 10px; padding: 8px 15px; background-color: #4CAF50; color: white; border: none; border-radius: 4px; cursor: pointer;">Yes, Start Summary</button>
//         <button id="cancelSummary" style="padding: 8px 15px; background-color: #f44336; color: white; border: none; border-radius: 4px; cursor: pointer;">No</button>
//         <p id="errorMessage" style="color: red; margin: 10px 0 0 0; display: none;"></p>
//     `;
//     document.body.appendChild(promptDiv);

//     document.getElementById("startSummary").addEventListener("click", () => {
//         console.log("UnifiedMeetingSummarizer: User clicked Yes on initial prompt.");
//         promptDiv.remove(); // Remove the initial prompt here
//         // Display the instruction to open the extension
//         showClickExtensionPrompt();
//         // Inform background that user intends to summarize
//         chrome.runtime.sendMessage({ action: 'userIntendsToSummarize' });
//     });

//     document.getElementById("cancelSummary").addEventListener("click", () => {
//         console.log("UnifiedMeetingSummarizer: Cancel clicked. Not summarizing.");
//         promptDiv.remove();
//         chrome.runtime.sendMessage({ action: 'cancelRecording' });
//     });
// }

// // Function to remove the initial summary prompt
// function removeSummaryPrompt() {
//     const prompt = document.getElementById("summaryPrompt");
//     if (prompt) {
//         prompt.remove();
//         console.log("UnifiedMeetingSummarizer: Removed inicialmente summary prompt.");
//     }
// }

// // Function to show the prompt instructing user to click the extension icon
// function showClickExtensionPrompt() {
//     if (document.getElementById("clickExtensionPrompt")) return;

//     const instructionDiv = document.createElement("div");
//     instructionDiv.id = "clickExtensionPrompt";
//     instructionDiv.style = `
//         position: fixed;
//         top: 10px; /* Adjusted to top */
//         right: 10px;
//         background: #fff;
//         border: 2px solid #333;
//         padding: 15px;
//         z-index: 9999;
//         box-shadow: 0 4px 8px rgba(0,0,0,0.2);
//         border-radius: 5px;
//         font-family: sans-serif;
//         color: #333;
//         text-align: center;
//     `;
//     instructionDiv.innerHTML = `
//         <p style="margin: 0 0 10px 0; font-weight: bold;">To proceed with Meeting summarization:</p>
//         <p style="margin: 0;">Please open the <strong style="color: #007bff;">QuickSearchPlus Meeting Summarizer</strong> side panel and confirm your consent by clicking</p>
//         <p style="margin: 0;"><strong style="color: #007bff;">"I Agree"</strong>.</p>
//     `;
//     document.body.appendChild(instructionDiv);
// }

// // Function to remove the click extension prompt
// function removeClickExtensionPrompt() {
//     const prompt = document.getElementById("clickExtensionPrompt");
//     if (prompt) {
//         prompt.remove();
//         console.log("UnifiedMeetingSummarizer: Removed click extension prompt.");
//     }
// }

// function init() {
//     console.log("UnifiedMeetingSummarizer: Initializing content script");
//     checkMeetingPlatform(); // Initial check on page load

//     let lastUrl = window.location.href;
//     // Use MutationObserver to detect URL changes (e.g., navigating within Google Meet)
//     const observer = new MutationObserver(() => {
//         if (window.location.href !== lastUrl) {
//             lastUrl = window.location.href;
//             console.log("UnifiedMeetingSummarizer: URL changed, re-checking platform.");
//             checkMeetingPlatform(); // Re-check on URL change
//         }
//     });
//     // Observe changes to the document body, which can indicate URL changes in SPAs
//     observer.observe(document.body, { childList: true, subtree: true });

//     chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
//         if (message.action === 'startMicRecording') {
//             console.log("UnifiedMeetingSummarizer: Received startMicRecording message from background.");
//             removeClickExtensionPrompt(); // Hide the instruction prompt
//             startUserMediaRecording(); // Start the microphone recording
//             sendResponse({ status: 'micRecordingStarted' });
//             return true;
//         } else if (message.action === 'stopAllRecordings') {
//             console.log("UnifiedMeetingSummarizer: Received stopAllRecordings message from background.");
//             if (userMediaRecorder && userMediaRecorder.state !== 'inactive') {
//                 clearTimeout(recordingTimeoutId);
//                 userMediaRecorder.stop();
//                 console.log("UnifiedMeetingSummarizer: User media recording stopped by background script.");
//             }
//             window.removeEventListener('beforeunload', handleUnload); // Clean up listener
//             sendResponse({ status: 'userMediaStopped' });
//             return true;
//         } else if (message.action === 'cancelUserIntention') {
//             console.log("UnifiedMeetingSummarizer: Received cancelUserIntention from background.");
//             removeSummaryPrompt(); // In case the initial prompt is still there
//             removeClickExtensionPrompt(); // Hide the instruction prompt
//             sendResponse({ status: 'userIntentionCancelled' });
//             return true;
//         }
//     });
// }

// init();


// contentscript.js

// script.js / contentscript.js

console.log("UnifiedMeetingSummarizer: content script loaded");

let userMediaRecorder = null;
let userMediaAudioChunks = [];
let recordingTimeoutId = null;
let isHostMicMuted = false;

// === 1. PAUSE/RESUME HELPERS ===
function pauseUserMediaRecording() {
  if (
    userMediaRecorder &&
    userMediaRecorder.state === "recording" &&
    typeof userMediaRecorder.pause === "function"
  ) {
    userMediaRecorder.pause();
    console.log("UnifiedMeetingSummarizer: Paused mic recording (Meet UI mic muted)");
  }
}
function resumeUserMediaRecording() {
  if (
    userMediaRecorder &&
    userMediaRecorder.state === "paused" &&
    typeof userMediaRecorder.resume === "function"
  ) {
    userMediaRecorder.resume();
    console.log("UnifiedMeetingSummarizer: Resumed mic recording (Meet UI mic unmuted)");
  }
}

// === 2. GOOGLE MEET MUTE DETECTION WITH SELECTOR & TIMESTAMP LOGGING ===
function monitorGoogleMeetMuteButton() {
  // Your selector (points to a div inside the mute button)
  const selector = "#yDmH0d > c-wiz > div > div > div.TKU8Od > div.crqnQb > div > div:nth-child(8) > div > div > div.Tmb7Fd > div > div.fswXR > div > div > div > div.GKGgdd.z46ilf > span > button > div";
  let innerDiv = document.querySelector(selector);

  function findButton(node) {
    while (node && node.tagName !== "BUTTON") {
      node = node.parentElement;
    }
    return node;
  }

  function setupMuteBtnListener(muteBtn) {
    const observer = new MutationObserver(() => {
      checkMuteState(muteBtn);
    });
    observer.observe(muteBtn, { attributes: true });

    muteBtn.addEventListener("click", () => {
      setTimeout(() => checkMuteState(muteBtn), 100);
    });

    checkMuteState(muteBtn);
  }

  function checkMuteState(muteBtn) {
    let muted = false;
    const now = new Date().toLocaleTimeString();
    const aria = (muteBtn.getAttribute("aria-label") || "").toLowerCase();
    const dataMuted = muteBtn.getAttribute("data-is-muted");
    if (aria.includes("turn on microphone")) muted = true;
    else if (aria.includes("turn off microphone")) muted = false;
    else if (typeof dataMuted === "string") muted = dataMuted === "true";
    setHostMicMuted(muted, now);
  }

  function setHostMicMuted(muted, now) {
    if (isHostMicMuted !== muted) {
      isHostMicMuted = muted;
      if (muted) {
        console.log(`[UnifiedMeetingSummarizer] [${now}] Google Meet UI: Mic MUTED (pausing recording).`);
        pauseUserMediaRecording();
      } else {
        console.log(`[UnifiedMeetingSummarizer] [${now}] Google Meet UI: Mic UNMUTED (resuming recording).`);
        resumeUserMediaRecording();
      }
    }
  }

  // If innerDiv not found, observe DOM until it appears
  if (!innerDiv) {
    const observer = new MutationObserver(() => {
      innerDiv = document.querySelector(selector);
      if (innerDiv) {
        observer.disconnect();
        const muteBtn = findButton(innerDiv);
        if (muteBtn) setupMuteBtnListener(muteBtn);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    const muteBtn = findButton(innerDiv);
    if (muteBtn) setupMuteBtnListener(muteBtn);
    else console.warn("UnifiedMeetingSummarizer: Mute button not found from provided selector!");
  }
}

// === 3. MEETING PLATFORM DETECTION & UI PROMPTS ===
function checkMeetingPlatform() {
  const url = window.location.href;

  const isGoogleMeetActive = /meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/.test(url);
  const isZoomActive = url.includes("zoom.us/j/");
  const isTeamsActive = url.includes("teams.microsoft.com/l/meetup/");

  if (isGoogleMeetActive) {
    monitorGoogleMeetMuteButton();
    showSummaryPrompt();
  } else if (isZoomActive) {
    showSummaryPrompt();
  } else if (isTeamsActive) {
    showSummaryPrompt();
  } else {
    removeSummaryPrompt();
    removeClickExtensionPrompt();
  }
}

// === 4. RECORDING LOGIC ===
async function startUserMediaRecording() {
  try {
    console.log("UnifiedMeetingSummarizer: Requesting user microphone access.");
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    userMediaRecorder = new MediaRecorder(stream);
    userMediaAudioChunks = [];

    userMediaRecorder.ondataavailable = event => {
      if (event.data.size > 0) {
        userMediaAudioChunks.push(event.data);
        console.log(`UnifiedMeetingSummarizer: User media data available, chunk size: ${event.data.size}`);
      }
    };

    userMediaRecorder.onstop = () => {
      const audioBlob = new Blob(userMediaAudioChunks, { type: "audio/webm" });
      console.log("UnifiedMeetingSummarizer: User media recording finished, sending to background.");

      const reader = new FileReader();
      reader.onloadend = () => {
        const base64Audio = reader.result.split(",")[1];
        chrome.runtime.sendMessage({ action: "processUserAudio", audioBase64: base64Audio }, response => {
          console.log("UnifiedMeetingSummarizer: Sent user audio to background. Response:", response);
        });
      };
      reader.readAsDataURL(audioBlob);

      stream.getTracks().forEach(track => track.stop());
      console.log("UnifiedMeetingSummarizer: User media stream tracks stopped.");
    };

    userMediaRecorder.start();
    console.log("UnifiedMeetingSummarizer: User media recording started. State:", userMediaRecorder.state);

    recordingTimeoutId = setTimeout(() => {
      if (userMediaRecorder && userMediaRecorder.state !== "inactive") {
        userMediaRecorder.stop();
        console.log("UnifiedMeetingSummarizer: User media recording stopped by timeout.");
      }
    }, 2 * 60 * 60 * 1000); // 2 hours

    window.addEventListener("beforeunload", handleUnload);

  } catch (err) {
    console.error("UnifiedMeetingSummarizer: Error accessing microphone:", err);
    alert("Microphone access failed. Please allow microphone permissions for the extension.");
    chrome.runtime.sendMessage({ action: "recordingError", error: "Microphone access failed." });
  }
}

function handleUnload() {
  if (userMediaRecorder && userMediaRecorder.state !== "inactive") {
    clearTimeout(recordingTimeoutId);
    userMediaRecorder.stop();
    console.log("UnifiedMeetingSummarizer: User media recording stopped on tab unload.");
  }
  window.removeEventListener("beforeunload", handleUnload);
}

// === 5. PROMPT UI FUNCTIONS ===
function showSummaryPrompt() {
  if (document.getElementById("summaryPrompt") || document.getElementById("clickExtensionPrompt")) return;

  const promptDiv = document.createElement("div");
  promptDiv.id = "summaryPrompt";
  promptDiv.style = `
      position: fixed;
      top: 10px;
      right: 10px;
      background: #fff;
      border: 2px solid #333;
      padding: 15px;
      z-index: 9999;
      box-shadow: 0 4px 8px rgba(0,0,0,0.2);
      border-radius: 5px;
      font-family: sans-serif;
      color: #333;
  `;
  promptDiv.innerHTML = `
      <p style="margin: 0 0 10px 0; font-weight: bold;">Would you like a summary of this meeting?</p>
      <button id="startSummary" style="margin-right: 10px; padding: 8px 15px; background-color: #4CAF50; color: white; border: none; border-radius: 4px; cursor: pointer;">Yes, Start Summary</button>
      <button id="cancelSummary" style="padding: 8px 15px; background-color: #f44336; color: white; border: none; border-radius: 4px; cursor: pointer;">No</button>
      <p id="errorMessage" style="color: red; margin: 10px 0 0 0; display: none;"></p>
  `;
  document.body.appendChild(promptDiv);

  document.getElementById("startSummary").addEventListener("click", () => {
    console.log("UnifiedMeetingSummarizer: User clicked Yes on initial prompt.");
    promptDiv.remove();
    showClickExtensionPrompt();
    chrome.runtime.sendMessage({ action: 'userIntendsToSummarize' });
  });

  document.getElementById("cancelSummary").addEventListener("click", () => {
    console.log("UnifiedMeetingSummarizer: Cancel clicked. Not summarizing.");
    promptDiv.remove();
    chrome.runtime.sendMessage({ action: 'cancelRecording' });
  });
}

function removeSummaryPrompt() {
  const prompt = document.getElementById("summaryPrompt");
  if (prompt) {
    prompt.remove();
    console.log("UnifiedMeetingSummarizer: Removed initial summary prompt.");
  }
}

function showClickExtensionPrompt() {
  if (document.getElementById("clickExtensionPrompt")) return;

  const instructionDiv = document.createElement("div");
  instructionDiv.id = "clickExtensionPrompt";
  instructionDiv.style = `
      position: fixed;
      top: 10px;
      right: 10px;
      background: #fff;
      border: 2px solid #333;
      padding: 15px;
      z-index: 9999;
      box-shadow: 0 4px 8px rgba(0,0,0,0.2);
      border-radius: 5px;
      font-family: sans-serif;
      color: #333;
      text-align: center;
  `;
  instructionDiv.innerHTML = `
      <p style="margin: 0 0 10px 0; font-weight: bold;">To proceed with Meeting summarization:</p>
      <p style="margin: 0;">Please open the <strong style="color: #007bff;">QuickSearchPlus Meeting Summarizer</strong> side panel and confirm your consent by clicking</p>
      <p style="margin: 0;"><strong style="color: #007bff;">"I Agree"</strong>.</p>
  `;
  document.body.appendChild(instructionDiv);
}

function removeClickExtensionPrompt() {
  const prompt = document.getElementById("clickExtensionPrompt");
  if (prompt) {
    prompt.remove();
    console.log("UnifiedMeetingSummarizer: Removed click extension prompt.");
  }
}

// === 6. MAIN INIT (URL OBSERVER, MESSAGE HANDLING) ===
function init() {
  console.log("UnifiedMeetingSummarizer: Initializing content script");
  checkMeetingPlatform();

  let lastUrl = window.location.href;
  const observer = new MutationObserver(() => {
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      console.log("UnifiedMeetingSummarizer: URL changed, re-checking platform.");
      checkMeetingPlatform();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "startMicRecording") {
      console.log("UnifiedMeetingSummarizer: Received startMicRecording message from background.");
      removeClickExtensionPrompt();
      startUserMediaRecording();
      sendResponse({ status: "micRecordingStarted" });
      return true;
    } else if (message.action === "stopAllRecordings") {
      console.log("UnifiedMeetingSummarizer: Received stopAllRecordings message from background.");
      if (userMediaRecorder && userMediaRecorder.state !== "inactive") {
        clearTimeout(recordingTimeoutId);
        userMediaRecorder.stop();
        console.log("UnifiedMeetingSummarizer: User media recording stopped by background script.");
      }
      window.removeEventListener("beforeunload", handleUnload);
      sendResponse({ status: "userMediaStopped" });
      return true;
    } else if (message.action === "cancelUserIntention") {
      console.log("UnifiedMeetingSummarizer: Received cancelUserIntention from background.");
      removeSummaryPrompt();
      removeClickExtensionPrompt();
      sendResponse({ status: "userIntentionCancelled" });
      return true;
    }
  });
}

init();

