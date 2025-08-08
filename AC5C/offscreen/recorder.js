// offscreen/recorder.js
console.log("UnifiedMeetingSummarizer: Offscreen recorder.js script loaded.");

let mediaRecorder;
let recordedBlobs;
let mediaStream; // Stores the MediaStream object from tabCapture
let audioContext;
let mediaStreamSource;

document.addEventListener('DOMContentLoaded', () => {
    console.log("UnifiedMeetingSummarizer: Offscreen DOMContentLoaded event fired. Recorder script is ready.");

    chrome.runtime.onMessage.addListener(async (message) => {
        if (message.target !== 'offscreen') return;

        console.log("UnifiedMeetingSummarizer: Offscreen received message:", message.type);

        if (message.type === 'startRecording') {
            const { streamId, duration } = message.data;
            console.log("UnifiedMeetingSummarizer: Offscreen handling startRecording with streamId:", streamId);

            if (mediaRecorder && mediaRecorder.state !== 'inactive') {
                console.warn("UnifiedMeetingSummarizer: Offscreen stopping previous recorder before starting new one.");
                mediaRecorder.stop();
                if (mediaStream) {
                    mediaStream.getTracks().forEach(track => track.stop());
                }
                if (audioContext) {
                    audioContext.close();
                }
            }

            recordedBlobs = [];

            try {
                console.log("UnifiedMeetingSummarizer: Offscreen attempting to get media stream for tab capture with streamId:", streamId);
                mediaStream = await navigator.mediaDevices.getUserMedia({
                    audio: {
                        mandatory: {
                            chromeMediaSource: 'tab',
                            chromeMediaSourceId: streamId
                        }
                    }
                });
                console.log("UnifiedMeetingSummarizer: Offscreen successfully got MediaStream:", mediaStream);

                const audioTracks = mediaStream.getAudioTracks();
                if (audioTracks.length === 0) {
                    const errorMessage = "Offscreen: MediaStream has NO audio tracks for tab capture. Cannot record.";
                    console.error(errorMessage);
                    chrome.runtime.sendMessage({ action: 'recordingError', error: errorMessage });
                    if (mediaStream) {
                        mediaStream.getTracks().forEach(track => track.stop());
                    }
                    return;
                }

                console.log("UnifiedMeetingSummarizer: Offscreen Creating AudioContext and connecting stream.");
                audioContext = new AudioContext();
                mediaStreamSource = audioContext.createMediaStreamSource(mediaStream);
                mediaStreamSource.connect(audioContext.destination);
                console.log("UnifiedMeetingSummarizer: Offscreen AudioContext connected.");

                const mimeType = 'audio/webm;codecs=opus';
                if (!MediaRecorder.isTypeSupported(mimeType)) {
                    const errorMessage = `Offscreen: MediaRecorder does NOT support ${mimeType}.`;
                    console.error(errorMessage);
                    chrome.runtime.sendMessage({ action: 'recordingError', error: errorMessage });
                    if (mediaStream) {
                        mediaStream.getTracks().forEach(track => track.stop());
                    }
                    if (audioContext) {
                        audioContext.close();
                    }
                    return;
                } else {
                    console.log(`UnifiedMeetingSummarizer: Offscreen MediaRecorder supports ${mimeType}.`);
                }

                mediaRecorder = new MediaRecorder(mediaStream, { mimeType: mimeType });
                console.log("UnifiedMeetingSummarizer: Offscreen MediaRecorder created. Initial state:", mediaRecorder.state);

                mediaRecorder.ondataavailable = (event) => {
                    if (event.data && event.data.size > 0) {
                        recordedBlobs.push(event.data);
                        console.log("UnifiedMeetingSummarizer: Offscreen ondataavailable event received. Chunk size:", event.data.size);
                    } else {
                        console.warn("UnifiedMeetingSummarizer: Offscreen ondataavailable event received, but data is empty or null.");
                    }
                };

                mediaRecorder.onerror = (event) => {
                    console.error('UnifiedMeetingSummarizer: Offscreen MediaRecorder ERROR:', event.error);
                    chrome.runtime.sendMessage({ action: 'recordingError', error: `Tab Recorder Error: ${event.error.name}` });

                    if (mediaStream) {
                        mediaStream.getTracks().forEach(track => track.stop());
                    }
                    if (audioContext) {
                        audioContext.close();
                    }
                    if (mediaStreamSource) {
                        mediaStreamSource.disconnect();
                    }
                    recordedBlobs = null;
                    mediaRecorder = null;
                    mediaStream = null;
                    audioContext = null;
                    mediaStreamSource = null;
                };

                mediaRecorder.onstop = async () => {
                    console.log("UnifiedMeetingSummarizer: Offscreen MediaRecorder STOPPED. Final state:", mediaRecorder.state);

                    if (mediaStream) {
                        mediaStream.getTracks().forEach(track => track.stop());
                        console.log("UnifiedMeetingSummarizer: Offscreen MediaStream tracks stopped.");
                    }
                    if (audioContext) {
                        audioContext.close();
                        console.log("UnifiedMeetingSummarizer: Offscreen AudioContext closed.");
                    }
                    if (mediaStreamSource) {
                         mediaStreamSource.disconnect();
                         console.log("UnifiedMeetingSummarizer: Offscreen MediaStreamSource disconnected.");
                    }

                    if (recordedBlobs.length === 0) {
                        console.warn("UnifiedMeetingSummarizer: Offscreen No audio data was collected. Recorded Blobs length is 0.");
                        chrome.runtime.sendMessage({ action: 'recordingError', error: 'No tab audio data captured.' });
                        return;
                    }

                    const blob = new Blob(recordedBlobs, { type: mimeType });
                    console.log("UnifiedMeetingSummarizer: Offscreen created Blob from recorded data. Size:", blob.size);

                    const base64 = await new Promise((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onloadend = () => {
                            if (reader.result) {
                                resolve(reader.result.split(',')[1]);
                            } else {
                                reject(new Error("FileReader result is null or empty."));
                            }
                        };
                        reader.onerror = () => reject(new Error(`FileReader error: ${reader.error.name}`));
                        reader.readAsDataURL(blob);
                    });

                    console.log("UnifiedMeetingSummarizer: Offscreen Sending base64 tab audio to background script.");
                    try {
                        await chrome.runtime.sendMessage({
                            action: 'tabAudioRecorded',
                            audioBase64: base64,
                            type: mimeType
                        });
                        console.log("UnifiedMeetingSummarizer: Offscreen Successfully sent tab audio to background script.");
                    } catch (error) {
                        console.error("UnifiedMeetingSummarizer: Offscreen Error sending tab audio to background script:", error);
                        chrome.runtime.sendMessage({ action: 'recordingError', error: `Failed to send tab recording: ${error.message}` });
                    }

                    recordedBlobs = null;
                    mediaRecorder = null;
                    mediaStream = null;
                    audioContext = null;
                    mediaStreamSource = null;
                };

                mediaRecorder.start(10); // Start recording with 10ms timeslice
                console.log("UnifiedMeetingSummarizer: Offscreen MediaRecorder start() called. Current state:", mediaRecorder.state);

                setTimeout(() => {
                    if (mediaRecorder && mediaRecorder.state === 'recording') {
                        console.log("UnifiedMeetingSummarizer: Offscreen Timeout reached. Stopping MediaRecorder.");
                        mediaRecorder.stop();
                    } else {
                        console.log("UnifiedMeetingSummarizer: Offscreen Timeout reached, but MediaRecorder not in 'recording' state (current state: " + (mediaRecorder ? mediaRecorder.state : 'null') + ").");
                    }
                }, duration);

            } catch (error) {
                console.error('UnifiedMeetingSummarizer: Offscreen Error in getUserMedia (tabCapture) or MediaRecorder setup:', error);
                chrome.runtime.sendMessage({ action: 'recordingError', error: `Offscreen tab recording setup failed: ${error.message}` });
                if (mediaStream) {
                    mediaStream.getTracks().forEach(track => track.stop());
                }
                if (audioContext) {
                    audioContext.close();
                }
                if (mediaStreamSource) {
                    mediaStreamSource.disconnect();
                }
                recordedBlobs = null;
                mediaRecorder = null;
                mediaStream = null;
                audioContext = null;
                mediaStreamSource = null;
            }
        } else if (message.type === 'stopRecording') {
            console.log("UnifiedMeetingSummarizer: Offscreen received stopRecording message.");
            if (mediaRecorder && mediaRecorder.state === 'recording') {
                mediaRecorder.stop();
                console.log("UnifiedMeetingSummarizer: Offscreen MediaRecorder manually stopped.");
            } else {
                console.log("UnifiedMeetingSummarizer: Offscreen MediaRecorder not active, no need to stop.");
            }
        }
    });
});