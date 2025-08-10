// Trial Experience JavaScript

// Trial words data
const trialWords = [
    {
        chinese: '你好',
        bopomofo: 'ㄋㄧˇ ㄏㄠˇ',
        pinyin: 'nǐ hǎo',
        english: 'Hello',
        audioUrl: '/audio/ni-hao.mp3',
        targetAccuracy: 0.7
    },
    {
        chinese: '謝謝',
        bopomofo: 'ㄒㄧㄝˋ ㄒㄧㄝˋ',
        pinyin: 'xiè xiè', 
        english: 'Thank you',
        audioUrl: '/audio/xie-xie.mp3',
        targetAccuracy: 0.7
    },
    {
        chinese: '再見',
        bopomofo: 'ㄗㄞˋ ㄐㄧㄢˋ',
        pinyin: 'zài jiàn',
        english: 'Goodbye',
        audioUrl: '/audio/zai-jian.mp3',
        targetAccuracy: 0.7
    },
    {
        chinese: '好',
        bopomofo: 'ㄏㄠˇ',
        pinyin: 'hǎo',
        english: 'Good',
        audioUrl: '/audio/hao.mp3',
        targetAccuracy: 0.75
    },
    {
        chinese: '不好',
        bopomofo: 'ㄅㄨˋ ㄏㄠˇ',
        pinyin: 'bù hǎo',
        english: 'Not good',
        audioUrl: '/audio/bu-hao.mp3',
        targetAccuracy: 0.65
    }
];

// State management
let currentWordIndex = 0;
let isRecording = false;
let mediaRecorder = null;
let audioChunks = [];
let wordAccuracies = [];
let animationFrame = null;

// DOM Elements
const tryNowBtn = document.getElementById('try-now-btn');
const trialSection = document.getElementById('trial-section');
const trialClose = document.getElementById('trial-close');
const playAudioBtn = document.getElementById('play-audio');
const recordBtn = document.getElementById('record-btn');
const accuracyDisplay = document.getElementById('accuracy-display');
const accuracyFill = document.getElementById('accuracy-fill');
const accuracyPercent = document.getElementById('accuracy-percent');
const accuracyFeedback = document.getElementById('accuracy-feedback');
const nextWordBtn = document.getElementById('next-word-btn');
const progressDots = document.querySelectorAll('.dot');
const trialCompleteModal = document.getElementById('trial-complete-modal');
const skipRegistration = document.getElementById('skip-registration');
const waveformCanvas = document.getElementById('waveform-canvas');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    setupAudioContext();
    updateWordDisplay();
});

// Event Listeners
function setupEventListeners() {
    tryNowBtn.addEventListener('click', startTrial);
    trialClose.addEventListener('click', closeTrial);
    playAudioBtn.addEventListener('click', playAudio);
    recordBtn.addEventListener('mousedown', startRecording);
    recordBtn.addEventListener('mouseup', stopRecording);
    recordBtn.addEventListener('touchstart', startRecording);
    recordBtn.addEventListener('touchend', stopRecording);
    nextWordBtn.addEventListener('click', nextWord);
    skipRegistration.addEventListener('click', () => {
        trialCompleteModal.classList.add('hidden');
        closeTrial();
    });
}

// Start trial experience
function startTrial() {
    trialSection.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    
    // Smooth scroll to trial section
    trialSection.scrollIntoView({ behavior: 'smooth' });
    
    // Play first word audio after a short delay
    setTimeout(() => {
        playAudio();
    }, 500);
}

// Close trial
function closeTrial() {
    trialSection.classList.add('hidden');
    document.body.style.overflow = 'auto';
    currentWordIndex = 0;
    wordAccuracies = [];
    updateWordDisplay();
}

// Update word display
function updateWordDisplay() {
    const word = trialWords[currentWordIndex];
    
    document.querySelector('.word-chinese').textContent = word.chinese;
    document.querySelector('.word-bopomofo').textContent = word.bopomofo;
    document.querySelector('.word-pinyin').textContent = word.pinyin;
    document.querySelector('.word-english').textContent = word.english;
    
    // Update progress dots
    progressDots.forEach((dot, index) => {
        dot.classList.remove('active', 'completed');
        if (index === currentWordIndex) {
            dot.classList.add('active');
        } else if (index < currentWordIndex) {
            dot.classList.add('completed');
        }
    });
    
    // Reset accuracy display
    accuracyDisplay.classList.add('hidden');
    nextWordBtn.classList.add('hidden');
}

// Play audio
async function playAudio() {
    const word = trialWords[currentWordIndex];
    
    // Simulate audio playback (in production, would play actual audio file)
    playAudioBtn.disabled = true;
    playAudioBtn.innerHTML = `
        <svg viewBox="0 0 24 24" width="32" height="32">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z"/>
        </svg>
        <span>Playing...</span>
    `;
    
    // Simulate audio duration
    setTimeout(() => {
        playAudioBtn.disabled = false;
        playAudioBtn.innerHTML = `
            <svg viewBox="0 0 24 24" width="32" height="32">
                <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>
            </svg>
            <span>Listen Again</span>
        `;
    }, 2000);
    
    // Show waveform animation
    animateWaveform();
}

// Audio Context for visualization
let audioContext = null;
let analyser = null;

function setupAudioContext() {
    try {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
    } catch (e) {
        console.log('Web Audio API not supported');
    }
}

// Waveform animation
function animateWaveform() {
    const canvas = waveformCanvas;
    const ctx = canvas.getContext('2d');
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    
    let phase = 0;
    
    function draw() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = '#4ECDC4';
        ctx.lineWidth = 2;
        ctx.beginPath();
        
        for (let x = 0; x < canvas.width; x += 5) {
            const y = canvas.height / 2 + Math.sin((x + phase) * 0.02) * 20 * Math.random();
            if (x === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }
        
        ctx.stroke();
        phase += 2;
        
        if (phase < 200) {
            animationFrame = requestAnimationFrame(draw);
        }
    }
    
    draw();
}

// Start recording
async function startRecording(e) {
    e.preventDefault();
    
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert('Your browser does not support audio recording');
        return;
    }
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        audioChunks = [];
        
        mediaRecorder.ondataavailable = (event) => {
            audioChunks.push(event.data);
        };
        
        mediaRecorder.onstop = () => {
            const audioBlob = new Blob(audioChunks, { type: 'audio/wav' });
            analyzeAudio(audioBlob);
        };
        
        mediaRecorder.start();
        isRecording = true;
        recordBtn.classList.add('recording');
        recordBtn.innerHTML = `
            <svg viewBox="0 0 24 24" width="24" height="24">
                <path d="M9 9h6v6H9z"/>
            </svg>
            <span>Recording...</span>
        `;
        
        // Visual feedback
        animateRecordingWaveform();
        
    } catch (err) {
        console.error('Error accessing microphone:', err);
        alert('Please allow microphone access to practice pronunciation');
    }
}

// Stop recording
function stopRecording(e) {
    e.preventDefault();
    
    if (isRecording && mediaRecorder) {
        mediaRecorder.stop();
        mediaRecorder.stream.getTracks().forEach(track => track.stop());
        isRecording = false;
        recordBtn.classList.remove('recording');
        recordBtn.innerHTML = `
            <svg viewBox="0 0 24 24" width="24" height="24">
                <path d="M12 14c1.66 0 2.99-1.34 2.99-3L15 5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/>
            </svg>
            <span>Hold to Practice</span>
        `;
    }
}

// Animate recording waveform
function animateRecordingWaveform() {
    const canvas = waveformCanvas;
    const ctx = canvas.getContext('2d');
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    
    function draw() {
        if (!isRecording) return;
        
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = '#FF6B6B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        
        for (let x = 0; x < canvas.width; x += 5) {
            const y = canvas.height / 2 + (Math.random() - 0.5) * 40;
            if (x === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }
        
        ctx.stroke();
        requestAnimationFrame(draw);
    }
    
    draw();
}

// Analyze audio (simulate pronunciation analysis)
function analyzeAudio(audioBlob) {
    // In production, this would send audio to backend for analysis
    // For demo, simulate with random accuracy
    
    const baseAccuracy = 0.5 + Math.random() * 0.5; // 50-100%
    const word = trialWords[currentWordIndex];
    
    // Adjust accuracy based on word difficulty
    let accuracy = baseAccuracy;
    if (currentWordIndex === 0 && wordAccuracies.length === 0) {
        // First attempt tends to be lower
        accuracy = Math.max(0.4, accuracy - 0.2);
    } else if (wordAccuracies.length > 0) {
        // Improvement over time
        accuracy = Math.min(1, accuracy + 0.1);
    }
    
    displayAccuracy(accuracy);
    wordAccuracies.push({ word: word.chinese, accuracy });
}

// Display accuracy results
function displayAccuracy(accuracy) {
    accuracyDisplay.classList.remove('hidden');
    
    const percent = Math.round(accuracy * 100);
    accuracyPercent.textContent = `${percent}%`;
    
    // Update fill width and color
    accuracyFill.style.width = `${percent}%`;
    
    // Color based on accuracy
    let color, feedback;
    if (accuracy >= 0.9) {
        color = 'linear-gradient(135deg, #84fab0 0%, #8fd3f4 100%)';
        feedback = 'Perfect! 🎉';
    } else if (accuracy >= 0.8) {
        color = 'linear-gradient(135deg, #a8e063 0%, #56ab2f 100%)';
        feedback = 'Great job!';
    } else if (accuracy >= 0.7) {
        color = 'linear-gradient(135deg, #ffd89b 0%, #19547b 100%)';
        feedback = 'Good! Try once more';
    } else if (accuracy >= 0.6) {
        color = 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)';
        feedback = 'Getting there! Focus on tones';
    } else {
        color = 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)';
        feedback = 'Keep practicing! Listen again';
    }
    
    accuracyFill.style.background = color;
    accuracyFeedback.textContent = feedback;
    
    // Show next button if accuracy is good enough
    if (accuracy >= trialWords[currentWordIndex].targetAccuracy) {
        nextWordBtn.classList.remove('hidden');
        
        // Add celebration animation
        celebrateSuccess();
    }
}

// Celebration animation
function celebrateSuccess() {
    const container = document.querySelector('.trial-container');
    
    // Create confetti elements
    for (let i = 0; i < 20; i++) {
        const confetti = document.createElement('div');
        confetti.style.position = 'absolute';
        confetti.style.width = '10px';
        confetti.style.height = '10px';
        confetti.style.background = ['#FF6B6B', '#4ECDC4', '#FFE66D', '#764ba2'][Math.floor(Math.random() * 4)];
        confetti.style.left = Math.random() * 100 + '%';
        confetti.style.top = '-10px';
        confetti.style.borderRadius = '50%';
        confetti.style.pointerEvents = 'none';
        confetti.style.zIndex = '1000';
        
        container.appendChild(confetti);
        
        // Animate falling
        confetti.animate([
            { transform: 'translateY(0) rotate(0deg)', opacity: 1 },
            { transform: `translateY(${window.innerHeight}px) rotate(${Math.random() * 360}deg)`, opacity: 0 }
        ], {
            duration: 2000 + Math.random() * 1000,
            easing: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)'
        }).onfinish = () => confetti.remove();
    }
}

// Next word
function nextWord() {
    currentWordIndex++;
    
    if (currentWordIndex >= trialWords.length) {
        showTrialComplete();
    } else {
        updateWordDisplay();
        accuracyDisplay.classList.add('hidden');
        nextWordBtn.classList.add('hidden');
        
        // Auto-play next word
        setTimeout(() => {
            playAudio();
        }, 500);
    }
}

// Show trial complete modal
function showTrialComplete() {
    // Calculate statistics
    const avgAccuracy = wordAccuracies.reduce((sum, w) => sum + w.accuracy, 0) / wordAccuracies.length;
    const bestWord = wordAccuracies.reduce((best, current) => 
        current.accuracy > best.accuracy ? current : best
    );
    
    // Update modal content
    document.getElementById('avg-accuracy').textContent = `${Math.round(avgAccuracy * 100)}%`;
    document.getElementById('best-word').textContent = `${bestWord.word} (${Math.round(bestWord.accuracy * 100)}%)`;
    
    // Show modal
    trialCompleteModal.classList.remove('hidden');
}

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (trialSection.classList.contains('hidden')) return;
    
    switch(e.key) {
        case ' ':
            e.preventDefault();
            if (!isRecording) {
                startRecording(e);
            }
            break;
        case 'Enter':
            if (!nextWordBtn.classList.contains('hidden')) {
                nextWord();
            }
            break;
        case 'Escape':
            closeTrial();
            break;
    }
});

document.addEventListener('keyup', (e) => {
    if (e.key === ' ' && isRecording) {
        e.preventDefault();
        stopRecording(e);
    }
});