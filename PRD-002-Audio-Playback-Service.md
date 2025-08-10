# PRD-002: Taiwan Mandarin Audio Playback Service

## Executive Summary
This PRD defines the audio playback service architecture for generating and playing Taiwan-accented Mandarin speech, utilizing LLM-based TTS as the primary solution with open-source fallbacks, implementing Taiwan-specific pronunciation rules.

## 1. Overview

### 1.1 Purpose
Create a robust audio playback service that generates natural-sounding Taiwan Mandarin speech with proper pronunciation characteristics (retroflex merger: zh→z, sh→s, ch→c), supporting both Traditional Chinese characters and Bopomofo notation.

### 1.2 Scope
- Multi-engine TTS architecture with LLM-based primary solution
- Taiwan pronunciation rules engine
- Bopomofo-to-phoneme mapping
- Audio caching and optimization
- Real-time playback controls

## 2. User Stories

### 2.1 Core User Stories
- **US-001**: As a learner, I want to hear authentic Taiwan Mandarin pronunciation
- **US-002**: As an ADHD learner, I want adjustable speech speed without pitch distortion
- **US-003**: As a learner, I want to hear both character and Bopomofo pronunciations
- **US-004**: As a learner, I want consistent pronunciation even when offline
- **US-005**: As a learner, I want to replay specific words or phrases instantly

### 2.2 Acceptance Criteria
- Taiwan accent accurately reflects local pronunciation patterns
- Speech rate adjustable from 0.5x to 2.0x
- Audio generation latency < 500ms for sentences
- Cached audio available offline
- Seamless fallback between TTS engines

## 3. Functional Requirements

### 3.1 TTS Engine Architecture

#### 3.1.1 Primary: LLM-Based TTS
```typescript
interface LLMTTSConfig {
  primary: {
    provider: 'anthropic' | 'openai' | 'azure';
    model: string;
    voice_config: {
      language: 'zh-TW';
      accent: 'taiwanese';
      gender: 'female' | 'male' | 'neutral';
      age: 'child' | 'young_adult' | 'adult';
      speaking_rate: number; // 0.5 to 2.0
      pitch: number; // -20 to 20
    };
  };
  fallback: {
    provider: 'edge-tts' | 'google-cloud' | 'local-model';
    model: string;
  };
  cache: {
    strategy: 'lru' | 'lfu';
    max_size_mb: 500;
    ttl_days: 30;
  };
}
```

#### 3.1.2 Taiwan Pronunciation Rules Engine
```typescript
class TaiwanPronunciationEngine {
  private rules: PronunciationRule[] = [
    // Retroflex mergers
    { pattern: /zh([a-z]*)/g, replacement: 'z$1' },
    { pattern: /ch([a-z]*)/g, replacement: 'c$1' },
    { pattern: /sh([a-z]*)/g, replacement: 's$1' },
    
    // Erhua (兒化) reduction
    { pattern: /er$/g, replacement: 'e' },
    
    // Neutral tone adjustments
    { pattern: /·zi$/g, replacement: 'ze' },
  ];
  
  transformPinyin(pinyin: string): string {
    let transformed = pinyin;
    for (const rule of this.rules) {
      transformed = transformed.replace(rule.pattern, rule.replacement);
    }
    return transformed;
  }
  
  transformSSML(text: string, useBopomofo: boolean): string {
    // Convert to SSML with Taiwan-specific phoneme hints
    return `
      <speak version="1.0" xml:lang="zh-TW">
        <voice name="zh-TW-HsiaoChenNeural">
          <prosody rate="${this.config.speaking_rate}">
            ${this.processText(text, useBopomofo)}
          </prosody>
        </voice>
      </speak>
    `;
  }
}
```

### 3.2 Bopomofo Integration

#### 3.2.1 Character-to-Bopomofo Mapping
```typescript
interface BopomofoMapper {
  // Map Traditional Chinese to Bopomofo
  toBopomofo(text: string): BopomofoResult;
  
  // Map Bopomofo to IPA for TTS
  toIPA(bopomofo: string): string;
  
  // Generate pronunciation guide
  getPronunciationGuide(char: string): PronunciationGuide;
}

interface BopomofoResult {
  original: string;
  bopomofo: string;
  tones: number[];
  syllables: Syllable[];
}

interface Syllable {
  character: string;
  bopomofo: string;
  initial: string;  // 聲母
  medial?: string;  // 介音
  final: string;    // 韻母
  tone: number;     // 1-5
}
```

#### 3.2.2 Bopomofo Display Format
```typescript
interface BopomofoDisplay {
  // Inline ruby annotation
  inline: "你<ruby>ㄋㄧˇ</ruby>好<ruby>ㄏㄠˇ</ruby>";
  
  // Parallel display
  parallel: {
    characters: "你好";
    bopomofo: "ㄋㄧˇ ㄏㄠˇ";
  };
  
  // Syllable breakdown
  breakdown: [
    { char: "你", bopomofo: "ㄋㄧˇ", parts: ["ㄋ", "ㄧ", "ˇ"] },
    { char: "好", bopomofo: "ㄏㄠˇ", parts: ["ㄏ", "ㄠ", "ˇ"] }
  ];
}
```

### 3.3 Audio Generation Pipeline

#### 3.3.1 Text Processing Flow
```mermaid
graph LR
    A[Input Text] --> B[Character Detection]
    B --> C{Traditional Chinese?}
    C -->|Yes| D[Bopomofo Conversion]
    C -->|No| E[Direct Processing]
    D --> F[Taiwan Rules Engine]
    E --> F
    F --> G[SSML Generation]
    G --> H{Cache Hit?}
    H -->|No| I[TTS Generation]
    H -->|Yes| J[Retrieve Cached]
    I --> K[Audio Output]
    J --> K
```

#### 3.3.2 Audio Generation Service
```swift
// AudioGenerationService.swift
class AudioGenerationService {
    private let ttsEngine: TTSEngine
    private let cache: AudioCache
    private let pronunciationEngine: TaiwanPronunciationEngine
    
    func generateAudio(
        text: String,
        options: AudioOptions
    ) async throws -> AudioResult {
        // Check cache first
        let cacheKey = generateCacheKey(text, options)
        if let cached = await cache.get(cacheKey) {
            return cached
        }
        
        // Process text for Taiwan pronunciation
        let processed = pronunciationEngine.process(text)
        
        // Generate SSML
        let ssml = generateSSML(processed, options)
        
        // Try primary TTS
        do {
            let audio = try await ttsEngine.primary.synthesize(ssml)
            await cache.store(cacheKey, audio)
            return audio
        } catch {
            // Fallback to secondary TTS
            let audio = try await ttsEngine.fallback.synthesize(ssml)
            await cache.store(cacheKey, audio)
            return audio
        }
    }
}
```

### 3.4 Playback Controls

#### 3.4.1 Audio Player Interface
```swift
protocol AudioPlayer {
    func play(audio: AudioData) async
    func pause()
    func resume()
    func stop()
    func setRate(_ rate: Float) // 0.5 to 2.0
    func seekTo(_ position: TimeInterval)
    func setVolume(_ volume: Float) // 0.0 to 1.0
    
    var currentTime: TimeInterval { get }
    var duration: TimeInterval { get }
    var isPlaying: Bool { get }
}
```

#### 3.4.2 ADHD-Optimized Features
```typescript
interface ADHDPlaybackFeatures {
  // Auto-pause between sentences
  sentencePause: {
    enabled: boolean;
    duration_ms: number; // 500-2000ms
  };
  
  // Highlight current word/character
  visualSync: {
    enabled: boolean;
    highlightColor: string;
    underlineStyle: 'solid' | 'wavy' | 'dotted';
  };
  
  // Speed ramping for attention
  speedVariation: {
    enabled: boolean;
    pattern: 'emphasis' | 'gradual' | 'random';
    range: [number, number]; // [min, max] speed
  };
  
  // Background music/white noise
  ambientAudio: {
    enabled: boolean;
    type: 'white_noise' | 'nature' | 'lofi' | 'binaural';
    volume: number; // 0.0 to 0.3 (subtle)
  };
}
```

## 4. Technical Architecture

### 4.1 Service Architecture
```typescript
// Multi-provider TTS abstraction
abstract class TTSProvider {
  abstract synthesize(
    text: string,
    options: TTSOptions
  ): Promise<AudioBuffer>;
  
  abstract supportsLanguage(lang: string): boolean;
  abstract getVoices(lang: string): Voice[];
}

class ClaudeTTSProvider extends TTSProvider {
  async synthesize(text: string, options: TTSOptions) {
    const response = await fetch('/api/anthropic/tts', {
      method: 'POST',
      body: JSON.stringify({
        text,
        voice: 'taiwan-mandarin-neural',
        speed: options.speed,
        format: 'mp3'
      })
    });
    return await response.arrayBuffer();
  }
}

class OpenSourceTTSProvider extends TTSProvider {
  private model: AIShell3Model;
  
  async synthesize(text: string, options: TTSOptions) {
    // Use adapted AISHELL-3 model
    const phonemes = await this.textToPhoneme(text);
    const taiwanPhonemes = this.applyTaiwanRules(phonemes);
    return await this.model.synthesize(taiwanPhonemes, options);
  }
}
```

### 4.2 Caching Strategy
```typescript
interface AudioCacheEntry {
  key: string;
  audio: ArrayBuffer;
  metadata: {
    text: string;
    language: string;
    voice: string;
    speed: number;
    generated_at: number;
    access_count: number;
    last_accessed: number;
    size_bytes: number;
  };
}

class AudioCache {
  private storage: Map<string, AudioCacheEntry>;
  private maxSize: number = 500 * 1024 * 1024; // 500MB
  
  async get(key: string): Promise<ArrayBuffer | null> {
    const entry = this.storage.get(key);
    if (entry) {
      entry.metadata.access_count++;
      entry.metadata.last_accessed = Date.now();
      return entry.audio;
    }
    return null;
  }
  
  async store(key: string, audio: ArrayBuffer): Promise<void> {
    // Implement LRU eviction if needed
    if (this.getCurrentSize() + audio.byteLength > this.maxSize) {
      await this.evictLRU();
    }
    
    this.storage.set(key, {
      key,
      audio,
      metadata: {
        generated_at: Date.now(),
        access_count: 1,
        last_accessed: Date.now(),
        size_bytes: audio.byteLength
      }
    });
  }
}
```

## 5. Performance Requirements

### 5.1 Latency Requirements
- First audio byte: < 200ms
- Complete sentence (10 characters): < 500ms
- Cache retrieval: < 10ms
- Pronunciation rule processing: < 5ms

### 5.2 Quality Requirements
- Audio sample rate: 22050 Hz minimum
- Bit rate: 128 kbps minimum
- Format support: MP3, AAC, WAV
- Noise floor: < -60 dB

### 5.3 Resource Constraints
- Memory usage: < 100MB active
- Cache storage: 500MB maximum
- CPU usage: < 15% during playback
- Battery impact: < 5% per hour of use

## 6. Integration Requirements

### 6.1 API Endpoints
```yaml
/api/tts/synthesize:
  POST:
    request:
      text: string
      voice?: string
      speed?: number
      format?: 'mp3' | 'wav' | 'aac'
      use_cache?: boolean
    response:
      audio_url: string
      duration_ms: number
      cached: boolean

/api/tts/voices:
  GET:
    response:
      voices: Voice[]
      
/api/pronunciation/guide:
  POST:
    request:
      text: string
      include_bopomofo: boolean
    response:
      guide: PronunciationGuide[]
```

### 6.2 Event Streaming
```typescript
// Real-time audio streaming for long texts
interface AudioStreamEvents {
  'audio:chunk': (chunk: ArrayBuffer) => void;
  'audio:progress': (progress: number) => void;
  'audio:complete': () => void;
  'audio:error': (error: Error) => void;
}
```

## 7. Testing Requirements

### 7.1 Pronunciation Accuracy Tests
- Retroflex merger verification (zh/ch/sh → z/c/s)
- Tone accuracy for all 5 tones
- Bopomofo-to-audio mapping correctness
- Taiwan-specific vocabulary pronunciation

### 7.2 Performance Tests
- 1000 unique sentences generation time
- Cache hit ratio > 80% for common phrases
- Memory leak detection during extended playback
- Battery usage monitoring

### 7.3 User Experience Tests
- A/B testing for voice preferences
- Speed adjustment smoothness
- Audio clarity at different speeds
- Synchronization with visual elements

## 8. Success Metrics

- **Pronunciation Accuracy**: > 95% correct Taiwan accent
- **Generation Speed**: P95 < 500ms
- **Cache Hit Rate**: > 75% for repeated content
- **User Satisfaction**: > 4.5/5 for audio quality
- **Offline Availability**: 100% for cached content

## 9. Risks & Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| LLM TTS API unavailable | High | Robust fallback to open-source models |
| Poor Taiwan accent in LLM | Medium | Custom fine-tuning or post-processing |
| Large cache size | Medium | Smart eviction and compression |
| Battery drain | Low | Optimize audio processing pipeline |

## 10. Future Enhancements

- Custom voice cloning for personalization
- Emotional tone variation
- Singing mode for memorization
- Regional Taiwan accent variations
- Real-time voice morphing

## 11. AWS Device Farm Testing Strategy

### 11.1 Test Objectives
Validate Taiwan Mandarin audio playback quality, performance, and reliability across multiple iPad models, ensuring authentic pronunciation and optimal user experience under various conditions.

### 11.2 Test Suites

#### 11.2.1 Audio Quality Tests
```yaml
Audio_Quality_Tests:
  - test_taiwan_accent_accuracy:
      description: "Verify correct Taiwan Mandarin pronunciation rules"
      test_cases:
        - "知道 (zhīdào → zīdào)"
        - "什麼 (shénme → sénme)"
        - "吃飯 (chīfàn → cīfàn)"
        - "兒子 (érzi → érzǐ with reduced erhua)"
      validation:
        - Compare waveform with reference recordings
        - Verify retroflex reduction
        - Check tone accuracy
      expected_result: "> 95% pronunciation accuracy"
      
  - test_bopomofo_mapping:
      description: "Validate Bopomofo to audio conversion"
      test_input: "ㄊㄞˊ ㄨㄢ"
      expected_output: "Correct Taiwan pronunciation"
      
  - test_speed_variations:
      description: "Test audio quality at different speeds"
      speeds: [0.5, 0.75, 1.0, 1.25, 1.5]
      metric: "Audio clarity score > 4/5"
```

#### 11.2.2 Performance Tests
```javascript
// audio-performance.test.js
describe('Audio Service Performance', () => {
  it('should generate audio in < 500ms', async () => {
    const text = '你好，歡迎來到台灣';
    const startTime = performance.now();
    const audio = await audioService.synthesize(text);
    const latency = performance.now() - startTime;
    expect(latency).toBeLessThan(500);
  });
  
  it('should achieve 75% cache hit rate', async () => {
    const testPhrases = generateCommonPhrases(100);
    // First pass - populate cache
    for (const phrase of testPhrases) {
      await audioService.synthesize(phrase);
    }
    // Second pass - measure cache hits
    const cacheHits = await measureCacheHits(testPhrases);
    expect(cacheHits).toBeGreaterThan(75);
  });
  
  it('should handle concurrent requests', async () => {
    const requests = Array(50).fill(null).map((_, i) => 
      audioService.synthesize(`測試句子 ${i}`)
    );
    const results = await Promise.all(requests);
    expect(results.every(r => r.success)).toBe(true);
  });
});
```

#### 11.2.3 Reliability Tests
```yaml
Audio_Reliability_Tests:
  - test_offline_playback:
      description: "Verify cached audio plays offline"
      steps:
        - Cache 50 common phrases
        - Enable airplane mode
        - Attempt playback of cached content
        - Attempt playback of new content
      expected_result: "100% success for cached, graceful fallback for new"
      
  - test_provider_fallback:
      description: "Test fallback mechanism when primary TTS fails"
      steps:
        - Simulate Claude TTS API failure
        - Request audio synthesis
        - Verify fallback to open-source model
      expected_result: "Seamless fallback with < 1s delay"
      
  - test_memory_management:
      description: "Validate audio buffer memory management"
      steps:
        - Synthesize 100 unique sentences
        - Monitor memory usage
        - Verify proper cleanup
      expected_result: "Memory usage < 100MB peak"
```

### 11.3 Device-Specific Audio Tests

#### 11.3.1 Speaker Configuration Tests
```python
# speaker_tests.py
class SpeakerTests(unittest.TestCase):
    def test_stereo_separation(self):
        """Test stereo audio on iPad Pro speakers"""
        audio = self.synthesize_stereo_test()
        left_channel, right_channel = self.split_channels(audio)
        self.assertNotEqual(left_channel, right_channel)
    
    def test_volume_normalization(self):
        """Ensure consistent volume across devices"""
        devices = ['iPad Pro 12.9', 'iPad Pro 11']
        volumes = []
        for device in devices:
            audio = self.synthesize_on_device(device, "測試音量")
            volumes.append(self.measure_peak_volume(audio))
        # Volumes should be within 5% of each other
        self.assertLess(max(volumes) - min(volumes), 0.05)
    
    def test_spatial_audio(self):
        """Test spatial audio on supported devices"""
        if self.device.supports_spatial_audio():
            audio = self.synthesize_with_spatial("環繞音效測試")
            self.assertTrue(self.verify_spatial_encoding(audio))
```

#### 11.3.2 Latency Tests Across Devices
```javascript
// device-latency.test.js
describe('Device-Specific Audio Latency', () => {
  const devices = [
    { model: 'iPad Pro 12.9 M2', target: 300 },
    { model: 'iPad Pro 12.9 M1', target: 350 },
    { model: 'iPad Pro 11 M2', target: 300 },
    { model: 'iPad Pro 11 M1', target: 350 }
  ];
  
  devices.forEach(device => {
    it(`should meet latency target on ${device.model}`, async () => {
      const latency = await measureAudioLatency(device.model);
      expect(latency).toBeLessThan(device.target);
    });
  });
});
```

### 11.4 Test Scenarios

#### 11.4.1 Long Session Tests
```yaml
Long_Session_Tests:
  - test_3_hour_continuous_playback:
      description: "Test audio stability during extended use"
      duration: 180 # minutes
      metrics:
        - No audio glitches
        - Memory usage stable
        - Battery usage < 15%
        - Temperature within normal range
      
  - test_rapid_switching:
      description: "Test rapid audio context switching"
      scenario:
        - Play 100 different phrases in quick succession
        - Switch between speeds frequently
        - Toggle ambient audio on/off
      expected_result: "No crashes or audio artifacts"
```

#### 11.4.2 Network Condition Tests
```python
# network_audio_tests.py
def test_audio_streaming_3g():
    """Test audio generation over slow network"""
    set_network_profile('3G')
    start = time.time()
    audio = synthesize_cloud_tts("測試慢速網路")
    duration = time.time() - start
    assert duration < 2.0, "Should complete within 2s on 3G"
    assert audio.quality_score() > 0.8

def test_network_switch_during_synthesis():
    """Test network switching mid-synthesis"""
    future = synthesize_async("長句子測試...")
    time.sleep(0.1)
    switch_network('WiFi', 'Cellular')
    audio = await future
    assert audio.is_complete()
```

### 11.5 Test Data Sets

#### 11.5.1 Pronunciation Test Corpus
```typescript
// test-corpus.ts
export const TaiwanAccentTestData = {
  retroflexReduction: [
    { input: "知識", expected: "zīshì" },
    { input: "老師", expected: "lǎosī" },
    { input: "吃飯", expected: "cīfàn" }
  ],
  erhuaVariation: [
    { input: "一點兒", expected: "yìdiǎnr (reduced)" },
    { input: "花兒", expected: "huār (minimal)" }
  ],
  toneChanges: [
    { input: "不要", expected: "búyào" },
    { input: "一個", expected: "yígè" }
  ],
  commonPhrases: [
    "你好嗎", "謝謝", "不客氣", "對不起", "沒關係"
  ]
};
```

### 11.6 Device Farm Configuration
```json
{
  "name": "Audio_Service_Test_Pool",
  "description": "iPad devices for audio playback testing",
  "rules": [
    {
      "attribute": "MODEL",
      "operator": "IN",
      "value": [
        "iPad Pro 12.9 (6th generation)",
        "iPad Pro 12.9 (5th generation)",
        "iPad Pro 11 (4th generation)",
        "iPad Pro 11 (3rd generation)"
      ]
    }
  ],
  "maxDevices": 4
}
```

### 11.7 Test Automation Script
```yaml
# devicefarm-audio-tests.yml
version: 0.1
phases:
  install:
    commands:
      - npm install -g jest @aws-sdk/client-polly
      - pip install librosa soundfile pytest
      
  pre_test:
    commands:
      - echo "Loading reference audio samples"
      - aws s3 sync s3://taiwan-mandarin-audio-refs ./refs
      
  test:
    commands:
      - echo "Running audio quality tests"
      - pytest tests/audio/quality_tests.py -v
      - echo "Running performance benchmarks"
      - jest tests/audio/performance.test.js
      - echo "Running pronunciation accuracy tests"
      - python tests/audio/pronunciation_validator.py
      
  post_test:
    commands:
      - echo "Generating audio quality report"
      - python scripts/audio_analysis.py > $DEVICEFARM_LOG_DIR/audio_report.json
      - echo "Collecting waveform samples"
      - cp output/*.wav $DEVICEFARM_LOG_DIR/

artifacts:
  - $DEVICEFARM_LOG_DIR
```

### 11.8 Success Criteria
| Metric | Target | Critical |
|--------|--------|----------|
| Taiwan Accent Accuracy | > 95% | > 90% |
| Audio Generation Latency (P50) | < 300ms | < 500ms |
| Audio Generation Latency (P95) | < 500ms | < 1000ms |
| Cache Hit Rate | > 75% | > 60% |
| Offline Playback Success | 100% | 100% |
| Provider Fallback Success | 100% | 95% |
| Memory Usage (peak) | < 100MB | < 150MB |
| Audio Clarity Score | > 4.5/5 | > 4.0/5 |
| Concurrent Request Handling | 50 | 25 |

### 11.9 Monitoring & Analytics
```javascript
// audio-test-analytics.js
class AudioTestAnalytics {
  analyzeResults(testResults) {
    return {
      pronunciationAccuracy: {
        overall: this.calculateAccuracy(testResults.pronunciation),
        retroflex: this.calculateRetroflexAccuracy(testResults),
        tones: this.calculateToneAccuracy(testResults),
        erhua: this.calculateErhuaAccuracy(testResults)
      },
      performance: {
        avgLatency: this.calculateAvgLatency(testResults.latency),
        p95Latency: this.calculateP95(testResults.latency),
        cacheHitRate: this.calculateCacheHitRate(testResults),
        concurrentCapacity: testResults.maxConcurrent
      },
      deviceSpecific: this.groupByDevice(testResults),
      recommendations: this.generateOptimizations(testResults)
    };
  }
}
```

### 11.10 Continuous Integration
```yaml
# GitHub Actions - Audio Service Tests
name: Audio Service Device Farm Tests
on:
  push:
    paths:
      - 'src/services/audio/**'
      - 'tests/audio/**'
  pull_request:
    paths:
      - 'src/services/audio/**'

jobs:
  audio-device-tests:
    runs-on: ubuntu-latest
    steps:
      - name: Upload app to Device Farm
        id: upload-app
        run: |
          aws devicefarm create-upload \
            --project-arn ${{ secrets.PROJECT_ARN }} \
            --name "Audio-Test-${{ github.sha }}.ipa" \
            --type IOS_APP
      
      - name: Schedule Audio Test Suite
        run: |
          aws devicefarm schedule-run \
            --project-arn ${{ secrets.PROJECT_ARN }} \
            --device-pool-arn ${{ secrets.AUDIO_POOL_ARN }} \
            --test-type APPIUM_PYTHON \
            --test-package-arn ${{ secrets.AUDIO_TEST_ARN }} \
            --name "Audio Service Test - PR #${{ github.event.pull_request.number }}"
```
- Crowd-sourced pronunciation validation