// LincPlayer - Intelligent Sound System
// Powered by Web Audio API

let audioContext;
let audioSource;
let analyser;
let gainNode;
let bassFilter, midFilter, trebleFilter;
let convolver, reverbGain;
let isPlaying = false;
let animationId;

// UI Elements
const fileInput = document.getElementById('audio-file');
const playPauseBtn = document.getElementById('play-pause-btn');
const stopBtn = document.getElementById('stop-btn');
const volumeSlider = document.getElementById('volume-slider');
const reverbSlider = document.getElementById('reverb-slider');
const bassSlider = document.getElementById('bass-slider');
const midSlider = document.getElementById('mid-slider');
const trebleSlider = document.getElementById('treble-slider');
const canvas = document.getElementById('visualizer');
const canvasCtx = canvas.getContext('2d');
const songTitle = document.getElementById('song-title');
const artistName = document.getElementById('artist');

// Initialize Audio Context (must be user-initiated)
function initAudio() {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();

        // Create Nodes
        gainNode = audioContext.createGain();
        analyser = audioContext.createAnalyser();

        // EQ Filters
        bassFilter = audioContext.createBiquadFilter();
        bassFilter.type = 'lowshelf';
        bassFilter.frequency.value = 200; // Hz

        midFilter = audioContext.createBiquadFilter();
        midFilter.type = 'peaking';
        midFilter.frequency.value = 1000; // Hz
        midFilter.Q.value = 1;

        trebleFilter = audioContext.createBiquadFilter();
        trebleFilter.type = 'highshelf';
        trebleFilter.frequency.value = 3000; // Hz

        // Reverb (Convolver)
        convolver = audioContext.createConvolver();
        convolver.buffer = createImpulseResponse(2, 2, false); // 2 seconds reverb

        reverbGain = audioContext.createGain();
        reverbGain.gain.value = 0; // Start dry

        // Connect Graph: 
        // Source -> Bass -> Mid -> Treble -> Gain -> Analyser -> Destination
        //                                         -> Reverb -> Gain -> Analyser

        bassFilter.connect(midFilter);
        midFilter.connect(trebleFilter);
        trebleFilter.connect(gainNode);

        // Dry path
        gainNode.connect(analyser);

        // Wet path (Reverb)
        gainNode.connect(convolver);
        convolver.connect(reverbGain);
        reverbGain.connect(analyser);

        analyser.connect(audioContext.destination);

        // Visualizer Setup
        analyser.fftSize = 256;
    }
}

// Create Synthetic Impulse Response for Reverb
function createImpulseResponse(duration, decay, reverse) {
    const sampleRate = audioContext.sampleRate;
    const length = sampleRate * duration;
    const impulse = audioContext.createBuffer(2, length, sampleRate);
    const left = impulse.getChannelData(0);
    const right = impulse.getChannelData(1);

    for (let i = 0; i < length; i++) {
        const n = reverse ? length - i : i;
        // Simple exponential decay noise
        left[i] = (Math.random() * 2 - 1) * Math.pow(1 - n / length, decay);
        right[i] = (Math.random() * 2 - 1) * Math.pow(1 - n / length, decay);
    }
    return impulse;
}

// Handle File Upload
fileInput.addEventListener('change', function (e) {
    const file = e.target.files[0];
    if (!file) return;

    initAudio();

    // Update UI
    songTitle.textContent = file.name.replace(/\.[^/.]+$/, "");
    artistName.textContent = "Local File";
    playPauseBtn.disabled = false;
    stopBtn.disabled = false;

    const reader = new FileReader();
    reader.onload = function (e) {
        console.log("File read, decoding audio data...");
        const arrayBuffer = e.target.result;
        audioContext.decodeAudioData(arrayBuffer, function (buffer) {
            console.log("Audio decoded successfully.");
            if (audioSource) {
                try { audioSource.stop(); } catch (e) { }
                audioSource.disconnect();
            }
            audioSource = audioContext.createBufferSource();
            audioSource.buffer = buffer;
            audioSource.connect(bassFilter); // Connect to start of EQ chain

            audioSource.onended = () => {
                console.log("Audio playback ended.");
                isPlaying = false;
                updatePlayBtn();
            };

            // Auto play
            console.log("Starting playback...");
            audioSource.start(0);
            startPlayback();
        }, function (err) {
            console.error("Error decoding audio data:", err);
            alert("Error decoding audio file. Please try another file.");
        });
    };
    reader.readAsArrayBuffer(file);
});

function startPlayback() {
    if (audioContext.state === 'suspended') {
        console.log("Resuming AudioContext...");
        audioContext.resume().then(() => {
            console.log("AudioContext resumed.");
        });
    }
    isPlaying = true;
    updatePlayBtn();
    drawVisualizer();
}

function pausePlayback() {
    if (audioContext.state === 'running') {
        audioContext.suspend();
    }
    isPlaying = false;
    updatePlayBtn();
    cancelAnimationFrame(animationId);
}

function stopPlayback() {
    if (audioSource) {
        try {
            audioSource.stop();
        } catch (e) { }
    }
    isPlaying = false;
    updatePlayBtn();
    cancelAnimationFrame(animationId);
    canvasCtx.clearRect(0, 0, canvas.width, canvas.height);
}

playPauseBtn.addEventListener('click', () => {
    if (isPlaying) {
        pausePlayback();
    } else {
        startPlayback();
    }
});

stopBtn.addEventListener('click', stopPlayback);

function updatePlayBtn() {
    const icon = playPauseBtn.querySelector('i');
    if (isPlaying) {
        icon.classList.remove('fa-play');
        icon.classList.add('fa-pause');
    } else {
        icon.classList.remove('fa-pause');
        icon.classList.add('fa-play');
    }
}

// Volume & EQ & Reverb
volumeSlider.addEventListener('input', (e) => {
    if (gainNode) {
        gainNode.gain.value = e.target.value;
    }
});

reverbSlider.addEventListener('input', (e) => {
    if (reverbGain) {
        reverbGain.gain.value = e.target.value;
    }
});

bassSlider.addEventListener('input', (e) => {
    if (bassFilter) {
        bassFilter.gain.value = e.target.value;
    }
});

midSlider.addEventListener('input', (e) => {
    if (midFilter) {
        midFilter.gain.value = e.target.value;
    }
});

trebleSlider.addEventListener('input', (e) => {
    if (trebleFilter) {
        trebleFilter.gain.value = e.target.value;
    }
});

// Visualizer
function drawVisualizer() {
    animationId = requestAnimationFrame(drawVisualizer);

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    analyser.getByteFrequencyData(dataArray);

    canvasCtx.clearRect(0, 0, canvas.width, canvas.height);

    const barWidth = (canvas.width / bufferLength) * 2.5;
    let barHeight;
    let x = 0;

    for (let i = 0; i < bufferLength; i++) {
        barHeight = dataArray[i] / 2;

        // Gradient color based on height
        const r = barHeight + (25 * (i / bufferLength));
        const g = 250 * (i / bufferLength);
        const b = 50;

        canvasCtx.fillStyle = `rgb(${r},${g},${b})`;
        canvasCtx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);

        x += barWidth + 1;
    }
}

// Resize canvas
function resizeCanvas() {
    canvas.width = canvas.parentElement.clientWidth;
    canvas.height = canvas.parentElement.clientHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();