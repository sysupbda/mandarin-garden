# PRD-003: Pronunciation Analysis & Rating Engine

## Executive Summary
This PRD defines the pronunciation analysis and rating system that captures user speech, analyzes Taiwan Mandarin pronunciation accuracy including tones, and provides real-time visual feedback with detailed scoring metrics.

## 1. Overview

### 1.1 Purpose
Implement a comprehensive pronunciation analysis engine that accurately evaluates Taiwan Mandarin speech, accounting for regional pronunciation characteristics, tonal accuracy, and providing actionable feedback for improvement.

### 1.2 Scope
- Multi-engine speech recognition approach
- Taiwan-specific pronunciation scoring
- Real-time visual feedback
- Detailed phoneme and tone analysis
- Progress tracking and improvement metrics

## 2. User Stories

### 2.1 Core User Stories
- **US-001**: As a learner, I want immediate feedback on my pronunciation accuracy
- **US-002**: As a learner, I want to see which specific sounds I need to improve
- **US-003**: As a learner, I want visual representation of tones while speaking
- **US-004**: As an ADHD learner, I want engaging visual feedback that maintains attention
- **US-005**: As a learner, I want to track my pronunciation improvement over time

### 2.2 Acceptance Criteria
- Pronunciation scoring within 500ms of speech completion
- Tone detection accuracy > 85% for clear speech
- Visual feedback updates in real-time (< 50ms latency)
- Detailed breakdown by initial, final, and tone
- Historical comparison showing improvement

## 3. Functional Requirements

### 3.1 Speech Capture & Processing

#### 3.1.1 Audio Capture Configuration
```typescript
interface AudioCaptureConfig {
  sampleRate: 16000 | 44100;
  channels: 1; // Mono for speech
  bitDepth: 16;
  encoding: 'pcm' | 'wav';
  
  // Noise reduction
  preprocessing: {
    noiseGate: boolean;
    threshold_db: -40;
    echoCalculation: boolean;
    voiceActivityDetection: boolean;
  };
  
  // Recording controls
  recording: {
    maxDuration_ms: 30000;
    silenceDetection: {
      enabled: boolean;
      threshold_db: -35;
      duration_ms: 1500;
    };
    autoGain: boolean;
  };
}
```

#### 3.1.2 Voice Activity Detection
```swift
class VoiceActivityDetector {
    private let energyThreshold: Float = -35.0 // dB
    private let zeroCrossingRate: Float = 0.1
    
    func detectSpeech(
        audioBuffer: AVAudioPCMBuffer
    ) -> SpeechSegment? {
        let energy = calculateEnergy(audioBuffer)
        let zcr = calculateZeroCrossingRate(audioBuffer)
        
        if energy > energyThreshold && zcr > zeroCrossingRate {
            return SpeechSegment(
                startTime: audioBuffer.framePosition,
                duration: audioBuffer.frameLength,
                confidence: calculateConfidence(energy, zcr)
            )
        }
        return nil
    }
}
```

### 3.2 Pronunciation Analysis Engine

#### 3.2.1 Multi-Engine Architecture
```typescript
interface PronunciationAnalyzer {
  engines: {
    primary: IOSSpeechRecognizer;
    secondary: WhisperAPI;
    tonal: CustomToneDetector;
  };
  
  async analyze(
    audio: AudioBuffer,
    expectedText: string,
    options: AnalysisOptions
  ): Promise<PronunciationResult>;
}

interface PronunciationResult {
  overallScore: number; // 0-100
  
  // Phoneme-level analysis
  phonemes: PhonemeScore[];
  
  // Tone analysis
  tones: ToneScore[];
  
  // Taiwan-specific scoring
  taiwanAccuracy: {
    retroflexMerger: boolean; // zh/ch/sh pronounced as z/c/s
    erhuaReduction: boolean;  // 兒化音 reduction
    neutralTone: boolean;      // 輕聲 handling
  };
  
  // Timing analysis
  timing: {
    duration_ms: number;
    expectedDuration_ms: number;
    rhythm_score: number;
    pauseAccuracy: number;
  };
  
  // Suggestions
  improvements: Improvement[];
}
```

#### 3.2.2 Phoneme Scoring Algorithm
```typescript
class PhonemeScorer {
  private readonly phoneticDistance = new PhoneticDistance();
  
  scorePhoneme(
    spoken: Phoneme,
    expected: Phoneme,
    context: PhonemeContext
  ): PhonemeScore {
    // Calculate acoustic similarity
    const acousticScore = this.calculateAcousticSimilarity(
      spoken.features,
      expected.features
    );
    
    // Taiwan-specific adjustments
    const taiwanAdjustment = this.applyTaiwanRules(
      spoken,
      expected
    );
    
    // Context-dependent scoring
    const contextScore = this.evaluateContext(
      spoken,
      expected,
      context
    );
    
    return {
      phoneme: expected.symbol,
      score: (acousticScore * 0.6 + 
              taiwanAdjustment * 0.2 + 
              contextScore * 0.2) * 100,
      feedback: this.generateFeedback(spoken, expected)
    };
  }
  
  private applyTaiwanRules(
    spoken: Phoneme,
    expected: Phoneme
  ): number {
    // Accept Taiwan pronunciation variations
    const acceptableVariations = [
      { expected: 'zh', spoken: 'z', score: 1.0 },
      { expected: 'ch', spoken: 'c', score: 1.0 },
      { expected: 'sh', spoken: 's', score: 1.0 },
      { expected: 'er', spoken: 'e', score: 0.9 },
    ];
    
    for (const variation of acceptableVariations) {
      if (expected.symbol === variation.expected &&
          spoken.symbol === variation.spoken) {
        return variation.score;
      }
    }
    
    return this.phoneticDistance.calculate(spoken, expected);
  }
}
```

### 3.3 Tone Detection & Analysis

#### 3.3.1 Mandarin Tone Analyzer
```typescript
interface ToneAnalyzer {
  detectTone(
    pitchContour: Float32Array,
    sampleRate: number
  ): ToneDetectionResult;
}

class MandarinToneAnalyzer implements ToneAnalyzer {
  private readonly tonePatterns = {
    tone1: { start: 55, end: 55, shape: 'flat' },     // 高平
    tone2: { start: 35, end: 55, shape: 'rising' },   // 上升
    tone3: { start: 21, end: 14, shape: 'dipping' },  // 下降再上升
    tone4: { start: 51, end: 11, shape: 'falling' },  // 下降
    tone5: { start: 0,  end: 0,  shape: 'neutral' }   // 輕聲
  };
  
  detectTone(
    pitchContour: Float32Array,
    sampleRate: number
  ): ToneDetectionResult {
    // Extract F0 fundamental frequency
    const f0 = this.extractF0(pitchContour, sampleRate);
    
    // Normalize pitch contour
    const normalized = this.normalizePitch(f0);
    
    // Match against tone patterns
    const scores = Object.entries(this.tonePatterns).map(
      ([tone, pattern]) => ({
        tone: parseInt(tone.replace('tone', '')),
        score: this.matchPattern(normalized, pattern),
        confidence: this.calculateConfidence(normalized, pattern)
      })
    );
    
    // Return best match
    const best = scores.reduce((a, b) => 
      a.score > b.score ? a : b
    );
    
    return {
      detectedTone: best.tone,
      confidence: best.confidence,
      pitchContour: normalized,
      alternatives: scores.filter(s => s.score > 0.3)
    };
  }
  
  private extractF0(
    audio: Float32Array,
    sampleRate: number
  ): Float32Array {
    // Use autocorrelation or YIN algorithm
    const windowSize = Math.floor(sampleRate * 0.025); // 25ms
    const hopSize = Math.floor(sampleRate * 0.01);     // 10ms
    const f0Values = [];
    
    for (let i = 0; i < audio.length - windowSize; i += hopSize) {
      const window = audio.slice(i, i + windowSize);
      const f0 = this.yinPitchDetection(window, sampleRate);
      f0Values.push(f0);
    }
    
    return new Float32Array(f0Values);
  }
}
```

#### 3.3.2 Tone Visualization
```typescript
interface ToneVisualization {
  // Real-time pitch contour display
  renderPitchContour(
    canvas: HTMLCanvasElement,
    pitchData: Float32Array,
    expectedTone: number
  ): void;
  
  // Tone comparison overlay
  renderComparison(
    spoken: ToneContour,
    expected: ToneContour
  ): ComparisonVisual;
}

class ToneVisualizer implements ToneVisualization {
  renderPitchContour(
    canvas: HTMLCanvasElement,
    pitchData: Float32Array,
    expectedTone: number
  ) {
    const ctx = canvas.getContext('2d')!;
    const width = canvas.width;
    const height = canvas.height;
    
    // Clear canvas
    ctx.clearRect(0, 0, width, height);
    
    // Draw expected tone pattern (gray)
    ctx.strokeStyle = '#888888';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    this.drawTonePattern(ctx, expectedTone, width, height);
    
    // Draw actual pitch contour (colored by accuracy)
    ctx.setLineDash([]);
    ctx.lineWidth = 3;
    
    ctx.beginPath();
    pitchData.forEach((pitch, i) => {
      const x = (i / pitchData.length) * width;
      const y = height - (pitch / 100) * height;
      
      // Color based on deviation from expected
      const accuracy = this.calculateAccuracy(pitch, expectedTone, i);
      ctx.strokeStyle = this.getColorForAccuracy(accuracy);
      
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  
  private getColorForAccuracy(accuracy: number): string {
    if (accuracy > 0.9) return '#4CAF50'; // Green
    if (accuracy > 0.7) return '#FFC107'; // Yellow
    if (accuracy > 0.5) return '#FF9800'; // Orange
    return '#F44336'; // Red
  }
}
```

### 3.4 Real-time Feedback System

#### 3.4.1 Visual Feedback Components
```typescript
interface VisualFeedback {
  // Waveform display
  waveform: {
    enabled: boolean;
    color: string;
    updateRate_fps: 60;
  };
  
  // Spectrogram
  spectrogram: {
    enabled: boolean;
    frequencyRange: [number, number];
    colorMap: 'viridis' | 'plasma' | 'rainbow';
  };
  
  // Score indicators
  scoring: {
    overallScore: CircularProgress;
    toneAccuracy: ToneMeter;
    phonemeHighlight: CharacterHighlight;
  };
  
  // ADHD-friendly animations
  animations: {
    successParticles: boolean;
    growingBar: boolean;
    pulsingGlow: boolean;
    colorTransitions: boolean;
  };
}
```

#### 3.4.2 Feedback Timing
```typescript
class RealtimeFeedbackController {
  private readonly updateInterval = 16; // 60 FPS
  private audioProcessor: AudioWorkletProcessor;
  
  startFeedback(stream: MediaStream) {
    // Create audio context with low latency
    const audioContext = new AudioContext({
      latencyHint: 'interactive',
      sampleRate: 44100
    });
    
    // Connect audio worklet for real-time processing
    audioContext.audioWorklet.addModule('processor.js').then(() => {
      const source = audioContext.createMediaStreamSource(stream);
      const processor = new AudioWorkletNode(
        audioContext,
        'pronunciation-processor'
      );
      
      source.connect(processor);
      processor.connect(audioContext.destination);
      
      // Handle real-time data
      processor.port.onmessage = (event) => {
        this.updateVisualFeedback(event.data);
      };
    });
  }
  
  private updateVisualFeedback(data: ProcessorData) {
    requestAnimationFrame(() => {
      // Update waveform
      this.waveformView.update(data.waveform);
      
      // Update pitch contour
      this.pitchView.update(data.pitch);
      
      // Update score if available
      if (data.score) {
        this.scoreView.update(data.score);
      }
    });
  }
}
```

### 3.5 Improvement Suggestions

#### 3.5.1 Feedback Generation
```typescript
class ImprovementEngine {
  generateSuggestions(
    result: PronunciationResult
  ): Improvement[] {
    const suggestions: Improvement[] = [];
    
    // Analyze common errors
    const errors = this.identifyErrors(result);
    
    for (const error of errors) {
      suggestions.push({
        type: error.type,
        severity: error.severity,
        description: this.getDescription(error),
        exercise: this.recommendExercise(error),
        visualGuide: this.createVisualGuide(error),
        audioExample: this.getAudioExample(error)
      });
    }
    
    // Prioritize by impact
    return suggestions.sort((a, b) => 
      b.severity - a.severity
    ).slice(0, 3); // Top 3 suggestions
  }
  
  private identifyErrors(
    result: PronunciationResult
  ): PronunciationError[] {
    const errors: PronunciationError[] = [];
    
    // Check tone errors
    result.tones.forEach(tone => {
      if (tone.score < 70) {
        errors.push({
          type: 'tone',
          severity: this.calculateSeverity(tone.score),
          details: {
            expected: tone.expected,
            detected: tone.detected,
            position: tone.position
          }
        });
      }
    });
    
    // Check phoneme errors
    result.phonemes.forEach(phoneme => {
      if (phoneme.score < 60) {
        errors.push({
          type: 'phoneme',
          severity: this.calculateSeverity(phoneme.score),
          details: {
            phoneme: phoneme.phoneme,
            score: phoneme.score,
            feedback: phoneme.feedback
          }
        });
      }
    });
    
    return errors;
  }
}
```

## 4. Technical Architecture

### 4.1 System Architecture
```mermaid
graph TB
    A[Audio Input] --> B[Preprocessing]
    B --> C[VAD]
    C --> D{Speech Detected?}
    D -->|Yes| E[Feature Extraction]
    D -->|No| A
    E --> F[Parallel Analysis]
    F --> G[iOS Speech API]
    F --> H[Whisper API]
    F --> I[Tone Detector]
    G --> J[Result Fusion]
    H --> J
    I --> J
    J --> K[Scoring Engine]
    K --> L[Feedback Generation]
    L --> M[Visual Display]
    L --> N[Audio Feedback]
    L --> O[Progress Tracking]
```

### 4.2 Performance Optimization
```swift
class OptimizedPronunciationAnalyzer {
    private let processingQueue = DispatchQueue(
        label: "pronunciation.processing",
        qos: .userInteractive,
        attributes: .concurrent
    )
    
    private let cacheManager = PronunciationCache()
    
    func analyzeWithOptimization(
        audio: AVAudioPCMBuffer,
        text: String
    ) async throws -> PronunciationResult {
        // Check cache for similar pronunciations
        if let cached = await cacheManager.findSimilar(audio, text) {
            return cached
        }
        
        // Parallel processing
        async let speechResult = analyzeSpeech(audio)
        async let toneResult = analyzeTones(audio)
        async let phonemeResult = analyzePhonemes(audio, text)
        
        // Combine results
        let result = try await combineResults(
            speechResult,
            toneResult,
            phonemeResult
        )
        
        // Cache for future reference
        await cacheManager.store(audio, text, result)
        
        return result
    }
}
```

## 5. Performance Requirements

### 5.1 Latency Requirements
- Audio capture start: < 50ms
- Real-time feedback update: < 16ms (60 FPS)
- Final score calculation: < 500ms
- Suggestion generation: < 200ms

### 5.2 Accuracy Requirements
- Tone detection: > 85% accuracy
- Phoneme recognition: > 80% accuracy
- Taiwan variant acceptance: 100%
- False positive rate: < 5%

### 5.3 Resource Requirements
- Memory: < 150MB active
- CPU: < 30% during analysis
- Battery: < 10% per hour
- Storage: < 50MB for models

## 6. Testing Requirements

### 6.1 Accuracy Testing
- Test set of 1000 Taiwan Mandarin recordings
- Native speaker validation
- Tone accuracy across all 5 tones
- Phoneme coverage for all Bopomofo symbols

### 6.2 Performance Testing
- Latency under various noise conditions
- CPU/Memory usage during extended sessions
- Battery drain during 1-hour sessions
- Concurrent analysis of multiple speakers

### 6.3 User Testing
- ADHD user feedback on visual elements
- Beginner vs advanced learner accuracy
- Feedback clarity and actionability
- Improvement tracking effectiveness

## 7. Success Metrics

- **Analysis Accuracy**: > 85% agreement with expert assessment
- **User Improvement**: 20% increase in scores over 30 days
- **Feedback Latency**: P95 < 500ms
- **User Engagement**: > 80% complete pronunciation exercises
- **Error Detection**: > 90% of mispronunciations identified

## 8. Risks & Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| Background noise interference | High | Advanced noise cancellation algorithms |
| Inconsistent tone detection | Medium | Multiple analysis engines with voting |
| Battery drain from processing | Medium | Optimize algorithms, use hardware acceleration |
| User frustration with low scores | High | Adaptive difficulty and encouragement |

## 9. Future Enhancements

- AI-powered pronunciation coaching
- Peer comparison and challenges
- Voice cloning for personalized examples
- Emotion and intonation analysis
- Dialect-specific scoring modes
- AR mouth position guidance

## 11. AWS Device Farm Testing Strategy

### 11.1 Test Objectives
Validate pronunciation analysis accuracy, real-time performance, and multi-engine reliability across iPad models, ensuring precise Taiwan Mandarin tone detection and scoring under various acoustic conditions.

### 11.2 Test Suites

#### 11.2.1 Accuracy Tests
```yaml
Pronunciation_Accuracy_Tests:
  - test_tone_detection:
      description: "Verify accurate tone detection for Taiwan Mandarin"
      test_cases:
        - tone_1: "媽 (mā) - high level"
        - tone_2: "麻 (má) - rising"
        - tone_3: "馬 (mǎ) - dipping"
        - tone_4: "罵 (mà) - falling"
        - neutral: "嗎 (ma) - neutral tone"
      expected_accuracy: "> 85% for all tones"
      
  - test_taiwan_specific_features:
      description: "Test Taiwan-specific pronunciation patterns"
      features:
        - Retroflex reduction detection
        - Erhua minimization
        - Regional variations acceptance
      expected_result: "Correctly identify Taiwan accent features"
      
  - test_noise_robustness:
      description: "Test accuracy in noisy environments"
      noise_levels: [30dB, 40dB, 50dB, 60dB]
      min_accuracy: "70% at 50dB background noise"
```

#### 11.2.2 Performance Tests
```javascript
// pronunciation-performance.test.js
describe('Pronunciation Analysis Performance', () => {
  it('should analyze in < 100ms', async () => {
    const audioBuffer = await recordTestAudio('你好');
    const startTime = performance.now();
    const result = await pronunciationEngine.analyze(audioBuffer);
    const latency = performance.now() - startTime;
    expect(latency).toBeLessThan(100);
  });
  
  it('should maintain 60 FPS during analysis', async () => {
    const frameRates = [];
    while (pronunciationEngine.isAnalyzing()) {
      frameRates.push(measureFrameRate());
      await nextFrame();
    }
    const avgFPS = average(frameRates);
    expect(avgFPS).toBeGreaterThan(60);
  });
  
  it('should handle continuous speech', async () => {
    const stream = await startContinuousRecording();
    const results = [];
    for (let i = 0; i < 60; i++) { // 1 minute
      results.push(await pronunciationEngine.analyzeStream(stream));
    }
    expect(results.every(r => r.latency < 100)).toBe(true);
  });
});
```

#### 11.2.3 Multi-Engine Comparison Tests
```python
# engine_comparison_tests.py
class EngineComparisonTests(unittest.TestCase):
    def test_engine_consensus(self):
        """Test agreement between multiple engines"""
        audio = self.record_test_phrase("測試發音準確度")
        results = {
            'azure': self.azure_engine.analyze(audio),
            'google': self.google_engine.analyze(audio),
            'whisper': self.whisper_engine.analyze(audio),
            'wav2vec': self.wav2vec_engine.analyze(audio)
        }
        # At least 3 engines should agree on score ±10%
        scores = [r['score'] for r in results.values()]
        consensus = self.calculate_consensus(scores, threshold=0.1)
        self.assertGreaterEqual(consensus, 0.75)
    
    def test_fallback_mechanism(self):
        """Test engine fallback on failure"""
        self.simulate_engine_failure('azure')
        result = self.pronunciation_engine.analyze(test_audio)
        self.assertIsNotNone(result)
        self.assertEqual(result['engine_used'], 'google')
```

### 11.3 Device-Specific Tests

#### 11.3.1 Microphone Quality Tests
```yaml
Microphone_Tests:
  - test_mic_calibration:
      description: "Calibrate for different iPad microphones"
      devices:
        - iPad Pro 12.9 M2: "Studio-quality three-mic array"
        - iPad Pro 11 M1: "Dual microphone setup"
      calibration:
        - Record reference tone
        - Measure frequency response
        - Adjust gain compensation
      expected: "Consistent scoring across devices"
      
  - test_beamforming:
      description: "Test mic array beamforming on Pro models"
      scenarios:
        - User directly in front
        - User at 45-degree angle
        - Multiple speakers present
      metric: "Primary speaker isolation > 20dB"
```

#### 11.3.2 Real-time Visual Feedback Tests
```javascript
// visual-feedback.test.js
describe('Visual Feedback Performance', () => {
  it('should update pitch contour at 60 FPS', async () => {
    const display = await getDisplay('iPad Pro 12.9');
    await startPronunciationTest();
    const frameTimings = await measureFrameTimings(1000); // 1 second
    expect(frameTimings.average).toBeLessThan(17); // 60 FPS
  });
  
  it('should show spectrogram without lag', async () => {
    const latency = await measureSpectrogramLatency();
    expect(latency).toBeLessThan(50); // 50ms max
  });
});
```

### 11.4 Test Scenarios

#### 11.4.1 Accent Adaptation Tests
```yaml
Accent_Adaptation:
  - test_beginner_tolerance:
      description: "Lenient scoring for beginners"
      user_level: "beginner"
      test_phrase: "你好嗎"
      acceptable_variations:
        - Non-native tone patterns
        - Slower speech rate
        - Imperfect retroflex
      expected: "Score 70%+ for comprehensible attempts"
      
  - test_advanced_precision:
      description: "Strict scoring for advanced users"
      user_level: "advanced"
      criteria:
        - Exact tone contours
        - Natural speech rhythm
        - Taiwan-specific features
      expected: "Detect subtle pronunciation errors"
```

#### 11.4.2 Long Session Stability
```python
def test_3_hour_stability():
    """Test analysis stability over extended use"""
    start_time = time.time()
    errors = []
    memory_samples = []
    
    while time.time() - start_time < 10800:  # 3 hours
        try:
            result = analyze_random_phrase()
            memory_samples.append(get_memory_usage())
        except Exception as e:
            errors.append(e)
        time.sleep(10)  # Test every 10 seconds
    
    assert len(errors) == 0, "No errors during 3-hour session"
    assert max(memory_samples) < 200_000_000, "Memory < 200MB"
```

### 11.5 Test Data Generation
```typescript
// pronunciation-test-data.ts
export class PronunciationTestData {
  static generateTonePatterns() {
    return [
      { text: "媽媽", tones: [1, 1], description: "Double first tone" },
      { text: "明天", tones: [2, 1], description: "Rising to level" },
      { text: "你好", tones: [3, 3], description: "Double third tone sandhi" },
      { text: "謝謝", tones: [4, 4], description: "Double fourth tone" },
      { text: "什麼", tones: [2, 0], description: "With neutral tone" }
    ];
  }
  
  static generateDifficultPairs() {
    return [
      { pair: ["十/是", "shí/shì"], difference: "tone only" },
      { pair: ["知/吃", "zhī/chī"], difference: "initial consonant" },
      { pair: ["班/幫", "bān/bāng"], difference: "final" }
    ];
  }
}
```

### 11.6 Device Farm Configuration
```json
{
  "name": "Pronunciation_Analysis_Pool",
  "description": "iPads for pronunciation testing",
  "rules": [
    {
      "attribute": "MODEL",
      "operator": "IN",
      "value": [
        "iPad Pro 12.9 (6th generation)",
        "iPad Pro 12.9 (5th generation)",
        "iPad Pro 11 (4th generation)"
      ]
    },
    {
      "attribute": "OS_VERSION",
      "operator": "GREATER_THAN_OR_EQUALS",
      "value": "18.0"
    }
  ]
}
```

### 11.7 Test Automation Script
```yaml
# devicefarm-pronunciation-tests.yml
version: 0.1
phases:
  install:
    commands:
      - pip install torch torchaudio librosa pytest
      - npm install @azure/cognitiveservices-speech-sdk
      
  pre_test:
    commands:
      - echo "Loading pronunciation models"
      - aws s3 sync s3://models/pronunciation ./models
      - echo "Loading test audio samples"
      - aws s3 sync s3://test-audio/mandarin ./audio
      
  test:
    commands:
      - echo "Running accuracy tests"
      - pytest tests/pronunciation/accuracy_tests.py -v
      - echo "Running performance benchmarks"
      - npm test tests/pronunciation/performance.test.js
      - echo "Running engine comparison"
      - python tests/pronunciation/engine_comparison.py
      
  post_test:
    commands:
      - python scripts/analyze_pronunciation_results.py > $DEVICEFARM_LOG_DIR/analysis.json
      - cp recordings/*.wav $DEVICEFARM_LOG_DIR/

artifacts:
  - $DEVICEFARM_LOG_DIR
```

### 11.8 Success Criteria
| Metric | Target | Critical |
|--------|--------|----------|
| Tone Detection Accuracy | > 85% | > 75% |
| Analysis Latency | < 100ms | < 200ms |
| Frame Rate During Analysis | 60 FPS | 30 FPS |
| Multi-Engine Consensus | > 75% | > 60% |
| Memory Usage | < 150MB | < 200MB |
| 3-Hour Stability | 0 crashes | < 2 crashes |
| Noise Robustness (50dB) | > 70% | > 60% |
| CPU Usage | < 30% | < 50% |

### 11.9 Continuous Integration
```yaml
name: Pronunciation Analysis Tests
on:
  push:
    paths:
      - 'src/services/pronunciation/**'
      - 'tests/pronunciation/**'
  schedule:
    - cron: '0 4 * * *'  # Daily at 4 AM

jobs:
  device-farm-pronunciation:
    runs-on: ubuntu-latest
    steps:
      - name: Schedule Pronunciation Test Suite
        run: |
          aws devicefarm schedule-run \
            --project-arn ${{ secrets.PROJECT_ARN }} \
            --device-pool-arn ${{ secrets.PRONUNCIATION_POOL_ARN }} \
            --test-package-arn ${{ secrets.PRONUNCIATION_TEST_ARN }} \
            --name "Pronunciation Analysis - Build ${{ github.run_number }}"
```