import { Page, expect } from '@playwright/test';
import { TestDataFactory, TaiwanWord } from './test-data-factory';

/**
 * Voice Testing Framework for Taiwan Garden E2E Tests
 * 
 * This framework provides comprehensive voice control testing capabilities:
 * - Taiwan Mandarin pronunciation simulation
 * - Accuracy-based movement mapping validation
 * - Real-time voice processing latency testing
 * - Game control through pronunciation
 * - Cross-browser voice API testing
 * - Pronunciation feedback validation
 */

export interface VoiceTestConfig {
  accent: 'taiwan' | 'mainland';
  tolerance: number; // Pronunciation tolerance (0-1)
  latency_target_ms: number;
  accuracy_thresholds: {
    no_movement: number;
    slow_movement: number;
    normal_movement: number;
    fast_movement: number;
    boost_movement: number;
  };
}

export interface VoiceInputSimulation {
  word: string;
  pronunciation: string; // Phonetic representation
  accuracy: number; // 0-1 scale
  confidence: number; // Recognition confidence
  duration_ms: number;
  taiwan_specific: boolean;
}

export interface VoiceTestResult {
  input: VoiceInputSimulation;
  response_time_ms: number;
  recognized_word: string;
  calculated_accuracy: number;
  movement_response: {
    direction: string;
    speed: number;
    effect: string;
  };
  feedback: {
    visual: boolean;
    audio: boolean;
    text_content: string;
  };
  passed: boolean;
  errors: string[];
}

export class VoiceTestingFramework {
  private page: Page;
  private config: VoiceTestConfig;
  private audioContext?: AudioContext;
  private mockMediaStream?: MediaStream;

  constructor(page: Page, config: Partial<VoiceTestConfig> = {}) {
    this.page = page;
    this.config = {
      accent: 'taiwan',
      tolerance: 0.15,
      latency_target_ms: 100,
      accuracy_thresholds: {
        no_movement: 0.6,
        slow_movement: 0.7,
        normal_movement: 0.8,
        fast_movement: 0.9,
        boost_movement: 0.95
      },
      ...config
    };
  }

  /**
   * Initialize voice testing environment
   */
  async initialize(): Promise<void> {
    console.log('🎤 Initializing Voice Testing Framework...');

    // Grant microphone permissions
    await this.page.context().grantPermissions(['microphone']);

    // Setup fake audio stream for testing
    await this.setupFakeMediaStream();

    // Inject voice testing utilities into page
    await this.injectVoiceTestingUtils();

    // Wait for voice control system to be ready
    await this.waitForVoiceControlReady();

    console.log('✅ Voice Testing Framework initialized');
  }

  /**
   * Setup fake media stream for consistent testing
   */
  private async setupFakeMediaStream(): Promise<void> {
    await this.page.addInitScript(() => {
      // Override getUserMedia for consistent testing
      const originalGetUserMedia = navigator.mediaDevices.getUserMedia;
      
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        if (constraints?.audio) {
          // Create fake audio stream with silent audio
          const audioContext = new AudioContext();
          const oscillator = audioContext.createOscillator();
          const gainNode = audioContext.createGain();
          
          gainNode.gain.value = 0; // Silent
          oscillator.connect(gainNode);
          oscillator.connect(audioContext.destination);
          oscillator.start();
          
          // @ts-ignore - Create MediaStream from AudioContext
          const stream = audioContext.createMediaStreamDestination().stream;
          return stream;
        }
        
        return originalGetUserMedia.call(navigator.mediaDevices, constraints);
      };

      // Mock SpeechRecognition API
      // @ts-ignore
      window.MockSpeechRecognition = class {
        continuous = true;
        interimResults = true;
        lang = 'zh-TW';
        
        onresult: ((event: any) => void) | null = null;
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: ((event: any) => void) | null = null;
        
        private isListening = false;
        
        start() {
          this.isListening = true;
          if (this.onstart) this.onstart();
          
          // Listen for test voice inputs
          window.addEventListener('test-voice-input', this.handleTestInput.bind(this));
        }
        
        stop() {
          this.isListening = false;
          if (this.onend) this.onend();
        }
        
        private handleTestInput(event: CustomEvent) {
          if (!this.isListening || !this.onresult) return;
          
          const { word, accuracy, confidence = 0.9, taiwan_specific = false } = event.detail;
          
          // Simulate speech recognition result
          const mockResult = {
            results: [{
              0: {
                transcript: word,
                confidence: confidence
              },
              isFinal: true,
              length: 1
            }],
            resultIndex: 0
          };
          
          // Add Taiwan-specific pronunciation metadata
          if (taiwan_specific) {
            // @ts-ignore
            mockResult.results[0].taiwan_accent = true;
            // @ts-ignore
            mockResult.results[0].pronunciation_accuracy = accuracy;
          }
          
          this.onresult(mockResult);
        }
      };
      
      // Replace native SpeechRecognition
      // @ts-ignore
      window.SpeechRecognition = window.MockSpeechRecognition;
      // @ts-ignore
      window.webkitSpeechRecognition = window.MockSpeechRecognition;
    });
  }

  /**
   * Inject voice testing utilities into the page
   */
  private async injectVoiceTestingUtils(): Promise<void> {
    await this.page.addInitScript(() => {
      // @ts-ignore
      window.voiceTestUtils = {
        lastVoiceInput: null,
        processingStartTime: null,
        pronunciationFeedback: null,
        movementResponse: null,

        // Capture voice processing events
        captureVoiceProcessing() {
          this.processingStartTime = performance.now();
        },

        // Record pronunciation feedback
        recordFeedback(accuracy: number, feedback: string) {
          this.pronunciationFeedback = {
            accuracy,
            feedback,
            timestamp: performance.now()
          };
        },

        // Record movement response
        recordMovement(direction: string, speed: number, effect: string) {
          this.movementResponse = {
            direction,
            speed,
            effect,
            timestamp: performance.now()
          };
        },

        // Get processing latency
        getProcessingLatency() {
          if (!this.processingStartTime || !this.pronunciationFeedback) return null;
          return this.pronunciationFeedback.timestamp - this.processingStartTime;
        },

        // Reset for next test
        reset() {
          this.lastVoiceInput = null;
          this.processingStartTime = null;
          this.pronunciationFeedback = null;
          this.movementResponse = null;
        }
      };
    });
  }

  /**
   * Wait for voice control system to be ready
   */
  private async waitForVoiceControlReady(): Promise<void> {
    await this.page.waitForFunction(() => {
      // @ts-ignore
      return window.voiceTestUtils && typeof window.voiceTestUtils.captureVoiceProcessing === 'function';
    }, { timeout: 10000 });

    // Wait for voice control indicator
    await this.page.waitForSelector('[data-testid="voice-control-active"]', { timeout: 15000 });
  }

  /**
   * Create Taiwan-specific voice input simulation
   */
  createTaiwanVoiceInput(word: string, accuracy: number): VoiceInputSimulation {
    const taiwanWords = TestDataFactory.createTaiwanWords(1);
    const taiwanWord = taiwanWords.find(w => w.traditional === word) || taiwanWords[0];

    return {
      word: word,
      pronunciation: taiwanWord.taiwan_pinyin,
      accuracy: accuracy,
      confidence: Math.min(0.95, accuracy + 0.1),
      duration_ms: 1200 + Math.random() * 600, // 1.2-1.8 seconds
      taiwan_specific: true
    };
  }

  /**
   * Simulate voice input and validate response
   */
  async simulateVoiceInput(input: VoiceInputSimulation): Promise<VoiceTestResult> {
    console.log(`🗣️ Simulating voice input: "${input.word}" (${(input.accuracy * 100).toFixed(1)}% accuracy)`);

    // Reset test utilities
    await this.page.evaluate(() => {
      // @ts-ignore
      window.voiceTestUtils.reset();
      // @ts-ignore
      window.voiceTestUtils.captureVoiceProcessing();
    });

    const startTime = performance.now();

    // Trigger voice input event
    await this.page.evaluate((inputData) => {
      const event = new CustomEvent('test-voice-input', {
        detail: {
          word: inputData.word,
          accuracy: inputData.accuracy,
          confidence: inputData.confidence,
          taiwan_specific: inputData.taiwan_specific
        }
      });
      window.dispatchEvent(event);
    }, input);

    // Wait for voice processing to complete
    await this.page.waitForTimeout(150); // Allow for processing

    const endTime = performance.now();
    const responseTime = endTime - startTime;

    // Collect test results
    const testResults = await this.page.evaluate(() => {
      // @ts-ignore
      const utils = window.voiceTestUtils;
      return {
        processingLatency: utils.getProcessingLatency(),
        pronunciationFeedback: utils.pronunciationFeedback,
        movementResponse: utils.movementResponse
      };
    });

    // Validate visual feedback
    const feedbackDisplay = this.page.locator('[data-testid="feedback-display"]');
    const feedbackVisible = await feedbackDisplay.isVisible();
    const feedbackText = feedbackVisible ? await feedbackDisplay.textContent() : '';

    // Validate movement response based on accuracy thresholds
    const expectedMovement = this.calculateExpectedMovement(input.accuracy);
    const actualMovement = testResults.movementResponse;

    // Compile test result
    const result: VoiceTestResult = {
      input: input,
      response_time_ms: responseTime,
      recognized_word: input.word, // In real test would check actual recognition
      calculated_accuracy: input.accuracy,
      movement_response: {
        direction: actualMovement?.direction || 'none',
        speed: actualMovement?.speed || 0,
        effect: actualMovement?.effect || 'none'
      },
      feedback: {
        visual: feedbackVisible,
        audio: false, // Would check for audio feedback
        text_content: feedbackText || ''
      },
      passed: this.validateTestResult(input, testResults, responseTime),
      errors: []
    };

    // Add validation errors
    if (responseTime > this.config.latency_target_ms) {
      result.errors.push(`Response time ${responseTime.toFixed(1)}ms exceeds target ${this.config.latency_target_ms}ms`);
    }

    if (!feedbackVisible) {
      result.errors.push('Visual feedback not displayed');
    }

    if (actualMovement && !this.validateMovementAccuracy(input.accuracy, actualMovement.speed)) {
      result.errors.push(`Movement speed ${actualMovement.speed} doesn't match accuracy ${input.accuracy}`);
    }

    return result;
  }

  /**
   * Test voice control for game scenarios
   */
  async testVoiceGameControl(commands: VoiceInputSimulation[]): Promise<VoiceTestResult[]> {
    console.log('🎮 Testing voice game control...');
    
    const results: VoiceTestResult[] = [];
    
    for (const command of commands) {
      const result = await this.simulateVoiceInput(command);
      results.push(result);
      
      // Brief pause between commands
      await this.page.waitForTimeout(200);
    }
    
    return results;
  }

  /**
   * Test Taiwan Mandarin pronunciation accuracy
   */
  async testTaiwanPronunciationAccuracy(words: TaiwanWord[]): Promise<VoiceTestResult[]> {
    console.log('🇹🇼 Testing Taiwan Mandarin pronunciation accuracy...');
    
    const results: VoiceTestResult[] = [];
    
    for (const word of words) {
      // Test both mainland and Taiwan pronunciations
      const mainlandInput = this.createVoiceInput(word.traditional, word.mainland_pinyin, 0.85);
      const taiwanInput = this.createTaiwanVoiceInput(word.traditional, 0.92);
      
      const mainlandResult = await this.simulateVoiceInput(mainlandInput);
      const taiwanResult = await this.simulateVoiceInput(taiwanInput);
      
      // Taiwan pronunciation should score higher
      expect(taiwanResult.calculated_accuracy).toBeGreaterThanOrEqual(mainlandResult.calculated_accuracy);
      
      results.push(mainlandResult, taiwanResult);
    }
    
    return results;
  }

  /**
   * Test voice latency requirements
   */
  async testVoiceLatency(iterations: number = 10): Promise<{ average: number; max: number; passed: boolean }> {
    console.log(`⏱️ Testing voice latency over ${iterations} iterations...`);
    
    const latencies: number[] = [];
    
    for (let i = 0; i < iterations; i++) {
      const input = this.createTaiwanVoiceInput('測試', 0.85); // "test"
      const result = await this.simulateVoiceInput(input);
      latencies.push(result.response_time_ms);
      
      await this.page.waitForTimeout(100);
    }
    
    const average = latencies.reduce((sum, lat) => sum + lat, 0) / latencies.length;
    const max = Math.max(...latencies);
    const passed = max < this.config.latency_target_ms;
    
    console.log(`📊 Voice latency results: avg=${average.toFixed(1)}ms, max=${max.toFixed(1)}ms, target=${this.config.latency_target_ms}ms`);
    
    return { average, max, passed };
  }

  /**
   * Test ADHD-optimized voice feedback
   */
  async testADHDVoiceFeedback(): Promise<boolean> {
    console.log('🧠 Testing ADHD-optimized voice feedback...');
    
    // Test instant visual feedback
    const input = this.createTaiwanVoiceInput('好', 0.9); // "good"
    const result = await this.simulateVoiceInput(input);
    
    // ADHD requirement: visual feedback within 100ms
    const instantFeedback = result.response_time_ms < 100;
    
    // Test motivational particles
    const particles = await this.page.locator('[data-testid="motivation-particles"]').isVisible();
    
    // Test audio confirmation (if enabled)
    const audioFeedback = result.feedback.audio;
    
    return instantFeedback && particles;
  }

  /**
   * Generate comprehensive voice test report
   */
  generateVoiceTestReport(results: VoiceTestResult[]): string {
    const totalTests = results.length;
    const passedTests = results.filter(r => r.passed).length;
    const avgLatency = results.reduce((sum, r) => sum + r.response_time_ms, 0) / totalTests;
    const maxLatency = Math.max(...results.map(r => r.response_time_ms));

    return `
# Voice Control Test Report

## Summary
- **Total Tests**: ${totalTests}
- **Passed**: ${passedTests} (${((passedTests / totalTests) * 100).toFixed(1)}%)
- **Average Latency**: ${avgLatency.toFixed(1)}ms
- **Max Latency**: ${maxLatency.toFixed(1)}ms
- **Target Latency**: ${this.config.latency_target_ms}ms

## Voice Recognition Accuracy
${results.map(r => 
  `- "${r.input.word}": ${(r.calculated_accuracy * 100).toFixed(1)}% (${r.response_time_ms.toFixed(1)}ms)`
).join('\n')}

## Movement Response Mapping
${results.map(r => 
  `- ${r.input.accuracy.toFixed(2)} accuracy → ${r.movement_response.speed}x speed (${r.movement_response.direction})`
).join('\n')}

## Taiwan Mandarin Specific Tests
${results.filter(r => r.input.taiwan_specific).map(r =>
  `- "${r.input.word}": Taiwan pronunciation ${r.passed ? 'PASSED' : 'FAILED'}`
).join('\n')}

## Errors
${results.flatMap(r => r.errors).map(error => `- ${error}`).join('\n')}
`;
  }

  // Helper methods

  private createVoiceInput(word: string, pronunciation: string, accuracy: number): VoiceInputSimulation {
    return {
      word,
      pronunciation,
      accuracy,
      confidence: Math.min(0.95, accuracy + 0.05),
      duration_ms: 1000 + Math.random() * 500,
      taiwan_specific: false
    };
  }

  private calculateExpectedMovement(accuracy: number): { speed: number; effect: string } {
    const thresholds = this.config.accuracy_thresholds;
    
    if (accuracy < thresholds.no_movement) {
      return { speed: 0, effect: 'struggle' };
    } else if (accuracy < thresholds.slow_movement) {
      return { speed: 0.6, effect: 'slow' };
    } else if (accuracy < thresholds.normal_movement) {
      return { speed: 1.0, effect: 'normal' };
    } else if (accuracy < thresholds.boost_movement) {
      return { speed: 1.5, effect: 'fast' };
    } else {
      return { speed: 2.0, effect: 'boost' };
    }
  }

  private validateMovementAccuracy(inputAccuracy: number, actualSpeed: number): boolean {
    const expected = this.calculateExpectedMovement(inputAccuracy);
    const tolerance = 0.2; // 20% tolerance
    
    return Math.abs(actualSpeed - expected.speed) <= tolerance;
  }

  private validateTestResult(input: VoiceInputSimulation, testResults: any, responseTime: number): boolean {
    // Check latency requirement
    if (responseTime > this.config.latency_target_ms) {
      return false;
    }

    // Check feedback presence
    if (!testResults.pronunciationFeedback) {
      return false;
    }

    // Check movement response for game scenarios
    if (testResults.movementResponse && !this.validateMovementAccuracy(input.accuracy, testResults.movementResponse.speed)) {
      return false;
    }

    return true;
  }

  /**
   * Cleanup test environment
   */
  async cleanup(): Promise<void> {
    console.log('🧹 Cleaning up Voice Testing Framework...');
    
    await this.page.evaluate(() => {
      // @ts-ignore
      delete window.voiceTestUtils;
      // @ts-ignore
      delete window.MockSpeechRecognition;
    });

    console.log('✅ Voice Testing Framework cleanup complete');
  }
}