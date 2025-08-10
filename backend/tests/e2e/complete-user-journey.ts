import { test, expect, Page } from '@playwright/test';
import { BasePage } from '../../tests/utils/page-objects/base-page';
import { TestDataFactory, TestStudent, TestObserver } from '../../tests/utils/helpers/test-data-factory';

/**
 * Complete User Journey E2E Tests for Taiwan Garden
 * 
 * These tests validate the full user experience across all 7 services:
 * PRD-001: DynamoDB Integration (background)
 * PRD-002: Taiwan Mandarin Audio Service
 * PRD-003: Pronunciation Analysis Engine
 * PRD-004: Intelligent Scheduling System
 * PRD-005: Content Input System 
 * PRD-006: Voice-Guided Game Engine
 * PRD-007: 3D Progress Visualization
 * 
 * Tests use BDD Given-When-Then syntax and capture documentation screenshots
 */

class LearningPortalPage extends BasePage {
  constructor(page: Page) {
    super(page, '/app/learn');
  }

  // Learning session elements
  get sessionStartButton() { return this.page.locator('[data-testid="start-session"]'); }
  get sessionTimer() { return this.page.locator('[data-testid="session-timer"]'); }
  get practiceWord() { return this.page.locator('[data-testid="practice-word"]'); }
  get pronunciationInput() { return this.page.locator('[data-testid="voice-input"]'); }
  get feedbackDisplay() { return this.page.locator('[data-testid="feedback-display"]'); }
  get accuracyScore() { return this.page.locator('[data-testid="accuracy-score"]'); }
  get progressVisualization() { return this.page.locator('[data-testid="progress-visualization"]'); }
  get gardenCanvas() { return this.page.locator('canvas[data-testid="3d-visualization"]'); }

  // ADHD optimization elements
  get sessionDurationIndicator() { return this.page.locator('[data-testid="session-duration"]'); }
  get breakReminder() { return this.page.locator('[data-testid="break-reminder"]'); }
  get motivationParticles() { return this.page.locator('[data-testid="motivation-particles"]'); }

  // Taiwan Mandarin specific elements
  get pronunciationGuide() { return this.page.locator('[data-testid="taiwan-pronunciation"]'); }
  get bopomofOption() { return this.page.locator('[data-testid="bopomofo-option"]'); }
  get accentSelector() { return this.page.locator('[data-testid="accent-selector"]'); }

  async startLearningSession(): Promise<void> {
    await this.sessionStartButton.click();
    await this.waitForLoad();
  }

  async practiceWordPronunciation(word: string, accuracy: number): Promise<void> {
    await this.waitForInteractive(this.practiceWord);
    await this.simulateVoiceInput(word, accuracy);
    await this.page.waitForSelector('[data-testid="feedback-display"]', { timeout: 200 });
  }

  async validatePronunciationFeedback(expectedAccuracy: number): Promise<void> {
    await expect(this.accuracyScore).toBeVisible();
    const scoreText = await this.accuracyScore.textContent();
    const score = parseFloat(scoreText?.match(/(\d+\.?\d*)%/)?.[1] || '0');
    expect(score).toBeCloseTo(expectedAccuracy * 100, 1);
  }
}

class VoiceGamePage extends BasePage {
  constructor(page: Page) {
    super(page, '/app/games');
  }

  // Game selection and setup
  get gameSelector() { return this.page.locator('[data-testid="game-selector"]'); }
  get snakeGameOption() { return this.page.locator('[data-testid="game-snake"]'); }
  get gameCanvas() { return this.page.locator('canvas[data-testid="game-canvas"]'); }
  get voiceControlIndicator() { return this.page.locator('[data-testid="voice-control-active"]'); }

  // Game state elements
  get gameScore() { return this.page.locator('[data-testid="game-score"]'); }
  get wordsCompleted() { return this.page.locator('[data-testid="words-completed"]'); }
  get accuracyStats() { return this.page.locator('[data-testid="accuracy-stats"]'); }
  get movementSpeed() { return this.page.locator('[data-testid="movement-speed"]'); }

  async selectGame(gameType: 'snake' | 'pacman' | 'tower-defense'): Promise<void> {
    await this.gameSelector.click();
    await this.page.locator(`[data-testid="game-${gameType}"]`).click();
    await this.waitForLoad();
  }

  async startVoiceControlledGame(): Promise<void> {
    await this.enableVoiceControl();
    await expect(this.voiceControlIndicator).toBeVisible();
    await expect(this.gameCanvas).toBeVisible();
  }

  async playGameWithVoiceCommands(commands: Array<{ word: string; accuracy: number; expectedSpeed: number }>): Promise<void> {
    for (const { word, accuracy, expectedSpeed } of commands) {
      await this.simulateVoiceInput(word, accuracy);
      await this.page.waitForTimeout(100); // Wait for movement processing
      
      // Validate movement speed based on accuracy thresholds
      const speedIndicator = await this.movementSpeed.textContent();
      const actualSpeed = parseFloat(speedIndicator || '0');
      
      if (accuracy < 0.6) {
        expect(actualSpeed).toBe(0); // No movement
      } else if (accuracy < 0.8) {
        expect(actualSpeed).toBeLessThan(1.0); // Slow movement
      } else if (accuracy < 0.95) {
        expect(actualSpeed).toBe(1.0); // Normal movement  
      } else {
        expect(actualSpeed).toBeGreaterThan(1.0); // Boost movement
      }
    }
  }
}

class ObserverPortalPage extends BasePage {
  constructor(page: Page) {
    super(page, '/app/observer');
  }

  // Content contribution elements
  get contributeWordButton() { return this.page.locator('[data-testid="contribute-word"]'); }
  get traditionalInput() { return this.page.locator('[data-testid="traditional-input"]'); }
  get englishInput() { return this.page.locator('[data-testid="english-input"]'); }
  get contextInput() { return this.page.locator('[data-testid="context-input"]'); }
  get pronunciationNotes() { return this.page.locator('[data-testid="pronunciation-notes"]'); }
  get submitContribution() { return this.page.locator('[data-testid="submit-contribution"]'); }

  // Photo capture elements
  get photoUploadButton() { return this.page.locator('[data-testid="photo-upload"]'); }
  get cameraCapture() { return this.page.locator('[data-testid="camera-capture"]'); }
  get ocrPreview() { return this.page.locator('[data-testid="ocr-preview"]'); }

  // Student progress monitoring
  get studentProgressView() { return this.page.locator('[data-testid="student-progress"]'); }
  get contributionHistory() { return this.page.locator('[data-testid="contribution-history"]'); }

  async contributeWord(traditional: string, english: string, context: string, notes: string): Promise<void> {
    await this.contributeWordButton.click();
    await this.traditionalInput.fill(traditional);
    await this.englishInput.fill(english);
    await this.contextInput.fill(context);
    await this.pronunciationNotes.fill(notes);
    await this.submitContribution.click();
    await this.waitForNetworkIdle();
  }

  async uploadPhoto(imagePath: string): Promise<void> {
    await this.photoUploadButton.click();
    await this.page.setInputFiles('[data-testid="file-input"]', imagePath);
    await expect(this.ocrPreview).toBeVisible({ timeout: 10000 });
  }

  async validateStudentProgress(expectedWords: number): Promise<void> {
    await expect(this.studentProgressView).toBeVisible();
    const progressText = await this.studentProgressView.textContent();
    const wordsCount = parseInt(progressText?.match(/(\d+) words/)?.[1] || '0');
    expect(wordsCount).toBeGreaterThanOrEqual(expectedWords);
  }
}

// Test Setup and Teardown
test.beforeEach(async ({ page }) => {
  // Setup test data
  await page.context().addCookies([{
    name: 'test-mode',
    value: 'true',
    domain: 'localhost',
    path: '/'
  }]);

  // Grant necessary permissions
  await page.context().grantPermissions(['microphone', 'camera']);
});

test.describe('PRD-002 & PRD-003: Complete Learning Journey with Taiwan Mandarin Audio and Pronunciation Analysis', () => {
  
  test('Given a new student, when they complete their first learning session, then they receive Taiwan-accented audio and accurate pronunciation feedback', async ({ page }) => {
    // GIVEN: A new student logs into the system
    const student = TestDataFactory.createStudent({
      learning_preferences: {
        primary_script: 'traditional',
        pronunciation_guide: 'bopomofo',
        taiwan_accent_preferred: true,
        voice_speed: 'normal',
        difficulty_progression: 'gradual'
      }
    });

    const learningPage = new LearningPortalPage(page);
    await learningPage.goto();
    await learningPage.captureStep('given-new-student-on-learning-page');

    // Validate Taiwan Mandarin support is enabled
    await learningPage.validateTaiwanMandarinSupport();

    // WHEN: They start their first learning session
    await learningPage.startLearningSession();
    await learningPage.captureStep('when-learning-session-started');

    // Verify session is ADHD-optimized (5-15 minutes)
    const sessionDuration = await learningPage.sessionDurationIndicator.textContent();
    const duration = parseInt(sessionDuration?.match(/(\d+)/)?.[1] || '0');
    expect(duration).toBeGreaterThanOrEqual(5);
    expect(duration).toBeLessThanOrEqual(15);

    // THEN: They practice pronunciation with Taiwan-specific words
    const taiwanWords = [
      { word: '是', accuracy: 0.85, taiwanPronunciation: 'sì' }, // Not 'shì'
      { word: '知道', accuracy: 0.92, taiwanPronunciation: 'zī dào' }, // Not 'zhī dào'
      { word: '吃飯', accuracy: 0.88, taiwanPronunciation: 'cī fàn' } // Not 'chī fàn'
    ];

    for (const { word, accuracy } of taiwanWords) {
      await learningPage.practiceWordPronunciation(word, accuracy);
      await learningPage.validatePronunciationFeedback(accuracy);
      await learningPage.captureStep(`then-pronunciation-feedback-for-${word}`);
    }

    // Validate 3D visualization updates with progress
    await learningPage.validate3DRendering();
    const fps = await learningPage.monitorFrameRate();
    expect(fps).toBeGreaterThanOrEqual(115); // 120 FPS target with tolerance

    await learningPage.captureStep('then-3d-garden-visualization-updated', { fullPage: true });
  });

});

test.describe('PRD-004: ADHD-Optimized Intelligent Scheduling', () => {
  
  test('Given an ADHD learner, when they use the system, then micro-sessions and instant feedback optimize their experience', async ({ page }) => {
    // GIVEN: An ADHD learner with specific preferences
    const student = TestDataFactory.createStudent({
      adhd_preferences: {
        max_session_duration_minutes: 10,
        preferred_break_interval_minutes: 15,
        visual_feedback_intensity: 'high',
        audio_feedback_enabled: true,
        gamification_level: 'full'
      }
    });

    const learningPage = new LearningPortalPage(page);
    await learningPage.goto();
    await learningPage.captureStep('given-adhd-learner-preferences-set');

    // WHEN: They engage with the learning system
    await learningPage.startLearningSession();
    
    // Validate ADHD optimizations are active
    await learningPage.validateADHDFeatures();
    
    // Test instant feedback requirement (< 100ms)
    const startTime = performance.now();
    await learningPage.practiceWordPronunciation('你好', 0.9);
    const endTime = performance.now();
    
    expect(endTime - startTime).toBeLessThan(100);
    
    await learningPage.captureStep('when-instant-feedback-provided');

    // THEN: Micro-session completes with appropriate break reminder
    await expect(learningPage.motivationParticles).toBeVisible();
    
    // Simulate completion of micro-session
    for (let i = 0; i < 5; i++) {
      await learningPage.practiceWordPronunciation(`word${i}`, 0.85 + i * 0.02);
    }

    await expect(learningPage.breakReminder).toBeVisible({ timeout: 5000 });
    await learningPage.captureStep('then-break-reminder-shown');
  });

});

test.describe('PRD-005 & PRD-006: Content Input and Voice-Guided Games Integration', () => {
  
  test('Given an observer contributes content, when a student plays voice games, then contributed words appear as game challenges', async ({ page, context }) => {
    // GIVEN: An observer contributes new vocabulary
    const observer = TestDataFactory.createObserver({
      role: 'teacher',
      specializations: ['pronunciation', 'conversation']
    });

    // Create observer session
    const observerPage = await context.newPage();
    const observerPortal = new ObserverPortalPage(observerPage);
    await observerPortal.goto();
    await observerPortal.captureStep('given-observer-in-portal');

    // Observer contributes Taiwan-specific vocabulary
    await observerPortal.contributeWord(
      '計程車', // Taiwan term
      'taxi',
      'Common transportation in Taiwan cities',
      'Pronounced "jì chéng chē" in Taiwan, different from mainland "chū zū chē"'
    );
    
    await observerPortal.captureStep('when-observer-contributes-taiwan-vocabulary');

    // WHEN: Student starts a voice-controlled game
    const gameStartTime = performance.now();
    const gamePage = new VoiceGamePage(page);
    await gamePage.goto();
    await gamePage.selectGame('snake');
    await gamePage.startVoiceControlledGame();
    
    const gameLoadTime = performance.now() - gameStartTime;
    expect(gameLoadTime).toBeLessThan(2000); // Fast game startup

    await gamePage.captureStep('when-voice-controlled-game-started');

    // THEN: Student plays game using voice commands with contributed words
    const gameCommands = [
      { word: '上', accuracy: 0.92, expectedSpeed: 1.0 }, // Normal movement
      { word: '計程車', accuracy: 0.95, expectedSpeed: 1.5 }, // Boost from contributed word
      { word: '右', accuracy: 0.75, expectedSpeed: 0.8 }, // Slow movement
      { word: '下', accuracy: 0.55, expectedSpeed: 0.0 }  // No movement
    ];

    await gamePage.playGameWithVoiceCommands(gameCommands);
    await gamePage.captureStep('then-game-responds-to-voice-accuracy');

    // Validate game performance metrics
    const scoreText = await gamePage.gameScore.textContent();
    const wordsCompleted = await gamePage.wordsCompleted.textContent();
    
    expect(parseInt(scoreText || '0')).toBeGreaterThan(0);
    expect(parseInt(wordsCompleted || '0')).toBeGreaterThanOrEqual(3);

    await observerPortal.validateStudentProgress(1);
    await observerPortal.captureStep('then-observer-sees-student-progress');

    await observerPage.close();
  });

});

test.describe('PRD-007: 3D Visualization Performance on iPad Pro Hardware', () => {
  
  test('Given an iPad Pro user, when viewing 3D garden visualization, then it maintains 120 FPS with ProMotion display', async ({ page }) => {
    // GIVEN: iPad Pro configuration (set in test config)
    await page.setViewportSize({ width: 1024, height: 1366 }); // iPad Pro 12.9"
    
    const learningPage = new LearningPortalPage(page);
    await learningPage.goto();
    await learningPage.captureStep('given-ipad-pro-viewport-configured');

    // WHEN: 3D garden visualization renders with progress data
    const gardenState = TestDataFactory.create3DGardenState(5); // Medium progress level
    
    // Load garden state (simulated through test API)
    await page.evaluate((state) => {
      // @ts-ignore
      window.testAPI?.loadGardenState(state);
    }, gardenState);

    await learningPage.startLearningSession();
    await expect(learningPage.gardenCanvas).toBeVisible();
    
    // THEN: Performance meets iPad Pro standards
    await learningPage.validate3DRendering();
    const fps = await learningPage.monitorFrameRate();
    
    expect(fps).toBeGreaterThanOrEqual(115); // 120 FPS with 5 FPS tolerance
    await learningPage.captureStep('then-120fps-performance-achieved');

    // Test ProMotion responsiveness with interaction
    await learningPage.gardenCanvas.click();
    const interactionResponseTime = await page.evaluate(() => {
      return new Promise<number>((resolve) => {
        const startTime = performance.now();
        requestAnimationFrame(() => {
          resolve(performance.now() - startTime);
        });
      });
    });
    
    expect(interactionResponseTime).toBeLessThan(8.33); // 120 FPS = 8.33ms frame time
    
    // Validate HDR and P3 color support
    const colorSupport = await page.evaluate(() => {
      const canvas = document.querySelector('canvas[data-testid="3d-visualization"]') as HTMLCanvasElement;
      const gl = canvas?.getContext('webgl2', { colorSpace: 'display-p3' });
      return {
        webgl2: !!gl,
        colorSpace: gl?.drawingBufferColorSpace || 'srgb'
      };
    });
    
    expect(colorSupport.webgl2).toBeTruthy();
    await learningPage.captureStep('then-hdr-p3-color-support-validated', { fullPage: true });
  });

});

test.describe('Cross-Device Synchronization (PRD-001: DynamoDB Integration)', () => {
  
  test('Given a user with multiple devices, when they learn on one device, then progress syncs immediately to other devices', async ({ page, context }) => {
    // GIVEN: User has two devices registered
    const student = TestDataFactory.createStudent();
    const device1 = TestDataFactory.createDeviceInfo('iPad');
    const device2 = TestDataFactory.createDeviceInfo('iPhone');

    // Device 1: iPad session
    await page.context().addCookies([{
      name: 'device_id',
      value: device1.id,
      domain: 'localhost',
      path: '/'
    }]);

    const learningPage1 = new LearningPortalPage(page);
    await learningPage1.goto();
    await learningPage1.captureStep('given-device1-ipad-ready');

    // WHEN: User learns on iPad
    await learningPage1.startLearningSession();
    
    // Practice several words to create progress
    const practiceWords = ['你好', '謝謝', '早安'];
    for (const word of practiceWords) {
      await learningPage1.practiceWordPronunciation(word, 0.88);
    }
    
    await learningPage1.captureStep('when-learning-progress-made-on-device1');

    // Force sync with DynamoDB
    await page.evaluate(() => {
      // @ts-ignore
      return window.syncAPI?.forceSyncNow();
    });

    await learningPage1.waitForNetworkIdle(3000);

    // Device 2: iPhone session  
    const device2Page = await context.newPage();
    await device2Page.context().addCookies([{
      name: 'device_id',
      value: device2.id,
      domain: 'localhost',
      path: '/'
    }]);

    const learningPage2 = new LearningPortalPage(device2Page);
    await learningPage2.goto();
    await learningPage2.captureStep('given-device2-iphone-ready');

    // THEN: Progress appears immediately on second device
    await expect(learningPage2.progressVisualization).toBeVisible();
    
    const progressData = await learningPage2.page.evaluate(() => {
      // @ts-ignore
      return window.progressAPI?.getCurrentProgress();
    });
    
    expect(progressData.wordsCompletedToday).toBeGreaterThanOrEqual(practiceWords.length);
    expect(progressData.lastSyncTime).toBeDefined();
    
    // Verify cross-device sync timestamp is recent (< 1 minute)
    const syncTime = new Date(progressData.lastSyncTime);
    const now = new Date();
    const syncAge = now.getTime() - syncTime.getTime();
    expect(syncAge).toBeLessThan(60000); // Less than 1 minute

    await learningPage2.captureStep('then-progress-synced-to-device2');
    await device2Page.close();
  });

});

test.describe('Security and Data Protection Validation', () => {
  
  test('Given user authentication, when accessing protected endpoints, then security measures prevent unauthorized access', async ({ page }) => {
    // GIVEN: Unauthenticated user
    await learningPage.goto();
    
    // WHEN: Attempting to access protected learning features
    const response = await page.request.get('/api/session/next');
    
    // THEN: Access is denied
    expect(response.status()).toBe(401);
    
    // GIVEN: Authenticated user  
    const student = TestDataFactory.createStudent();
    await page.context().addCookies([{
      name: 'auth_token',
      value: 'valid-jwt-token',
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      secure: true
    }]);
    
    const learningPage = new LearningPortalPage(page);
    await learningPage.goto();
    
    // WHEN: Accessing protected features with valid auth
    const sessionResponse = await page.request.get('/api/session/next');
    
    // THEN: Access is granted
    expect(sessionResponse.status()).toBe(200);
    
    // Validate CSRF protection
    const csrfResponse = await page.request.post('/api/settings/delete-account', {
      headers: { 'Origin': 'https://malicious-site.com' }
    });
    
    expect(csrfResponse.status()).toBe(403);
  });

});

test.describe('Accessibility Compliance Validation', () => {
  
  test('Given accessibility requirements, when navigating the interface, then WCAG 2.1 AA standards are met', async ({ page }) => {
    // GIVEN: Learning interface loaded
    const learningPage = new LearningPortalPage(page);
    await learningPage.goto();
    await learningPage.captureStep('given-learning-interface-loaded');

    // WHEN: Validating accessibility compliance
    await learningPage.validateAccessibility();
    await learningPage.validateColorContrast(learningPage.practiceWord);
    await learningPage.validateResponsiveDesign();
    
    // Test keyboard navigation
    await page.keyboard.press('Tab');
    await expect(learningPage.sessionStartButton).toBeFocused();
    
    // Test screen reader announcements
    await learningPage.startLearningSession();
    const ariaLive = learningPage.page.locator('[aria-live]');
    await expect(ariaLive).toBeVisible();

    // THEN: All accessibility requirements are met
    await learningPage.captureStep('then-accessibility-requirements-met');
  });

});