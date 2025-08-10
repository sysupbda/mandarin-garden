import { test, expect, Page } from '@playwright/test';
import { TestDataFactory, TestStudent } from '../utils/helpers/test-data-factory';
import { VoiceTestingFramework } from '../utils/helpers/voice-testing-framework';

/**
 * ADHD-Optimized Learning Features E2E Tests
 * 
 * This suite validates specialized features for ADHD learners:
 * - Micro-sessions (5-15 minute duration limits)
 * - Instant visual feedback (< 100ms response time)
 * - Attention curve adaptation and break reminders
 * - Gamification elements and motivation systems
 * - Distraction minimization techniques
 * - Progress chunking and achievement systems
 * - Customizable sensory input levels
 * - Focus mode and concentration aids
 * - Hyperactivity accommodation features
 * - Executive function support
 * 
 * Tests are designed based on ADHD learning research and best practices
 */

interface ADHDOptimization {
  feature_name: string;
  target_metric: string;
  threshold_value: number | string;
  measurement_method: string;
  validation_criteria: string;
}

class ADHDLearningPage {
  private page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  // ADHD-specific UI elements
  get sessionTimer() { return this.page.locator('[data-testid="session-timer"]'); }
  get attentionMeter() { return this.page.locator('[data-testid="attention-meter"]'); }
  get focusMode() { return this.page.locator('[data-testid="focus-mode"]'); }
  get breakReminder() { return this.page.locator('[data-testid="break-reminder"]'); }
  get progressChunks() { return this.page.locator('[data-testid="progress-chunks"]'); }
  get achievementNotification() { return this.page.locator('[data-testid="achievement-notification"]'); }
  
  // Instant feedback elements
  get instantFeedback() { return this.page.locator('[data-testid="instant-feedback"]'); }
  get visualReward() { return this.page.locator('[data-testid="visual-reward"]'); }
  get soundFeedback() { return this.page.locator('[data-testid="sound-feedback"]'); }
  get hapticFeedback() { return this.page.locator('[data-testid="haptic-feedback"]'); }
  
  // Motivation and gamification
  get streakCounter() { return this.page.locator('[data-testid="streak-counter"]'); }
  get pointsDisplay() { return this.page.locator('[data-testid="points-display"]'); }
  get levelIndicator() { return this.page.locator('[data-testid="level-indicator"]'); }
  get motivationalMessage() { return this.page.locator('[data-testid="motivational-message"]'); }
  
  // Distraction management
  get distractionShield() { return this.page.locator('[data-testid="distraction-shield"]'); }
  get simplicityMode() { return this.page.locator('[data-testid="simplicity-mode"]'); }
  get noiseFilter() { return this.page.locator('[data-testid="noise-filter"]'); }
  
  // Executive function aids
  get taskBreakdown() { return this.page.locator('[data-testid="task-breakdown"]'); }
  get nextStepGuide() { return this.page.locator('[data-testid="next-step-guide"]'); }
  get completionChecklist() { return this.page.locator('[data-testid="completion-checklist"]'); }

  async enableADHDMode(preferences: any): Promise<void> {
    await this.page.goto('/app/settings/adhd');
    
    // Configure ADHD-specific preferences
    await this.page.locator('[data-testid="adhd-mode-toggle"]').check();
    
    // Set session duration preference
    await this.page.locator('[data-testid="session-duration"]').selectOption(preferences.max_session_duration.toString());
    
    // Set attention break interval
    await this.page.locator('[data-testid="break-interval"]').selectOption(preferences.break_interval.toString());
    
    // Configure feedback intensity
    await this.page.locator('[data-testid="feedback-intensity"]').selectOption(preferences.feedback_intensity);
    
    // Enable gamification level
    await this.page.locator('[data-testid="gamification-level"]').selectOption(preferences.gamification_level);
    
    await this.page.locator('[data-testid="save-adhd-settings"]').click();
    await this.page.waitForSelector('[data-testid="settings-saved"]');
  }

  async startMicroSession(): Promise<{ startTime: number; expectedDuration: number }> {
    await this.page.goto('/app/learn');
    
    const startTime = performance.now();
    await this.page.locator('[data-testid="start-micro-session"]').click();
    
    // Get expected duration from UI
    const durationText = await this.sessionTimer.textContent();
    const expectedDuration = parseInt(durationText?.match(/(\d+)/)?.[1] || '10') * 60 * 1000; // Convert to ms
    
    return { startTime, expectedDuration };
  }

  async measureInstantFeedbackLatency(): Promise<number> {
    const startTime = performance.now();
    
    // Trigger action that should provide instant feedback
    await this.page.locator('[data-testid="practice-button"]').click();
    
    // Wait for feedback to appear
    await this.instantFeedback.waitFor({ state: 'visible', timeout: 200 });
    
    const endTime = performance.now();
    return endTime - startTime;
  }

  async monitorAttentionCurve(durationMs: number): Promise<Array<{ timestamp: number; attention_level: number }>> {
    const measurements: Array<{ timestamp: number; attention_level: number }> = [];
    const startTime = performance.now();
    
    while (performance.now() - startTime < durationMs) {
      // Get attention level from UI indicator
      const attentionText = await this.attentionMeter.textContent();
      const attention_level = parseFloat(attentionText?.match(/(\d+\.?\d*)%/)?.[1] || '0') / 100;
      
      measurements.push({
        timestamp: performance.now() - startTime,
        attention_level
      });
      
      await this.page.waitForTimeout(2000); // Sample every 2 seconds
    }
    
    return measurements;
  }

  async checkBreakReminder(): Promise<{ appeared: boolean; timing_ms: number }> {
    const startTime = performance.now();
    
    try {
      await this.breakReminder.waitFor({ state: 'visible', timeout: 30000 });
      const timing_ms = performance.now() - startTime;
      return { appeared: true, timing_ms };
    } catch (error) {
      return { appeared: false, timing_ms: performance.now() - startTime };
    }
  }

  async validateProgressChunking(): Promise<{ chunks: number; completed: number; next_milestone: string }> {
    const chunks = await this.progressChunks.locator('[data-testid="progress-chunk"]').count();
    const completedChunks = await this.progressChunks.locator('[data-testid="progress-chunk"].completed').count();
    const nextMilestone = await this.page.locator('[data-testid="next-milestone"]').textContent() || '';
    
    return { chunks, completed: completedChunks, next_milestone: nextMilestone };
  }

  async testDistractionMinimization(): Promise<boolean> {
    // Enable focus mode
    await this.focusMode.click();
    
    // Check that distracting elements are hidden
    const navigationHidden = await this.page.locator('[data-testid="main-navigation"]').isHidden();
    const sidebarHidden = await this.page.locator('[data-testid="sidebar"]').isHidden();
    const notificationsHidden = await this.page.locator('[data-testid="notifications"]').isHidden();
    
    return navigationHidden && sidebarHidden && notificationsHidden;
  }
}

const ADHD_OPTIMIZATIONS: ADHDOptimization[] = [
  {
    feature_name: 'Micro-session Duration',
    target_metric: 'session_length_minutes',
    threshold_value: 15,
    measurement_method: 'timer_tracking',
    validation_criteria: 'Sessions must auto-end within 5-15 minutes'
  },
  {
    feature_name: 'Instant Visual Feedback',
    target_metric: 'feedback_latency_ms',
    threshold_value: 100,
    measurement_method: 'performance_timing',
    validation_criteria: 'Visual feedback appears within 100ms of user action'
  },
  {
    feature_name: 'Attention Break Intervals',
    target_metric: 'break_reminder_timing',
    threshold_value: '15-20 minutes',
    measurement_method: 'attention_monitoring',
    validation_criteria: 'Break reminders appear based on attention curve analysis'
  },
  {
    feature_name: 'Progress Chunking',
    target_metric: 'task_completion_rate',
    threshold_value: 0.8,
    measurement_method: 'completion_tracking',
    validation_criteria: 'Large tasks broken into 3-5 smaller, achievable chunks'
  },
  {
    feature_name: 'Gamification Balance',
    target_metric: 'engagement_without_distraction',
    threshold_value: 'moderate',
    measurement_method: 'user_interaction_analysis',
    validation_criteria: 'Motivating rewards without overwhelming stimulation'
  }
];

test.describe('ADHD Micro-Sessions and Duration Management', () => {

  test('Given ADHD learner preferences, when starting learning session, then session duration is limited to 5-15 minutes with clear time indicators', async ({ page }) => {
    // GIVEN: ADHD learner with micro-session preferences
    const adhdStudent = TestDataFactory.createStudent({
      adhd_preferences: {
        max_session_duration_minutes: 10,
        preferred_break_interval_minutes: 15,
        visual_feedback_intensity: 'high',
        audio_feedback_enabled: true,
        gamification_level: 'moderate'
      }
    });

    const adhdPage = new ADHDLearningPage(page);
    await adhdPage.enableADHDMode(adhdStudent.adhd_preferences);

    // WHEN: Starting a micro-session
    const sessionInfo = await adhdPage.startMicroSession();

    // THEN: Session duration is within ADHD-friendly limits
    expect(sessionInfo.expectedDuration).toBeGreaterThanOrEqual(5 * 60 * 1000); // 5 minutes
    expect(sessionInfo.expectedDuration).toBeLessThanOrEqual(15 * 60 * 1000); // 15 minutes

    // Verify timer is visible and counting down
    await expect(adhdPage.sessionTimer).toBeVisible();
    
    const initialTime = await adhdPage.sessionTimer.textContent();
    await page.waitForTimeout(2000);
    const updatedTime = await adhdPage.sessionTimer.textContent();
    
    expect(initialTime).not.toBe(updatedTime); // Timer is counting down

    // Check session auto-ends at time limit
    console.log(`⏰ ADHD micro-session: ${sessionInfo.expectedDuration / 60000} minutes`);
  });

  test('Given attention curve monitoring, when learner focus decreases, then system adapts difficulty and suggests breaks', async ({ page }) => {
    const adhdStudent = TestDataFactory.createStudent({
      adhd_preferences: {
        max_session_duration_minutes: 12,
        preferred_break_interval_minutes: 18,
        visual_feedback_intensity: 'high',
        audio_feedback_enabled: false, // Reduce auditory distractions
        gamification_level: 'full'
      }
    });

    const adhdPage = new ADHDLearningPage(page);
    await adhdPage.enableADHDMode(adhdStudent.adhd_preferences);
    await adhdPage.startMicroSession();

    // Monitor attention curve over time
    const attentionData = await adhdPage.monitorAttentionCurve(10 * 60 * 1000); // 10 minutes
    
    // Verify attention curve shows natural decline
    const initialAttention = attentionData[0].attention_level;
    const midSessionAttention = attentionData[Math.floor(attentionData.length / 2)].attention_level;
    const endAttention = attentionData[attentionData.length - 1].attention_level;

    // Expect some attention decline over time (natural ADHD pattern)
    expect(midSessionAttention).toBeLessThanOrEqual(initialAttention + 0.1);

    // System should adapt when attention drops below threshold
    if (midSessionAttention < 0.6) {
      // Should offer easier content or break
      const adaptationOffered = await page.locator('[data-testid="difficulty-adaptation"]').isVisible() ||
                               await page.locator('[data-testid="break-suggestion"]').isVisible();
      expect(adaptationOffered).toBeTruthy();
    }

    // Check break reminder timing
    const breakReminder = await adhdPage.checkBreakReminder();
    expect(breakReminder.appeared).toBeTruthy();
    expect(breakReminder.timing_ms).toBeGreaterThan(15 * 60 * 1000); // After at least 15 minutes
    expect(breakReminder.timing_ms).toBeLessThan(25 * 60 * 1000); // But not too long

    console.log(`🧠 Attention curve: ${initialAttention.toFixed(2)} → ${midSessionAttention.toFixed(2)} → ${endAttention.toFixed(2)}`);
  });

});

test.describe('Instant Feedback and Response Time Optimization', () => {

  test('Given ADHD need for immediate feedback, when practicing pronunciation, then visual feedback appears within 100ms', async ({ page }) => {
    const adhdStudent = TestDataFactory.createStudent({
      adhd_preferences: {
        max_session_duration_minutes: 8,
        preferred_break_interval_minutes: 15,
        visual_feedback_intensity: 'high',
        audio_feedback_enabled: true,
        gamification_level: 'full'
      }
    });

    const adhdPage = new ADHDLearningPage(page);
    const voiceFramework = new VoiceTestingFramework(page);

    await adhdPage.enableADHDMode(adhdStudent.adhd_preferences);
    await page.goto('/app/learn');
    await voiceFramework.initialize();

    // Test multiple feedback latencies
    const feedbackTests = 10;
    const latencies: number[] = [];

    for (let i = 0; i < feedbackTests; i++) {
      const latency = await adhdPage.measureInstantFeedbackLatency();
      latencies.push(latency);
      
      await page.waitForTimeout(500); // Brief pause between tests
    }

    // Analyze feedback latency statistics
    const avgLatency = latencies.reduce((sum, lat) => sum + lat, 0) / latencies.length;
    const maxLatency = Math.max(...latencies);
    const p95Latency = latencies.sort((a, b) => a - b)[Math.floor(latencies.length * 0.95)];

    // ADHD requirement: feedback within 100ms
    expect(avgLatency).toBeLessThan(80); // Well under 100ms average
    expect(p95Latency).toBeLessThan(100); // 95% meet requirement
    expect(maxLatency).toBeLessThan(150); // Even worst case reasonable

    // Test different types of instant feedback
    const voiceInput = voiceFramework.createTaiwanVoiceInput('好', 0.94);
    await voiceFramework.simulateVoiceInput(voiceInput);

    // Visual feedback should be immediate and prominent
    await expect(adhdPage.visualReward).toBeVisible();
    await expect(adhdPage.pointsDisplay).toBeVisible();
    
    // Check feedback intensity matches preference
    const feedbackIntensity = await page.evaluate(() => {
      const visual = document.querySelector('[data-testid="visual-reward"]');
      return visual?.classList.contains('high-intensity');
    });
    expect(feedbackIntensity).toBeTruthy();

    console.log(`⚡ ADHD feedback latency: avg=${avgLatency.toFixed(1)}ms, max=${maxLatency.toFixed(1)}ms`);
  });

  test('Given successful actions, when learner achieves goals, then immediate positive reinforcement appears with appropriate intensity', async ({ page }) => {
    const adhdStudent = TestDataFactory.createStudent({
      adhd_preferences: {
        max_session_duration_minutes: 10,
        preferred_break_interval_minutes: 20,
        visual_feedback_intensity: 'high',
        audio_feedback_enabled: true,
        gamification_level: 'full'
      }
    });

    const adhdPage = new ADHDLearningPage(page);
    const voiceFramework = new VoiceTestingFramework(page);

    await adhdPage.enableADHDMode(adhdStudent.adhd_preferences);
    await page.goto('/app/learn');
    await voiceFramework.initialize();

    // Perform successful actions to trigger reinforcement
    const successfulActions = [
      { word: '你好', accuracy: 0.95 },
      { word: '謝謝', accuracy: 0.92 },
      { word: '是', accuracy: 0.96 },
      { word: '好', accuracy: 0.93 },
      { word: '早安', accuracy: 0.94 }
    ];

    let streakCount = 0;
    let totalPoints = 0;

    for (const action of successfulActions) {
      const voiceInput = voiceFramework.createTaiwanVoiceInput(action.word, action.accuracy);
      await voiceFramework.simulateVoiceInput(voiceInput);

      // Verify immediate positive reinforcement
      await expect(adhdPage.visualReward).toBeVisible();
      
      // Check streak building (important for ADHD motivation)
      const streakText = await adhdPage.streakCounter.textContent();
      const currentStreak = parseInt(streakText?.match(/(\d+)/)?.[1] || '0');
      expect(currentStreak).toBeGreaterThan(streakCount);
      streakCount = currentStreak;

      // Points should increase
      const pointsText = await adhdPage.pointsDisplay.textContent();
      const currentPoints = parseInt(pointsText?.match(/(\d+)/)?.[1] || '0');
      expect(currentPoints).toBeGreaterThan(totalPoints);
      totalPoints = currentPoints;

      // Achievement notifications for motivation
      if (streakCount === 3) {
        await expect(adhdPage.achievementNotification).toContainText('3-word streak');
      }
      if (streakCount === 5) {
        await expect(adhdPage.achievementNotification).toContainText('Perfect session');
      }

      await page.waitForTimeout(300); // Brief pause between actions
    }

    // Verify cumulative motivational elements
    expect(streakCount).toBe(successfulActions.length);
    expect(totalPoints).toBeGreaterThan(successfulActions.length * 10); // Base points plus bonuses

    console.log(`🏆 ADHD reinforcement: ${streakCount} streak, ${totalPoints} points earned`);
  });

});

test.describe('Progress Chunking and Achievement Systems', () => {

  test('Given large learning goals, when presented to ADHD learner, then goals are broken into small, achievable chunks with clear progress indicators', async ({ page }) => {
    const adhdStudent = TestDataFactory.createStudent({
      adhd_preferences: {
        max_session_duration_minutes: 12,
        preferred_break_interval_minutes: 20,
        visual_feedback_intensity: 'medium',
        audio_feedback_enabled: false,
        gamification_level: 'moderate'
      }
    });

    const adhdPage = new ADHDLearningPage(page);
    await adhdPage.enableADHDMode(adhdStudent.adhd_preferences);
    await page.goto('/app/learn');

    // Verify progress chunking implementation
    const progressInfo = await adhdPage.validateProgressChunking();

    // ADHD-friendly chunking: 3-5 chunks maximum
    expect(progressInfo.chunks).toBeGreaterThanOrEqual(3);
    expect(progressInfo.chunks).toBeLessThanOrEqual(5);

    // Each chunk should be small and achievable
    const chunkElements = await adhdPage.progressChunks.locator('[data-testid="progress-chunk"]').all();
    
    for (let i = 0; i < chunkElements.length; i++) {
      const chunkText = await chunkElements[i].textContent();
      const taskCount = parseInt(chunkText?.match(/(\d+) words?/)?.[1] || '0');
      
      // Each chunk should contain 3-7 words (manageable for ADHD)
      expect(taskCount).toBeGreaterThanOrEqual(3);
      expect(taskCount).toBeLessThanOrEqual(7);
    }

    // Next milestone should be clear and specific
    expect(progressInfo.next_milestone).toBeTruthy();
    expect(progressInfo.next_milestone.length).toBeGreaterThan(0);

    // Progress visualization should be prominent
    await expect(adhdPage.progressChunks).toBeVisible();
    
    // Check visual progress indicators
    const completionPercentage = (progressInfo.completed / progressInfo.chunks) * 100;
    const progressBar = page.locator('[data-testid="chunk-progress-bar"]');
    const progressWidth = await progressBar.evaluate(el => {
      return parseFloat(getComputedStyle(el).width) / parseFloat(getComputedStyle(el.parentElement!).width);
    });
    
    expect(Math.abs(progressWidth * 100 - completionPercentage)).toBeLessThan(5); // 5% tolerance

    console.log(`📊 ADHD progress chunking: ${progressInfo.completed}/${progressInfo.chunks} chunks completed`);
  });

  test('Given completed chunks, when learner finishes micro-goals, then celebration and momentum-building occurs', async ({ page }) => {
    const adhdStudent = TestDataFactory.createStudent({
      adhd_preferences: {
        max_session_duration_minutes: 15,
        preferred_break_interval_minutes: 25,
        visual_feedback_intensity: 'high',
        audio_feedback_enabled: true,
        gamification_level: 'full'
      }
    });

    const adhdPage = new ADHDLearningPage(page);
    const voiceFramework = new VoiceTestingFramework(page);

    await adhdPage.enableADHDMode(adhdStudent.adhd_preferences);
    await page.goto('/app/learn');
    await voiceFramework.initialize();

    // Complete a full chunk of words
    const chunkWords = ['你好', '謝謝', '是', '好', '早安']; // 5-word chunk
    
    for (const word of chunkWords) {
      const voiceInput = voiceFramework.createTaiwanVoiceInput(word, 0.90);
      await voiceFramework.simulateVoiceInput(voiceInput);
      
      await page.waitForTimeout(200);
    }

    // Verify chunk completion celebration
    await expect(adhdPage.achievementNotification).toContainText('Chunk completed');
    
    // Should trigger momentum-building elements
    await expect(adhdPage.motivationalMessage).toBeVisible();
    
    const motivationText = await adhdPage.motivationalMessage.textContent();
    expect(motivationText?.toLowerCase()).toMatch(/great|awesome|fantastic|excellent/);

    // Level progression for sustained motivation
    const levelText = await adhdPage.levelIndicator.textContent();
    const currentLevel = parseInt(levelText?.match(/Level (\d+)/)?.[1] || '1');
    expect(currentLevel).toBeGreaterThan(0);

    // Visual celebration effects
    const celebrationEffects = page.locator('[data-testid="celebration-particles"]');
    await expect(celebrationEffects).toBeVisible();

    console.log(`🎉 ADHD chunk completion celebrated at Level ${currentLevel}`);
  });

});

test.describe('Distraction Management and Focus Aids', () => {

  test('Given ADHD distractibility, when focus mode is enabled, then distracting elements are minimized and attention is guided', async ({ page }) => {
    const adhdStudent = TestDataFactory.createStudent({
      adhd_preferences: {
        max_session_duration_minutes: 8,
        preferred_break_interval_minutes: 15,
        visual_feedback_intensity: 'low', // Reduced to minimize distraction
        audio_feedback_enabled: false,
        gamification_level: 'minimal'
      }
    });

    const adhdPage = new ADHDLearningPage(page);
    await adhdPage.enableADHDMode(adhdStudent.adhd_preferences);
    await page.goto('/app/learn');

    // Test distraction minimization
    const distractionsMinimized = await adhdPage.testDistractionMinimization();
    expect(distractionsMinimized).toBeTruthy();

    // Verify focus aids are active
    await expect(adhdPage.distractionShield).toBeVisible();
    await expect(adhdPage.simplicityMode).toHaveClass(/active/);

    // Background should be calming and non-distracting
    const backgroundColor = await page.evaluate(() => {
      const body = document.body;
      return getComputedStyle(body).backgroundColor;
    });
    
    // Should be neutral/calming colors (not bright or high contrast)
    expect(backgroundColor).toMatch(/rgb\((240|245|250), ?(240|245|250), ?(240|245|250)\)/);

    // Essential elements should be highlighted
    await expect(adhdPage.nextStepGuide).toBeVisible();
    const guideText = await adhdPage.nextStepGuide.textContent();
    expect(guideText).toContain('Next:');

    // Task breakdown should be clear
    await expect(adhdPage.taskBreakdown).toBeVisible();
    const breakdownItems = await adhdPage.taskBreakdown.locator('li').count();
    expect(breakdownItems).toBeGreaterThanOrEqual(1);
    expect(breakdownItems).toBeLessThanOrEqual(3); // Not overwhelming

    console.log('🔇 ADHD focus mode: distractions minimized, attention guided');
  });

  test('Given hyperactivity accommodation, when learner needs movement, then kinesthetic learning options are available', async ({ page }) => {
    const adhdStudent = TestDataFactory.createStudent({
      adhd_preferences: {
        max_session_duration_minutes: 12,
        preferred_break_interval_minutes: 18,
        visual_feedback_intensity: 'medium',
        audio_feedback_enabled: true,
        gamification_level: 'full'
      }
    });

    const adhdPage = new ADHDLearningPage(page);
    await adhdPage.enableADHDMode(adhdStudent.adhd_preferences);
    await page.goto('/app/learn');

    // Enable kinesthetic learning mode
    await page.locator('[data-testid="kinesthetic-mode"]').check();

    // Verify movement-based learning options
    const movementOptions = page.locator('[data-testid="movement-exercise"]');
    await expect(movementOptions).toBeVisible();

    // Test gesture-based pronunciation practice
    const gesturePrompt = page.locator('[data-testid="gesture-prompt"]');
    await expect(gesturePrompt).toBeVisible();

    // Physical movement breaks should be suggested
    const movementBreak = page.locator('[data-testid="movement-break"]');
    await expect(movementBreak).toBeVisible();

    const breakSuggestion = await movementBreak.textContent();
    expect(breakSuggestion?.toLowerCase()).toMatch(/stretch|move|walk|exercise/);

    // Fidget tool compatibility
    const fidgetMode = page.locator('[data-testid="fidget-friendly"]');
    await expect(fidgetMode).toBeVisible();

    console.log('🏃 ADHD hyperactivity accommodation: movement options enabled');
  });

});

test.describe('Executive Function Support', () => {

  test('Given executive function challenges, when completing tasks, then step-by-step guidance and organization aids are provided', async ({ page }) => {
    const adhdStudent = TestDataFactory.createStudent({
      adhd_preferences: {
        max_session_duration_minutes: 10,
        preferred_break_interval_minutes: 20,
        visual_feedback_intensity: 'medium',
        audio_feedback_enabled: true,
        gamification_level: 'moderate'
      }
    });

    const adhdPage = new ADHDLearningPage(page);
    await adhdPage.enableADHDMode(adhdStudent.adhd_preferences);
    await page.goto('/app/learn');

    // Verify executive function aids
    await expect(adhdPage.taskBreakdown).toBeVisible();
    await expect(adhdPage.nextStepGuide).toBeVisible();
    await expect(adhdPage.completionChecklist).toBeVisible();

    // Test step-by-step guidance
    const steps = await adhdPage.taskBreakdown.locator('[data-testid="task-step"]').all();
    expect(steps.length).toBeGreaterThan(1);
    expect(steps.length).toBeLessThanOrEqual(5); // Manageable number

    // Each step should be clear and specific
    for (let i = 0; i < steps.length; i++) {
      const stepText = await steps[i].textContent();
      expect(stepText).toBeTruthy();
      expect(stepText!.length).toBeGreaterThan(5); // Descriptive
      expect(stepText!.length).toBeLessThan(50); // Concise
    }

    // Current step should be highlighted
    const currentStep = page.locator('[data-testid="current-step"]');
    await expect(currentStep).toBeVisible();
    await expect(currentStep).toHaveClass(/highlighted|current|active/);

    // Completion tracking
    const checklistItems = await adhdPage.completionChecklist.locator('[data-testid="checklist-item"]').all();
    let completedCount = 0;

    for (const item of checklistItems) {
      const isCompleted = await item.locator('[data-testid="completed"]').isVisible();
      if (isCompleted) completedCount++;
    }

    // Progress should be trackable
    const progressPercent = (completedCount / checklistItems.length) * 100;
    const progressIndicator = await page.locator('[data-testid="executive-progress"]').textContent();
    const indicatedProgress = parseInt(progressIndicator?.match(/(\d+)%/)?.[1] || '0');

    expect(Math.abs(progressPercent - indicatedProgress)).toBeLessThan(10); // Close match

    console.log(`🧠 Executive function support: ${completedCount}/${checklistItems.length} tasks completed`);
  });

  test('Given task transitions, when moving between activities, then smooth transitions reduce cognitive load', async ({ page }) => {
    const adhdStudent = TestDataFactory.createStudent({
      adhd_preferences: {
        max_session_duration_minutes: 15,
        preferred_break_interval_minutes: 20,
        visual_feedback_intensity: 'low',
        audio_feedback_enabled: false,
        gamification_level: 'minimal'
      }
    });

    const adhdPage = new ADHDLearningPage(page);
    const voiceFramework = new VoiceTestingFramework(page);

    await adhdPage.enableADHDMode(adhdStudent.adhd_preferences);
    await page.goto('/app/learn');
    await voiceFramework.initialize();

    // Complete first activity
    const firstWord = '你好';
    const voiceInput1 = voiceFramework.createTaiwanVoiceInput(firstWord, 0.88);
    await voiceFramework.simulateVoiceInput(voiceInput1);

    // Verify transition preparation
    const transitionPrep = page.locator('[data-testid="transition-prep"]');
    await expect(transitionPrep).toBeVisible();

    const prepText = await transitionPrep.textContent();
    expect(prepText).toContain('Next word');

    // Transition should be smooth (no abrupt changes)
    const transitionStartTime = performance.now();
    
    await page.locator('[data-testid="next-activity"]').click();
    
    // Wait for transition to complete
    await page.waitForSelector('[data-testid="transition-complete"]');
    
    const transitionDuration = performance.now() - transitionStartTime;
    
    // Transitions should be quick but not jarring (500-1500ms ideal for ADHD)
    expect(transitionDuration).toBeGreaterThan(500);
    expect(transitionDuration).toBeLessThan(1500);

    // Context should be preserved
    const contextIndicator = page.locator('[data-testid="activity-context"]');
    await expect(contextIndicator).toBeVisible();

    const contextText = await contextIndicator.textContent();
    expect(contextText).toContain('pronunciation practice'); // Context maintained

    console.log(`🔄 ADHD transition support: ${transitionDuration.toFixed(0)}ms smooth transition`);
  });

});

test.describe('Gamification Balance for ADHD', () => {

  test('Given ADHD hyperfocus tendencies, when gamification is present, then motivating elements exist without creating hyperfocus addiction', async ({ page }) => {
    const adhdStudent = TestDataFactory.createStudent({
      adhd_preferences: {
        max_session_duration_minutes: 12,
        preferred_break_interval_minutes: 18,
        visual_feedback_intensity: 'medium',
        audio_feedback_enabled: true,
        gamification_level: 'moderate' // Balanced level
      }
    });

    const adhdPage = new ADHDLearningPage(page);
    const voiceFramework = new VoiceTestingFramework(page);

    await adhdPage.enableADHDMode(adhdStudent.adhd_preferences);
    await page.goto('/app/learn');
    await voiceFramework.initialize();

    // Practice several words to test gamification balance
    const practiceWords = ['你好', '謝謝', '是', '好', '早安', '再見'];
    
    for (const word of practiceWords) {
      const voiceInput = voiceFramework.createTaiwanVoiceInput(word, 0.85 + Math.random() * 0.1);
      await voiceFramework.simulateVoiceInput(voiceInput);
      
      await page.waitForTimeout(300);
    }

    // Verify balanced gamification
    
    // 1. Motivating elements present but not overwhelming
    await expect(adhdPage.pointsDisplay).toBeVisible();
    await expect(adhdPage.streakCounter).toBeVisible();
    await expect(adhdPage.levelIndicator).toBeVisible();

    // 2. No hyperfocus triggers (excessive rewards, infinite scrolling, etc.)
    const excessiveRewards = page.locator('[data-testid="excessive-animation"]');
    expect(await excessiveRewards.count()).toBe(0);

    // 3. Natural stopping points enforced
    const sessionLimit = page.locator('[data-testid="session-limit-reminder"]');
    await expect(sessionLimit).toBeVisible(); // Should remind about session limits

    // 4. Healthy competition, not compulsive
    const healthyProgress = page.locator('[data-testid="healthy-progress"]');
    await expect(healthyProgress).toBeVisible();

    const progressMessage = await healthyProgress.textContent();
    expect(progressMessage?.toLowerCase()).not.toMatch(/beat|crush|destroy|dominate/); // Avoid aggressive language
    expect(progressMessage?.toLowerCase()).toMatch(/learn|grow|improve|practice/); // Positive language

    // 5. Break reminders not overridden by game mechanics
    const breakReminder = await adhdPage.checkBreakReminder();
    expect(breakReminder.appeared).toBeTruthy();

    const breakText = await adhdPage.breakReminder.textContent();
    expect(breakText).not.toContain('keep playing'); // Doesn't encourage override

    console.log('⚖️ ADHD gamification balance: motivating without hyperfocus addiction');
  });

});