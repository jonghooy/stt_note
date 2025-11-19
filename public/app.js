let mediaRecorder = null;
let audioContext = null;
let websocket = null;
let isRecording = false;
let currentTranscriptItem = null; // Track current transcript element (single container)
let lastFinalText = ''; // Track last final text to prevent duplicates
let allTranscripts = []; // Store all transcript texts
let selectedMicId = null; // Selected microphone device ID
let testMicStream = null; // Stream for mic testing
let testMicContext = null; // Audio context for mic testing
let testMicAnalyser = null; // Analyser for mic level

const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const clearBtn = document.getElementById('clearBtn');
const testMicBtn = document.getElementById('testMicBtn');
const micSelect = document.getElementById('micSelect');
const micLevel = document.getElementById('micLevel');
const status = document.getElementById('status');
const transcriptContainer = document.getElementById('transcriptContainer');
const recordingIndicator = document.getElementById('recordingIndicator');

// VAD settings elements
const minSilenceInput = document.getElementById('minSilence');
const minSilenceValue = document.getElementById('minSilenceValue');
const vadThresholdInput = document.getElementById('vadThreshold');
const vadThresholdValue = document.getElementById('vadThresholdValue');
const minSpeechInput = document.getElementById('minSpeech');
const minSpeechValue = document.getElementById('minSpeechValue');

// Event Listeners
startBtn.addEventListener('click', startRecording);
stopBtn.addEventListener('click', stopRecording);
clearBtn.addEventListener('click', clearTranscript);
testMicBtn.addEventListener('click', toggleMicTest);
micSelect.addEventListener('change', handleMicSelect);

// VAD settings event listeners
minSilenceInput.addEventListener('input', (e) => {
    minSilenceValue.textContent = e.target.value;
});
vadThresholdInput.addEventListener('input', (e) => {
    vadThresholdValue.textContent = e.target.value;
});
minSpeechInput.addEventListener('input', (e) => {
    minSpeechValue.textContent = e.target.value;
});

// Audio source selection
const audioSourceRadios = document.querySelectorAll('input[name="audioSource"]');
const microphoneSettings = document.getElementById('microphoneSettings');
const systemAudioSettings = document.getElementById('systemAudioSettings');

audioSourceRadios.forEach(radio => {
    radio.addEventListener('change', (e) => {
        if (e.target.value === 'microphone') {
            microphoneSettings.style.display = 'block';
            systemAudioSettings.style.display = 'none';
        } else {
            microphoneSettings.style.display = 'none';
            systemAudioSettings.style.display = 'block';
        }
    });
});

// Initialize microphone list on page load
loadMicrophones();

async function startRecording() {
    try {
        updateStatus('토큰을 가져오는 중...', 'idle');

        // Get token from server
        const tokenResponse = await fetch('/api/token');
        if (!tokenResponse.ok) {
            throw new Error('Failed to get token');
        }
        const { token } = await tokenResponse.json();

        updateStatus('오디오 권한을 요청 중...', 'idle');

        // Check selected audio source
        const selectedSource = document.querySelector('input[name="audioSource"]:checked').value;
        let stream;

        if (selectedSource === 'system') {
            // Capture system audio (tab audio or screen audio)
            try {
                stream = await navigator.mediaDevices.getDisplayMedia({
                    video: true,
                    audio: {
                        channelCount: 1,
                        sampleRate: 16000,
                        echoCancellation: true,
                        noiseSuppression: true,
                        autoGainControl: true
                    }
                });

                // Extract only audio track
                const audioTrack = stream.getAudioTracks()[0];
                if (!audioTrack) {
                    throw new Error('오디오 트랙을 찾을 수 없습니다. 화면 공유 시 "오디오 공유" 옵션을 활성화해주세요.');
                }

                // Stop video track if exists
                const videoTrack = stream.getVideoTracks()[0];
                if (videoTrack) {
                    videoTrack.stop();
                }

                // Create new stream with only audio
                stream = new MediaStream([audioTrack]);
                console.log('시스템 오디오 캡처 성공');
            } catch (error) {
                console.error('시스템 오디오 캡처 실패:', error);
                throw new Error('시스템 오디오 캡처 실패: ' + error.message);
            }
        } else {
            // Get microphone access with selected device
            const audioConstraints = {
                channelCount: 1,
                sampleRate: 16000,
                echoCancellation: true,
                noiseSuppression: true,
            };

            if (selectedMicId) {
                audioConstraints.deviceId = { exact: selectedMicId };
            }

            stream = await navigator.mediaDevices.getUserMedia({
                audio: audioConstraints
            });
        }

        // Set up audio context
        audioContext = new AudioContext({ sampleRate: 16000 });
        const source = audioContext.createMediaStreamSource(stream);

        // Create a script processor for audio data
        const processor = audioContext.createScriptProcessor(4096, 1, 1);

        source.connect(processor);
        processor.connect(audioContext.destination);

        // Get VAD settings
        const minSilence = minSilenceInput.value;
        const vadThreshold = vadThresholdInput.value;
        const minSpeech = minSpeechInput.value;

        // Connect to ElevenLabs WebSocket - V2 API with Korean language and VAD settings
        const wsUrl = `wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=${token}&audio_format=pcm_16000&commit_strategy=vad&include_timestamps=true&language_code=ko&min_silence_duration_ms=${minSilence}&vad_threshold=${vadThreshold}&min_speech_duration_ms=${minSpeech}`;
        console.log('Connecting to Scribe V2 (Korean) with VAD settings:', {
            min_silence_duration_ms: minSilence,
            vad_threshold: vadThreshold,
            min_speech_duration_ms: minSpeech
        });
        websocket = new WebSocket(wsUrl);

        websocket.onopen = () => {
            console.log('WebSocket connected!');
            updateStatus('🎤 녹음 중... 말씀해 주세요!', 'recording');
            isRecording = true;
            startBtn.disabled = true;
            stopBtn.disabled = false;
            recordingIndicator.classList.add('active');
        };

        websocket.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                console.log('Received:', data);

                // Handle different message types
                if (data.message_type === 'session_started') {
                    console.log('✅ Scribe V2 Session started (Korean):', data);
                    updateStatus('🎤 녹음 중... 한국어로 말씀해 주세요! (Scribe V2)', 'recording');
                } else if (data.message_type === 'partial_transcript') {
                    if (data.text) {
                        console.log('📝 Partial:', data.text);
                        addTranscript(data.text, false);
                    }
                } else if (data.message_type === 'committed_transcript_with_timestamps') {
                    // Handle timestamped transcript (priority over regular committed)
                    if (data.text) {
                        console.log('✅ Committed with timestamps:', data);
                        addTranscript(data.text, true, data.words);
                    }
                } else if (data.message_type === 'committed_transcript') {
                    // Only handle if we don't have timestamps version
                    if (data.text) {
                        console.log('✅ Committed:', data.text);
                        addTranscript(data.text, true);
                    }
                } else if (data.message_type === 'quota_exceeded') {
                    console.error('❌ Quota exceeded:', data);
                    updateStatus('⚠️ API 할당량 초과: ElevenLabs 크레딧을 확인해주세요', 'error');
                    stopRecording();
                } else if (data.message_type === 'error' || data.message_type === 'auth_error') {
                    console.error('❌ Server error:', data);
                    updateStatus(`에러: ${data.error || data.message || 'Unknown error'}`, 'error');
                    stopRecording();
                }
            } catch (error) {
                console.error('Error parsing message:', error);
            }
        };

        websocket.onerror = (error) => {
            console.error('WebSocket error:', error);
            updateStatus('에러 발생: WebSocket 연결 실패', 'error');
            stopRecording();
        };

        websocket.onclose = (event) => {
            console.log('WebSocket closed:', event.code, event.reason);
            if (isRecording) {
                updateStatus('연결이 종료되었습니다', 'idle');
            }
        };

        // Process audio and send to WebSocket
        processor.onaudioprocess = (e) => {
            if (websocket && websocket.readyState === WebSocket.OPEN) {
                const inputData = e.inputBuffer.getChannelData(0);

                // Convert Float32Array to Int16Array (PCM16)
                const pcm16 = new Int16Array(inputData.length);
                for (let i = 0; i < inputData.length; i++) {
                    const s = Math.max(-1, Math.min(1, inputData[i]));
                    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
                }

                // Convert to base64 for the new API format
                const audioBase64 = arrayBufferToBase64(pcm16.buffer);

                // Send in the new message format
                const message = {
                    message_type: 'input_audio_chunk',
                    audio_base_64: audioBase64
                };

                websocket.send(JSON.stringify(message));
            }
        };

        // Store references for cleanup
        mediaRecorder = { stream, processor, source };

    } catch (error) {
        console.error('Error starting recording:', error);
        updateStatus(`에러: ${error.message}`, 'error');
        stopRecording();
    }
}

// Helper function to convert ArrayBuffer to base64
function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

function stopRecording() {
    isRecording = false;
    startBtn.disabled = false;
    stopBtn.disabled = true;
    recordingIndicator.classList.remove('active');

    if (websocket) {
        websocket.close();
        websocket = null;
    }

    if (mediaRecorder) {
        if (mediaRecorder.stream) {
            mediaRecorder.stream.getTracks().forEach(track => track.stop());
        }
        if (mediaRecorder.processor) {
            mediaRecorder.processor.disconnect();
        }
        if (mediaRecorder.source) {
            mediaRecorder.source.disconnect();
        }
        mediaRecorder = null;
    }

    if (audioContext) {
        audioContext.close();
        audioContext = null;
    }

    updateStatus('녹음 중지됨', 'idle');
}

function addTranscript(text, isFinal, words) {
    // Remove empty state if exists
    const emptyState = transcriptContainer.querySelector('.empty-state');
    if (emptyState) {
        emptyState.remove();
    }

    const now = new Date();
    const timeStr = now.toLocaleTimeString('ko-KR');

    if (isFinal) {
        // Check for duplicate final text
        if (text === lastFinalText) {
            console.log('⚠️ Duplicate final transcript ignored:', text);
            return;
        }
        lastFinalText = text;

        // Check if this text already exists in final transcripts (partial overlap)
        const alreadyExists = allTranscripts.some(t => t === text);
        if (alreadyExists) {
            console.log('⚠️ Text already in final transcripts:', text);
            return;
        }

        // Add to transcript collection
        allTranscripts.push(text);
        console.log('✅ Added final:', text);
    }

    // Create or update single transcript container
    if (!currentTranscriptItem) {
        currentTranscriptItem = document.createElement('div');
        currentTranscriptItem.className = 'transcript-item';
        transcriptContainer.appendChild(currentTranscriptItem);
    }

    // Build display text
    let displayText = '';

    // Show all final transcripts
    if (allTranscripts.length > 0) {
        displayText = allTranscripts.map(t => escapeHtml(t)).join('<br>');
    }

    // Add current partial if not final - but only show NEW content
    if (!isFinal) {
        // Remove already finalized content from partial text
        let partialText = text;

        // Check if partial contains previously finalized text
        const combinedFinal = allTranscripts.join(' ');
        if (partialText.startsWith(combinedFinal)) {
            // Remove the final part from partial
            partialText = partialText.substring(combinedFinal.length).trim();
        }

        // Only show partial if there's new content
        if (partialText) {
            if (displayText) {
                displayText += '<br><span style="color: #999;">' + escapeHtml(partialText) + '</span>';
            } else {
                displayText = '<span style="color: #999;">' + escapeHtml(partialText) + '</span>';
            }
        }
    }

    // Update the single container
    currentTranscriptItem.innerHTML = `
        <div class="text" style="line-height: 1.8;">${displayText}</div>
        <div class="meta">
            <span>${isFinal ? '✓ Final' : '⋯ Partial'}</span>
            <span>${timeStr}</span>
        </div>
    `;

    // Auto scroll to bottom to see latest
    transcriptContainer.scrollTop = transcriptContainer.scrollHeight;
}

function clearTranscript() {
    currentTranscriptItem = null; // Reset transcript item
    lastFinalText = ''; // Reset last final text
    allTranscripts = []; // Clear all transcripts
    transcriptContainer.innerHTML = `
        <div class="empty-state">
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"></path>
            </svg>
            <p>음성 인식 결과가 여기에 표시됩니다</p>
        </div>
    `;
}

function updateStatus(message, type) {
    status.textContent = message;
    status.className = `status ${type}`;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Load available microphones
async function loadMicrophones() {
    try {
        // Request permission first
        await navigator.mediaDevices.getUserMedia({ audio: true });

        const devices = await navigator.mediaDevices.enumerateDevices();
        const audioInputs = devices.filter(device => device.kind === 'audioinput');

        micSelect.innerHTML = '<option value="">기본 마이크</option>';

        audioInputs.forEach((device, index) => {
            const option = document.createElement('option');
            option.value = device.deviceId;
            option.textContent = device.label || `마이크 ${index + 1}`;
            micSelect.appendChild(option);
        });

        console.log(`${audioInputs.length}개의 마이크를 찾았습니다.`);
    } catch (error) {
        console.error('마이크 목록 로드 실패:', error);
        micSelect.innerHTML = '<option value="">마이크 권한을 허용해주세요</option>';
    }
}

// Handle microphone selection
function handleMicSelect(event) {
    selectedMicId = event.target.value || null;
    console.log('선택된 마이크:', selectedMicId || '기본');
}

// Toggle microphone test
async function toggleMicTest() {
    if (testMicStream) {
        // Stop testing
        stopMicTest();
        testMicBtn.textContent = '마이크 테스트';
        testMicBtn.style.background = '#ff9800';
    } else {
        // Start testing
        try {
            const audioConstraints = {
                echoCancellation: true,
                noiseSuppression: true,
            };

            if (selectedMicId) {
                audioConstraints.deviceId = { exact: selectedMicId };
            }

            testMicStream = await navigator.mediaDevices.getUserMedia({
                audio: audioConstraints
            });

            testMicContext = new AudioContext();
            const source = testMicContext.createMediaStreamSource(testMicStream);
            testMicAnalyser = testMicContext.createAnalyser();
            testMicAnalyser.fftSize = 256;

            source.connect(testMicAnalyser);

            testMicBtn.textContent = '테스트 중지';
            testMicBtn.style.background = '#f44336';

            // Visualize microphone level
            visualizeMicLevel();
        } catch (error) {
            console.error('마이크 테스트 시작 실패:', error);
            alert('마이크 테스트를 시작할 수 없습니다: ' + error.message);
        }
    }
}

// Stop microphone test
function stopMicTest() {
    if (testMicStream) {
        testMicStream.getTracks().forEach(track => track.stop());
        testMicStream = null;
    }

    if (testMicContext) {
        testMicContext.close();
        testMicContext = null;
    }

    testMicAnalyser = null;
    micLevel.style.width = '0%';
}

// Visualize microphone level
function visualizeMicLevel() {
    if (!testMicAnalyser) return;

    const dataArray = new Uint8Array(testMicAnalyser.frequencyBinCount);

    function update() {
        if (!testMicAnalyser) return;

        testMicAnalyser.getByteFrequencyData(dataArray);

        // Calculate average volume
        const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
        const percentage = Math.min(100, (average / 255) * 100 * 2); // Amplify for better visibility

        micLevel.style.width = percentage + '%';

        // Change color based on level
        if (percentage > 70) {
            micLevel.style.background = 'linear-gradient(90deg, #f44336, #ff5722)';
        } else if (percentage > 40) {
            micLevel.style.background = 'linear-gradient(90deg, #ff9800, #ffc107)';
        } else {
            micLevel.style.background = 'linear-gradient(90deg, #4caf50, #8bc34a)';
        }

        requestAnimationFrame(update);
    }

    update();
}
