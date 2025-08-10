import { test, expect, Page } from '@playwright/test';
import { TestDataFactory, TestObserver, TestStudent } from '../../../tests/utils/helpers/test-data-factory';

/**
 * Complete Observer Journey E2E Tests for Taiwan Garden Mobile App
 * 
 * These tests validate the React Native observer app functionality:
 * - Teacher/observer onboarding flow
 * - QR code invitation scanning
 * - Photo capture and OCR processing
 * - Video recording with pronunciation demonstration
 * - Word contribution workflow
 * - Student progress monitoring
 * - Cross-platform synchronization
 * - Offline capability with sync
 * - Cultural context contribution
 * - Media processing and upload
 * 
 * Tests run against the mobile web version of the React Native app
 * using Playwright's mobile browser simulation
 */

class ObserverMobileAppPage {
  private page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  // Navigation elements
  get homeScreen() { return this.page.locator('[data-testid="observer-home-screen"]'); }
  get navigationBar() { return this.page.locator('[data-testid="bottom-navigation"]'); }
  get settingsTab() { return this.page.locator('[data-testid="nav-settings"]'); }
  get contributeTab() { return this.page.locator('[data-testid="nav-contribute"]'); }
  get progressTab() { return this.page.locator('[data-testid="nav-progress"]'); }

  // Onboarding elements
  get welcomeScreen() { return this.page.locator('[data-testid="welcome-screen"]'); }
  get roleSelector() { return this.page.locator('[data-testid="role-selector"]'); }
  get languageSelector() { return this.page.locator('[data-testid="language-selector"]'); }
  get specializationInput() { return this.page.locator('[data-testid="specialization-input"]'); }
  get locationInput() { return this.page.locator('[data-testid="location-input"]'); }
  get continueButton() { return this.page.locator('[data-testid="continue-button"]'); }

  // QR Code scanning
  get qrScanButton() { return this.page.locator('[data-testid="scan-invitation"]'); }
  get qrCodeInput() { return this.page.locator('[data-testid="qr-code-input"]'); }
  get manualCodeEntry() { return this.page.locator('[data-testid="manual-code-entry"]'); }

  // Media capture elements
  get cameraButton() { return this.page.locator('[data-testid="camera-capture"]'); }
  get videoRecordButton() { return this.page.locator('[data-testid="video-record"]'); }
  get photoPreview() { return this.page.locator('[data-testid="photo-preview"]'); }
  get ocrResults() { return this.page.locator('[data-testid="ocr-results"]'); }
  get confirmMediaButton() { return this.page.locator('[data-testid="confirm-media"]'); }

  // Word contribution elements
  get wordContributionForm() { return this.page.locator('[data-testid="word-contribution-form"]'); }
  get traditionalInput() { return this.page.locator('[data-testid="traditional-input"]'); }
  get englishInput() { return this.page.locator('[data-testid="english-input"]'); }
  get contextInput() { return this.page.locator('[data-testid="context-input"]'); }
  get pronunciationNotes() { return this.page.locator('[data-testid="pronunciation-notes"]'); }
  get culturalContext() { return this.page.locator('[data-testid="cultural-context"]'); }
  get submitContribution() { return this.page.locator('[data-testid="submit-contribution"]'); }

  // Student progress monitoring
  get studentList() { return this.page.locator('[data-testid="student-list"]'); }
  get progressChart() { return this.page.locator('[data-testid="progress-chart"]'); }
  get recentActivity() { return this.page.locator('[data-testid="recent-activity"]'); }
  get contributionHistory() { return this.page.locator('[data-testid="contribution-history"]'); }

  // Offline/sync elements
  get offlineIndicator() { return this.page.locator('[data-testid="offline-indicator"]'); }
  get syncButton() { return this.page.locator('[data-testid="sync-button"]'); }
  get syncStatus() { return this.page.locator('[data-testid="sync-status"]'); }

  async completeOnboarding(observer: TestObserver): Promise<void> {
    await expect(this.welcomeScreen).toBeVisible();

    // Select role
    await this.roleSelector.selectOption(observer.role);

    // Select languages
    for (const language of observer.languages) {
      await this.page.locator(`[data-testid="language-${language}"]`).check();
    }

    // Add specializations
    for (const specialization of observer.specializations) {
      await this.page.locator(`[data-testid="spec-${specialization}"]`).check();
    }

    // Set location
    await this.locationInput.fill(observer.location);

    await this.continueButton.click();
    await this.page.waitForLoadState('networkidle');
  }

  async scanInvitationCode(invitationCode: string): Promise<void> {
    await this.qrScanButton.click();
    
    // Use manual entry for testing (simulates QR code scan)
    await this.manualCodeEntry.click();
    await this.qrCodeInput.fill(invitationCode);
    await this.continueButton.click();
    
    await this.page.waitForSelector('[data-testid="invitation-accepted"]', { timeout: 10000 });
  }

  async captureAndProcessPhoto(context: string): Promise<string[]> {
    await this.cameraButton.click();
    
    // Grant camera permissions
    await this.page.context().grantPermissions(['camera']);
    
    // Simulate photo capture (in real test would use actual camera)
    await this.page.evaluate(() => {
      // @ts-ignore
      window.testAPI?.simulatePhotoCapture('menu-photo.jpg');
    });

    await expect(this.photoPreview).toBeVisible({ timeout: 15000 });
    
    // Wait for OCR processing
    await expect(this.ocrResults).toBeVisible({ timeout: 20000 });
    
    // Get OCR results
    const ocrText = await this.ocrResults.textContent();
    const detectedWords = ocrText?.match(/[\u4e00-\u9fff]+/g) || [];
    
    await this.confirmMediaButton.click();
    
    return detectedWords;
  }

  async recordPronunciationVideo(word: string, duration: number = 5000): Promise<void> {
    await this.videoRecordButton.click();
    
    // Grant microphone permissions
    await this.page.context().grantPermissions(['microphone']);
    
    // Start recording
    await this.page.locator('[data-testid="start-recording"]').click();
    
    // Simulate speaking the word
    await this.page.evaluate((wordToSpeak) => {
      // @ts-ignore
      window.testAPI?.simulateSpeechRecording(wordToSpeak);
    }, word);
    
    // Wait for recording duration
    await this.page.waitForTimeout(duration);
    
    // Stop recording
    await this.page.locator('[data-testid="stop-recording"]').click();
    
    // Wait for processing
    await expect(this.page.locator('[data-testid="video-processed"]')).toBeVisible({ timeout: 15000 });
  }

  async contributeWord(word: string, english: string, context: string, notes: string, culturalInfo?: string): Promise<void> {
    await this.contributeTab.click();
    await expect(this.wordContributionForm).toBeVisible();

    await this.traditionalInput.fill(word);
    await this.englishInput.fill(english);
    await this.contextInput.fill(context);
    await this.pronunciationNotes.fill(notes);
    
    if (culturalInfo) {
      await this.culturalContext.fill(culturalInfo);
    }

    await this.submitContribution.click();
    await expect(this.page.locator('[data-testid="contribution-success"]')).toBeVisible({ timeout: 10000 });
  }

  async monitorStudentProgress(studentId: string): Promise<any> {
    await this.progressTab.click();
    await expect(this.studentList).toBeVisible();

    await this.page.locator(`[data-testid="student-${studentId}"]`).click();
    await expect(this.progressChart).toBeVisible();

    const progressData = await this.page.evaluate(() => {
      // @ts-ignore
      return window.testAPI?.getCurrentStudentProgress();
    });

    return progressData;
  }

  async syncOfflineData(): Promise<boolean> {
    await this.syncButton.click();
    
    // Wait for sync to complete
    await this.page.waitForFunction(() => {
      const status = document.querySelector('[data-testid="sync-status"]')?.textContent;
      return status === 'Sync completed' || status === 'Already up to date';
    }, { timeout: 30000 });

    const finalStatus = await this.syncStatus.textContent();
    return finalStatus === 'Sync completed' || finalStatus === 'Already up to date';
  }
}

test.describe('Observer Mobile App - Complete Journey', () => {

  test.beforeEach(async ({ page }) => {
    // Configure mobile viewport (iPhone 12 Pro)
    await page.setViewportSize({ width: 390, height: 844 });
    
    // Grant necessary permissions
    await page.context().grantPermissions(['camera', 'microphone', 'geolocation']);
  });

  test('Given a new teacher, when completing the observer onboarding flow, then they can access all teacher features', async ({ page }) => {
    // GIVEN: A new teacher downloading the observer app
    const teacher = TestDataFactory.createObserver({
      role: 'teacher',
      languages: ['zh-TW', 'en'],
      specializations: ['pronunciation', 'conversation', 'cultural_context'],
      location: 'Taipei, Taiwan'
    });

    const observerApp = new ObserverMobileAppPage(page);
    await page.goto('/mobile/observer');

    // WHEN: Completing the onboarding process
    await observerApp.completeOnboarding(teacher);

    // THEN: Teacher can access all observer features
    await expect(observerApp.homeScreen).toBeVisible();
    await expect(observerApp.navigationBar).toBeVisible();
    
    // Verify all navigation tabs are available
    await expect(observerApp.contributeTab).toBeVisible();
    await expect(observerApp.progressTab).toBeVisible();
    await expect(observerApp.settingsTab).toBeVisible();

    // Verify teacher profile is set correctly
    await observerApp.settingsTab.click();
    
    const profileRole = await page.locator('[data-testid="profile-role"]').textContent();
    expect(profileRole).toBe('Teacher');
    
    const profileLanguages = await page.locator('[data-testid="profile-languages"]').textContent();
    expect(profileLanguages).toContain('Traditional Chinese');
    expect(profileLanguages).toContain('English');
  });

  test('Given an invitation code, when teacher scans QR code, then they connect to the correct student', async ({ page }) => {
    // GIVEN: A student has created an invitation for a teacher
    const student = TestDataFactory.createStudent();
    const teacher = TestDataFactory.createObserver({ role: 'teacher' });

    // Create invitation code (simulated)
    const invitationCode = 'TW-TEACH-12345';

    const observerApp = new ObserverMobileAppPage(page);
    await page.goto('/mobile/observer');
    await observerApp.completeOnboarding(teacher);

    // WHEN: Teacher scans the invitation QR code
    await observerApp.scanInvitationCode(invitationCode);

    // THEN: Teacher is connected to the student
    await expect(page.locator('[data-testid="connection-success"]')).toBeVisible();
    
    const connectedStudent = await page.locator('[data-testid="connected-student-name"]').textContent();
    expect(connectedStudent).toBeTruthy();
    
    // Verify teacher can see student's learning preferences
    await observerApp.progressTab.click();
    await expect(observerApp.studentList).toBeVisible();
    
    const studentCard = page.locator('[data-testid="student-card"]').first();
    await expect(studentCard).toBeVisible();
  });

  test('Given a menu or text image, when teacher captures photo, then OCR extracts Chinese words for contribution', async ({ page }) => {
    const teacher = TestDataFactory.createObserver({ role: 'teacher' });
    const observerApp = new ObserverMobileAppPage(page);

    await page.goto('/mobile/observer');
    await observerApp.completeOnboarding(teacher);
    await observerApp.scanInvitationCode('TW-TEACH-67890');

    // WHEN: Teacher captures photo of Chinese text (menu, sign, etc.)
    const detectedWords = await observerApp.captureAndProcessPhoto('Restaurant menu in Taipei');

    // THEN: OCR successfully extracts Chinese words
    expect(detectedWords.length).toBeGreaterThan(0);
    
    // Verify detected words are valid Chinese characters
    for (const word of detectedWords) {
      expect(word).toMatch(/[\u4e00-\u9fff]+/);
    }
    
    // Check that words appear in contribution suggestions
    await observerApp.contributeTab.click();
    
    for (const word of detectedWords.slice(0, 3)) { // Test first 3 words
      const suggestionElement = page.locator(`[data-testid="suggested-word-${word}"]`);
      await expect(suggestionElement).toBeVisible();
    }

    console.log(`📸 OCR detected ${detectedWords.length} words: ${detectedWords.join(', ')}`);
  });

  test('Given a pronunciation demonstration need, when teacher records video, then audio and visual guidance is captured', async ({ page }) => {
    const nativeSpeaker = TestDataFactory.createObserver({
      role: 'native_speaker',
      languages: ['zh-TW'],
      specializations: ['pronunciation'],
      location: 'Kaohsiung, Taiwan'
    });

    const observerApp = new ObserverMobileAppPage(page);
    await page.goto('/mobile/observer');
    await observerApp.completeOnboarding(nativeSpeaker);
    await observerApp.scanInvitationCode('TW-NATIVE-11111');

    const demonstrationWord = '計程車'; // Taiwan-specific word

    // WHEN: Native speaker records pronunciation video
    await observerApp.recordPronunciationVideo(demonstrationWord, 6000);

    // THEN: Video is processed and ready for student consumption
    await expect(page.locator('[data-testid="video-upload-success"]')).toBeVisible();
    
    // Verify video metadata
    const videoData = await page.evaluate(() => {
      // @ts-ignore
      return window.testAPI?.getLatestVideoContribution();
    });

    expect(videoData.word).toBe(demonstrationWord);
    expect(videoData.duration_seconds).toBeGreaterThan(5);
    expect(videoData.has_audio).toBeTruthy();
    expect(videoData.contributor_type).toBe('native_speaker');

    // Verify video appears in contribution history
    await observerApp.contributionHistory.click();
    const videoContribution = page.locator(`[data-testid="video-contrib-${demonstrationWord}"]`);
    await expect(videoContribution).toBeVisible();
  });

  test('Given word contribution workflow, when teacher provides comprehensive word data, then contribution is properly structured', async ({ page }) => {
    const teacher = TestDataFactory.createObserver({
      role: 'teacher',
      specializations: ['pronunciation', 'cultural_context'],
      location: 'Tainan, Taiwan'
    });

    const observerApp = new ObserverMobileAppPage(page);
    await page.goto('/mobile/observer');
    await observerApp.completeOnboarding(teacher);
    await observerApp.scanInvitationCode('TW-TEACH-22222');

    const wordData = {
      traditional: '珍珠奶茶',
      english: 'bubble tea',
      context: 'Popular Taiwan drink invented in the 1980s',
      pronunciation: 'Focus on the "zhu" sound in "珍珠" - it\'s "zu" in Taiwan',
      cultural: 'Bubble tea originated in Taiwan and is now popular worldwide. Different toppings and flavors are available.'
    };

    // WHEN: Teacher provides comprehensive word contribution
    await observerApp.contributeWord(
      wordData.traditional,
      wordData.english,
      wordData.context,
      wordData.pronunciation,
      wordData.cultural
    );

    // THEN: Contribution is properly structured and submitted
    const contributionData = await page.evaluate(() => {
      // @ts-ignore
      return window.testAPI?.getLatestContribution();
    });

    expect(contributionData.word.traditional).toBe(wordData.traditional);
    expect(contributionData.word.english).toContain(wordData.english);
    expect(contributionData.context).toBe(wordData.context);
    expect(contributionData.pronunciation_notes).toBe(wordData.pronunciation);
    expect(contributionData.cultural_context).toBe(wordData.cultural);
    expect(contributionData.contribution_type).toBe('word');
    expect(contributionData.quality_flags).toContain('cultural_context_provided');

    console.log(`✅ Word contribution structured: ${JSON.stringify(contributionData, null, 2)}`);
  });

  test('Given student learning activity, when teacher monitors progress, then real-time updates are displayed', async ({ page }) => {
    const teacher = TestDataFactory.createObserver({ role: 'teacher' });
    const student = TestDataFactory.createStudent();

    const observerApp = new ObserverMobileAppPage(page);
    await page.goto('/mobile/observer');
    await observerApp.completeOnboarding(teacher);
    await observerApp.scanInvitationCode('TW-TEACH-33333');

    // WHEN: Teacher monitors student progress
    const progressData = await observerApp.monitorStudentProgress(student.id);

    // THEN: Real-time progress data is displayed
    expect(progressData).toBeTruthy();
    expect(progressData.total_words_learned).toBeDefined();
    expect(progressData.pronunciation_accuracy_average).toBeDefined();
    expect(progressData.recent_activity).toBeDefined();

    // Verify progress visualization elements
    await expect(observerApp.progressChart).toBeVisible();
    await expect(observerApp.recentActivity).toBeVisible();

    // Check for real-time updates (simulate student activity)
    await page.evaluate(() => {
      // @ts-ignore
      window.testAPI?.simulateStudentActivity({
        type: 'pronunciation_practice',
        word: '你好',
        accuracy: 0.92,
        timestamp: new Date().toISOString()
      });
    });

    // Wait for real-time update
    await page.waitForTimeout(2000);
    
    const updatedActivity = await observerApp.recentActivity.textContent();
    expect(updatedActivity).toContain('你好');
    expect(updatedActivity).toContain('92%');
  });

  test('Given offline usage, when network is unavailable, then app functions with local storage and syncs when reconnected', async ({ page }) => {
    const teacher = TestDataFactory.createObserver({ role: 'teacher' });
    const observerApp = new ObserverMobileAppPage(page);

    await page.goto('/mobile/observer');
    await observerApp.completeOnboarding(teacher);
    await observerApp.scanInvitationCode('TW-TEACH-44444');

    // WHEN: Network becomes unavailable
    await page.context().setOffline(true);
    await expect(observerApp.offlineIndicator).toBeVisible({ timeout: 5000 });

    // Create offline contributions
    const offlineContributions = [
      { word: '夜市', english: 'night market', context: 'Popular in Taiwan' },
      { word: '便當', english: 'lunch box', context: 'Taiwan style bento' },
      { word: '小吃', english: 'snack', context: 'Taiwan street food' }
    ];

    for (const contrib of offlineContributions) {
      await observerApp.contributeWord(
        contrib.word,
        contrib.english,
        contrib.context,
        'Taiwan pronunciation guide'
      );

      // Verify offline storage
      await expect(page.locator('[data-testid="stored-offline"]')).toBeVisible();
    }

    // THEN: Data is stored locally
    const offlineCount = await page.locator('[data-testid="offline-pending-count"]').textContent();
    expect(parseInt(offlineCount || '0')).toBe(offlineContributions.length);

    // WHEN: Network is restored
    await page.context().setOffline(false);
    await page.waitForTimeout(1000); // Wait for connection detection

    // Sync offline data
    const syncSuccess = await observerApp.syncOfflineData();

    // THEN: All offline data is synced successfully
    expect(syncSuccess).toBeTruthy();
    
    const remainingOffline = await page.locator('[data-testid="offline-pending-count"]').textContent();
    expect(parseInt(remainingOffline || '0')).toBe(0);

    // Verify contributions appear in history
    await observerApp.contributionHistory.click();
    for (const contrib of offlineContributions) {
      const contributionElement = page.locator(`[data-testid="contrib-${contrib.word}"]`);
      await expect(contributionElement).toBeVisible();
    }
  });

  test('Given cross-platform usage, when teacher switches devices, then data synchronizes seamlessly', async ({ page, context }) => {
    const teacher = TestDataFactory.createObserver({ role: 'teacher' });
    const observerApp1 = new ObserverMobileAppPage(page);

    // Device 1: Initial setup and contribution
    await page.goto('/mobile/observer');
    await observerApp1.completeOnboarding(teacher);
    await observerApp1.scanInvitationCode('TW-TEACH-55555');

    await observerApp1.contributeWord(
      '芒果冰',
      'mango shaved ice',
      'Popular Taiwan dessert',
      'Emphasize the rising tone in "芒"'
    );

    // Force sync
    await observerApp1.syncOfflineData();

    // Device 2: New device/browser session
    const page2 = await context.newPage();
    await page2.setViewportSize({ width: 390, height: 844 });
    const observerApp2 = new ObserverMobileAppPage(page2);

    await page2.goto('/mobile/observer');

    // Login with same account (simplified - in reality would use proper auth)
    await page2.evaluate((teacherData) => {
      // @ts-ignore
      window.testAPI?.loginAs(teacherData);
    }, teacher);

    // THEN: Data appears on second device
    await observerApp2.contributionHistory.click();
    const syncedContribution = page2.locator('[data-testid="contrib-芒果冰"]');
    await expect(syncedContribution).toBeVisible();

    // Make contribution on second device
    await observerApp2.contributeWord(
      '鹽酥雞',
      'Taiwanese popcorn chicken',
      'Popular night market snack',
      'Focus on the saltiness meaning'
    );

    // Verify it syncs back to first device
    await observerApp2.syncOfflineData();
    await page.reload();
    
    await observerApp1.contributionHistory.click();
    const syncedBack = page.locator('[data-testid="contrib-鹽酥雞"]');
    await expect(syncedBack).toBeVisible();

    await page2.close();
  });

});

test.describe('Observer Mobile App - Advanced Features', () => {

  test('Given regional dialect contribution, when native speaker provides local pronunciation, then dialectal variation is captured', async ({ page }) => {
    const nativeSpeaker = TestDataFactory.createObserver({
      role: 'native_speaker',
      languages: ['zh-TW'],
      specializations: ['regional_dialects'],
      location: 'Tainan, Taiwan'
    });

    const observerApp = new ObserverMobileAppPage(page);
    await page.goto('/mobile/observer');
    await observerApp.completeOnboarding(nativeSpeaker);
    await observerApp.scanInvitationCode('TW-DIALECT-666');

    // Contribute word with regional pronunciation variation
    await observerApp.contributeTab.click();
    
    await observerApp.traditionalInput.fill('阿嬤');
    await observerApp.englishInput.fill('grandma');
    await observerApp.contextInput.fill('Southern Taiwan family term');
    await observerApp.pronunciationNotes.fill('Pronounced "a-ma" in Tainan, different from standard "nǎi nai"');
    
    // Mark as dialectal variation
    await page.locator('[data-testid="dialectal-variation"]').check();
    await page.locator('[data-testid="dialect-region"]').selectOption('tainan');
    
    await observerApp.submitContribution.click();

    // Verify dialectal metadata is captured
    const contributionData = await page.evaluate(() => {
      // @ts-ignore
      return window.testAPI?.getLatestContribution();
    });

    expect(contributionData.dialectal_info).toBeTruthy();
    expect(contributionData.dialectal_info.region).toBe('tainan');
    expect(contributionData.quality_flags).toContain('regional_dialect');
  });

  test('Given accessibility needs, when using voice navigation, then mobile app supports voice commands', async ({ page }) => {
    const teacher = TestDataFactory.createObserver({ role: 'teacher' });
    const observerApp = new ObserverMobileAppPage(page);

    await page.goto('/mobile/observer');
    await page.context().grantPermissions(['microphone']);

    // Enable accessibility mode
    await page.locator('[data-testid="accessibility-settings"]').click();
    await page.locator('[data-testid="voice-navigation"]').check();

    await observerApp.completeOnboarding(teacher);

    // Test voice navigation commands
    const voiceCommands = [
      'go to contribute',
      'add new word',
      'go to progress',
      'view settings'
    ];

    for (const command of voiceCommands) {
      await page.evaluate((cmd) => {
        // @ts-ignore
        window.testAPI?.simulateVoiceCommand(cmd);
      }, command);

      await page.waitForTimeout(1000);

      // Verify appropriate screen is displayed
      if (command.includes('contribute')) {
        await expect(observerApp.wordContributionForm).toBeVisible();
      } else if (command.includes('progress')) {
        await expect(observerApp.progressChart).toBeVisible();
      }
    }
  });

});

test.describe('Observer Mobile App - Error Handling and Edge Cases', () => {

  test('Given poor network conditions, when uploading media, then app handles timeouts gracefully', async ({ page }) => {
    const teacher = TestDataFactory.createObserver({ role: 'teacher' });
    const observerApp = new ObserverMobileAppPage(page);

    await page.goto('/mobile/observer');
    await observerApp.completeOnboarding(teacher);
    await observerApp.scanInvitationCode('TW-TEACH-77777');

    // Simulate poor network conditions
    await page.route('**/api/media/upload', async route => {
      await page.waitForTimeout(5000); // Simulate slow upload
      await route.continue();
    });

    // Attempt to capture and upload photo
    await observerApp.captureAndProcessPhoto('Test image with slow upload');

    // Verify loading states and retry mechanisms
    await expect(page.locator('[data-testid="upload-progress"]')).toBeVisible();
    await expect(page.locator('[data-testid="upload-loading"]')).toBeVisible();

    // Should eventually either succeed or offer retry
    await page.waitForSelector('[data-testid="upload-success"], [data-testid="upload-retry"]', { timeout: 30000 });

    const uploadResult = await page.locator('[data-testid="upload-success"]').isVisible();
    const retryOption = await page.locator('[data-testid="upload-retry"]').isVisible();

    expect(uploadResult || retryOption).toBeTruthy();
  });

  test('Given storage limitations, when device runs low on space, then app manages storage efficiently', async ({ page }) => {
    const teacher = TestDataFactory.createObserver({ role: 'teacher' });
    const observerApp = new ObserverMobileAppPage(page);

    await page.goto('/mobile/observer');
    await observerApp.completeOnboarding(teacher);

    // Simulate low storage condition
    await page.evaluate(() => {
      // @ts-ignore
      window.testAPI?.simulateLowStorage(50); // 50MB available
    });

    // Attempt multiple media captures
    for (let i = 0; i < 5; i++) {
      await observerApp.captureAndProcessPhoto(`Test image ${i + 1}`);
      
      // Check for storage management
      const storageWarning = await page.locator('[data-testid="storage-warning"]').isVisible();
      
      if (storageWarning) {
        // App should offer cleanup options
        await expect(page.locator('[data-testid="cleanup-suggestions"]')).toBeVisible();
        break;
      }
    }

    // Verify storage management features
    const availableStorage = await page.evaluate(() => {
      // @ts-ignore
      return window.testAPI?.getAvailableStorage();
    });

    expect(availableStorage).toBeLessThan(100); // Storage management triggered
  });

});