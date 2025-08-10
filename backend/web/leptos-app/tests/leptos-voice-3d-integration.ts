import { test, expect, Page } from '@playwright/test';
import { BasePage } from '../../../../tests/utils/page-objects/base-page';
import { TestDataFactory } from '../../../../tests/utils/helpers/test-data-factory';
import { VoiceTestingFramework } from '../../../../tests/utils/helpers/voice-testing-framework';

/**
 * Leptos Web App E2E Tests for Taiwan Garden
 * 
 * These tests validate the Leptos-based web application:
 * - Server-side rendering (SSR) with hydration
 * - Voice control integration with 3D visualization
 * - Real-time reactivity and state management
 * - WebAssembly performance optimization
 * - Progressive Web App (PWA) features
 * - Cross-browser WebGL compatibility
 * - Accessibility with screen readers
 * - Mobile-responsive design
 * - WebSocket real-time updates
 * - Service worker caching
 * 
 * Focuses on Leptos-specific features and SSR/hydration patterns
 */

class LeptosLearningPage extends BasePage {
  constructor(page: Page) {
    super(page, '/app');
  }

  // Leptos-specific elements
  get hydrationStatus() { return this.page.locator('[data-leptos-hydrated]'); }
  get ssrContent() { return this.page.locator('[data-ssr-rendered]'); }
  get reactiveCounter() { return this.page.locator('[data-testid="reactive-counter"]'); }
  get serverFunction() { return this.page.locator('[data-testid="server-function-result"]'); }

  // Learning components
  get learningSession() { return this.page.locator('[data-testid="learning-session"]'); }
  get wordDisplay() { return this.page.locator('[data-testid="current-word"]'); }
  get pronunciationButton() { return this.page.locator('[data-testid="pronunciation-practice"]'); }
  get voiceVisualization() { return this.page.locator('[data-testid="voice-waveform"]'); }

  // 3D visualization (WebGL)
  get gardenCanvas() { return this.page.locator('canvas[data-testid="3d-garden"]'); }
  get treeGrowthAnimation() { return this.page.locator('[data-testid="tree-growth"]'); }
  get particleSystem() { return this.page.locator('[data-testid="particle-effects"]'); }
  get renderingStats() { return this.page.locator('[data-testid="rendering-stats"]'); }

  // Reactive UI elements
  get progressBar() { return this.page.locator('[data-testid="progress-bar"]'); }
  get accuracyMeter() { return this.page.locator('[data-testid="accuracy-meter"]'); }
  get sessionTimer() { return this.page.locator('[data-testid="session-timer"]'); }
  get streakCounter() { return this.page.locator('[data-testid="streak-counter"]'); }

  // PWA elements
  get installPrompt() { return this.page.locator('[data-testid="install-pwa"]'); }
  get offlineIndicator() { return this.page.locator('[data-testid="offline-mode"]'); }
  get updateAvailable() { return this.page.locator('[data-testid="update-available"]'); }

  async waitForLeptosHydration(): Promise<void> {
    // Wait for Leptos hydration to complete
    await this.page.waitForFunction(() => {
      return document.body.hasAttribute('data-leptos-hydrated');
    }, { timeout: 10000 });

    // Verify reactive elements are working
    await expect(this.hydrationStatus).toHaveAttribute('data-leptos-hydrated', 'true');
  }

  async testServerSideRendering(): Promise<boolean> {
    // Check if content was rendered server-side
    const ssrRendered = await this.page.evaluate(() => {
      // Check if content exists before JS hydration
      const ssrMarkers = document.querySelectorAll('[data-ssr-rendered]');
      return ssrMarkers.length > 0;
    });

    return ssrRendered;
  }

  async testReactivity(): Promise<void> {
    // Test Leptos reactive signals
    await this.reactiveCounter.click();
    const initialCount = await this.reactiveCounter.textContent();
    
    await this.reactiveCounter.click();
    await this.page.waitForFunction((prev) => {
      const current = document.querySelector('[data-testid="reactive-counter"]')?.textContent;
      return current !== prev;
    }, initialCount);

    const newCount = await this.reactiveCounter.textContent();
    expect(parseInt(newCount || '0')).toBeGreaterThan(parseInt(initialCount || '0'));
  }

  async triggerServerFunction(action: string): Promise<any> {
    // Test Leptos server functions
    await this.page.locator(`[data-testid="server-action-${action}"]`).click();
    
    // Wait for server function result
    await this.page.waitForSelector('[data-testid="server-function-result"]', { timeout: 5000 });
    
    const result = await this.serverFunction.textContent();
    return JSON.parse(result || '{}');
  }

  async testWebGLPerformance(): Promise<{ fps: number; drawCalls: number; memory: number }> {
    await expect(this.gardenCanvas).toBeVisible();
    
    const performance = await this.page.evaluate(() => {
      return new Promise<{ fps: number; drawCalls: number; memory: number }>((resolve) => {
        let frameCount = 0;
        const startTime = performance.now();
        
        function measurePerformance() {
          frameCount++;
          
          if (frameCount >= 60) { // Measure 60 frames
            const endTime = performance.now();
            const fps = (frameCount * 1000) / (endTime - startTime);
            
            // Get WebGL stats (simplified)
            const canvas = document.querySelector('canvas[data-testid="3d-garden"]') as HTMLCanvasElement;
            const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
            
            resolve({
              fps,
              drawCalls: 0, // Would need WebGL instrumentation
              memory: (performance as any).memory?.usedJSHeapSize || 0
            });
            return;
          }
          
          requestAnimationFrame(measurePerformance);
        }
        
        requestAnimationFrame(measurePerformance);
      });
    });
    
    return performance;
  }
}

class LeptosObserverPage extends BasePage {
  constructor(page: Page) {
    super(page, '/observer');
  }

  // Observer portal elements
  get studentList() { return this.page.locator('[data-testid="student-list"]'); }
  get contributionForm() { return this.page.locator('[data-testid="contribution-form"]'); }
  get progressDashboard() { return this.page.locator('[data-testid="progress-dashboard"]'); }
  get realTimeUpdates() { return this.page.locator('[data-testid="real-time-updates"]'); }

  // WebSocket connection
  get connectionStatus() { return this.page.locator('[data-testid="websocket-status"]'); }
  get liveNotifications() { return this.page.locator('[data-testid="live-notifications"]'); }

  async connectWebSocket(): Promise<void> {
    await expect(this.connectionStatus).toHaveText('Connected');
  }

  async submitContribution(word: string, translation: string): Promise<void> {
    await this.contributionForm.locator('[data-testid="word-input"]').fill(word);
    await this.contributionForm.locator('[data-testid="translation-input"]').fill(translation);
    await this.contributionForm.locator('[data-testid="submit-contribution"]').click();

    // Wait for real-time update
    await expect(this.liveNotifications).toContainText('Contribution submitted');
  }
}

test.describe('Leptos SSR and Hydration', () => {

  test('Given server-side rendering, when page loads, then content is available before hydration and becomes interactive after', async ({ page }) => {
    const leptosPage = new LeptosLearningPage(page);
    
    // GIVEN: Navigate to Leptos app
    await page.goto('/app');
    
    // WHEN: Page loads with SSR content
    const ssrRendered = await leptosPage.testServerSideRendering();
    expect(ssrRendered).toBeTruthy();

    // Content should be visible immediately (SSR)
    await expect(leptosPage.learningSession).toBeVisible();
    
    // THEN: Hydration completes and app becomes interactive
    await leptosPage.waitForLeptosHydration();
    
    // Test interactivity after hydration
    await leptosPage.testReactivity();
    
    await leptosPage.captureStep('then-leptos-hydration-complete');
  });

  test('Given Leptos reactive signals, when state changes occur, then UI updates reactively without full re-renders', async ({ page }) => {
    const leptosPage = new LeptosLearningPage(page);
    await leptosPage.goto();
    await leptosPage.waitForLeptosHydration();

    // GIVEN: Initial reactive state
    const initialProgress = await leptosPage.progressBar.getAttribute('data-progress');
    const initialAccuracy = await leptosPage.accuracyMeter.textContent();

    // WHEN: Pronunciation practice triggers state changes
    await leptosPage.pronunciationButton.click();
    await leptosPage.enableVoiceControl();

    // Simulate successful pronunciation
    await leptosPage.simulateVoiceInput('你好', 0.92);

    // THEN: Reactive signals update UI elements
    await leptosPage.page.waitForFunction((prevProgress) => {
      const current = document.querySelector('[data-testid="progress-bar"]')?.getAttribute('data-progress');
      return current !== prevProgress;
    }, initialProgress);

    const newProgress = await leptosPage.progressBar.getAttribute('data-progress');
    const newAccuracy = await leptosPage.accuracyMeter.textContent();

    expect(parseFloat(newProgress || '0')).toBeGreaterThan(parseFloat(initialProgress || '0'));
    expect(parseFloat(newAccuracy || '0')).toBeGreaterThanOrEqual(0.92);

    await leptosPage.captureStep('then-reactive-ui-updates');
  });

  test('Given Leptos server functions, when client needs server data, then server functions execute and return data seamlessly', async ({ page }) => {
    const leptosPage = new LeptosLearningPage(page);
    await leptosPage.goto();
    await leptosPage.waitForLeptosHydration();

    // WHEN: Triggering server function for new learning session
    const sessionData = await leptosPage.triggerServerFunction('new-session');

    // THEN: Server function returns structured learning data
    expect(sessionData.words).toBeDefined();
    expect(sessionData.session_id).toBeDefined();
    expect(sessionData.estimated_duration).toBeGreaterThan(0);

    // Verify data appears in UI
    await expect(leptosPage.wordDisplay).toBeVisible();
    const currentWord = await leptosPage.wordDisplay.textContent();
    
    const wordExists = sessionData.words.some((w: any) => w.traditional === currentWord);
    expect(wordExists).toBeTruthy();

    await leptosPage.captureStep('then-server-function-data-displayed');
  });

});

test.describe('Voice Control and 3D Visualization Integration', () => {

  test('Given voice control and 3D garden, when practicing pronunciation, then 3D elements respond to voice accuracy in real-time', async ({ page }) => {
    const leptosPage = new LeptosLearningPage(page);
    const voiceFramework = new VoiceTestingFramework(page);

    await leptosPage.goto();
    await leptosPage.waitForLeptosHydration();
    await voiceFramework.initialize();
    
    // Wait for 3D garden to load
    await expect(leptosPage.gardenCanvas).toBeVisible();
    await leptosPage.validate3DRendering();

    const initialGardenState = await page.evaluate(() => {
      // @ts-ignore
      return window.garden3D?.getState();
    });

    // WHEN: High accuracy pronunciation
    const highAccuracyInput = voiceFramework.createTaiwanVoiceInput('你好', 0.95);
    await voiceFramework.simulateVoiceInput(highAccuracyInput);

    // THEN: 3D garden responds with growth and particles
    await expect(leptosPage.treeGrowthAnimation).toBeVisible();
    await expect(leptosPage.particleSystem).toBeVisible();

    const updatedGardenState = await page.evaluate(() => {
      // @ts-ignore
      return window.garden3D?.getState();
    });

    expect(updatedGardenState.tree_height).toBeGreaterThan(initialGardenState.tree_height);
    expect(updatedGardenState.active_particles).toBeGreaterThan(0);

    // Test low accuracy response
    const lowAccuracyInput = voiceFramework.createTaiwanVoiceInput('知道', 0.55);
    await voiceFramework.simulateVoiceInput(lowAccuracyInput);

    // Should not trigger significant growth
    await page.waitForTimeout(1000);
    const lowAccuracyState = await page.evaluate(() => {
      // @ts-ignore
      return window.garden3D?.getState();
    });

    // Tree height should not increase much
    expect(lowAccuracyState.tree_height).toBeLessThanOrEqual(updatedGardenState.tree_height + 0.1);

    await leptosPage.captureStep('then-3d-garden-responds-to-voice-accuracy', { fullPage: true });
  });

  test('Given WebGL rendering, when garden visualization runs, then maintains 60+ FPS performance on web browsers', async ({ page }) => {
    const leptosPage = new LeptosLearningPage(page);
    await leptosPage.goto();
    await leptosPage.waitForLeptosHydration();

    // Load complex garden state for stress testing
    const complexGardenState = TestDataFactory.create3DGardenState(8);
    await page.evaluate((gardenState) => {
      // @ts-ignore
      window.garden3D?.loadState(gardenState);
    }, complexGardenState);

    // WHEN: Measuring WebGL performance
    const performance = await leptosPage.testWebGLPerformance();

    // THEN: Performance meets web standards (60+ FPS for web)
    expect(performance.fps).toBeGreaterThanOrEqual(55); // Web target is 60 FPS with tolerance
    expect(performance.memory).toBeLessThan(300 * 1024 * 1024); // 300MB memory limit for web

    // Verify WebGL features are working
    const webglInfo = await page.evaluate(() => {
      const canvas = document.querySelector('canvas[data-testid="3d-garden"]') as HTMLCanvasElement;
      const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
      
      if (!gl) return null;
      
      return {
        version: gl.getParameter(gl.VERSION),
        vendor: gl.getParameter(gl.VENDOR),
        renderer: gl.getParameter(gl.RENDERER),
        maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
        extensions: gl.getSupportedExtensions()?.length || 0
      };
    });

    expect(webglInfo).toBeTruthy();
    expect(webglInfo.extensions).toBeGreaterThan(10); // Good WebGL support

    await leptosPage.captureStep('then-webgl-performance-validated');
  });

  test('Given voice waveform visualization, when speaking, then real-time audio visualization appears', async ({ page }) => {
    const leptosPage = new LeptosLearningPage(page);
    const voiceFramework = new VoiceTestingFramework(page);

    await leptosPage.goto();
    await leptosPage.waitForLeptosHydration();
    await voiceFramework.initialize();

    // Enable voice visualization
    await expect(leptosPage.voiceVisualization).toBeVisible();

    // WHEN: Voice input is provided
    const voiceInput = voiceFramework.createTaiwanVoiceInput('謝謝', 0.88);
    await voiceFramework.simulateVoiceInput(voiceInput);

    // THEN: Waveform visualization shows activity
    const waveformActive = await page.evaluate(() => {
      const waveform = document.querySelector('[data-testid="voice-waveform"]');
      return waveform?.classList.contains('active');
    });

    expect(waveformActive).toBeTruthy();

    // Check waveform animation
    const waveformData = await page.evaluate(() => {
      // @ts-ignore
      return window.voiceVisualizer?.getCurrentWaveform();
    });

    expect(waveformData).toBeTruthy();
    expect(waveformData.amplitude).toBeGreaterThan(0);
  });

});

test.describe('Progressive Web App (PWA) Features', () => {

  test('Given PWA capabilities, when using offline, then app functions with cached resources', async ({ page }) => {
    const leptosPage = new LeptosLearningPage(page);
    
    // GIVEN: App loaded and service worker registered
    await leptosPage.goto();
    await leptosPage.waitForLeptosHydration();

    // Wait for service worker registration
    await page.waitForFunction(() => {
      return 'serviceWorker' in navigator && navigator.serviceWorker.ready;
    });

    // WHEN: Going offline
    await page.context().setOffline(true);
    
    // App should show offline indicator
    await expect(leptosPage.offlineIndicator).toBeVisible({ timeout: 5000 });

    // THEN: Core functionality still works offline
    await leptosPage.reactiveCounter.click();
    const counterWorked = await page.evaluate(() => {
      const counter = document.querySelector('[data-testid="reactive-counter"]');
      return counter?.textContent !== '0';
    });

    expect(counterWorked).toBeTruthy();

    // Test cached 3D assets
    await expect(leptosPage.gardenCanvas).toBeVisible();

    // Restore online
    await page.context().setOffline(false);
    await leptosPage.page.waitForTimeout(1000);
    
    // Offline indicator should disappear
    await expect(leptosPage.offlineIndicator).not.toBeVisible();
  });

  test('Given installable PWA, when install criteria are met, then install prompt appears', async ({ page }) => {
    const leptosPage = new LeptosLearningPage(page);
    
    // Navigate multiple times to simulate engagement
    await leptosPage.goto();
    await leptosPage.waitForLeptosHydration();
    
    await page.reload();
    await leptosPage.waitForLeptosHydration();
    
    // Simulate PWA install criteria being met
    await page.evaluate(() => {
      // @ts-ignore
      window.dispatchEvent(new Event('beforeinstallprompt'));
    });

    // Install prompt should appear
    await expect(leptosPage.installPrompt).toBeVisible({ timeout: 3000 });
  });

  test('Given app updates, when new version is available, then update notification appears', async ({ page }) => {
    const leptosPage = new LeptosLearningPage(page);
    await leptosPage.goto();
    await leptosPage.waitForLeptosHydration();

    // Simulate service worker update
    await page.evaluate(() => {
      // @ts-ignore
      window.dispatchEvent(new CustomEvent('sw-update-available'));
    });

    await expect(leptosPage.updateAvailable).toBeVisible();
    
    // Test update action
    await leptosPage.updateAvailable.click();
    
    // Should trigger page reload for update
    await page.waitForLoadState('networkidle');
    await leptosPage.waitForLeptosHydration();
  });

});

test.describe('Observer Portal WebSocket Integration', () => {

  test('Given observer portal, when student activity occurs, then real-time updates appear via WebSocket', async ({ page, context }) => {
    const observerPage = new LeptosObserverPage(page);
    
    // Observer session
    await observerPage.goto();
    await observerPage.waitForLeptosHydration();
    await observerPage.connectWebSocket();

    // Student session in separate context
    const studentContext = await context.browser()?.newContext() || context;
    const studentPage = await studentContext.newPage();
    const studentLearning = new LeptosLearningPage(studentPage);
    
    await studentLearning.goto();
    await studentLearning.waitForLeptosHydration();

    // WHEN: Student practices pronunciation
    const voiceFramework = new VoiceTestingFramework(studentPage);
    await voiceFramework.initialize();
    
    const practiceInput = voiceFramework.createTaiwanVoiceInput('是', 0.89);
    await voiceFramework.simulateVoiceInput(practiceInput);

    // THEN: Observer sees real-time update
    await expect(observerPage.realTimeUpdates).toContainText('pronunciation practice');
    await expect(observerPage.realTimeUpdates).toContainText('89%');

    // Verify live notification
    await expect(observerPage.liveNotifications).toBeVisible();
    const notificationText = await observerPage.liveNotifications.textContent();
    expect(notificationText).toContain('Student practiced');

    await studentPage.close();
  });

  test('Given observer contributions, when submitting via portal, then updates sync to student in real-time', async ({ page, context }) => {
    const observerPage = new LeptosObserverPage(page);
    await observerPage.goto();
    await observerPage.waitForLeptosHydration();
    await observerPage.connectWebSocket();

    // Student session
    const studentPage = await context.newPage();
    const studentLearning = new LeptosLearningPage(studentPage);
    await studentLearning.goto();
    await studentLearning.waitForLeptosHydration();

    // WHEN: Observer submits word contribution
    await observerPage.submitContribution('夜市', 'night market');

    // THEN: Student sees new vocabulary immediately
    await studentPage.waitForSelector('[data-testid="new-vocabulary-notification"]', { timeout: 10000 });
    
    const newVocabNotification = studentPage.locator('[data-testid="new-vocabulary-notification"]');
    await expect(newVocabNotification).toContainText('夜市');
    await expect(newVocabNotification).toContainText('night market');

    await studentPage.close();
  });

});

test.describe('Cross-Browser WebGL Compatibility', () => {

  test('Given different browsers, when loading 3D garden, then WebGL works consistently across browsers', async ({ page, browserName }) => {
    const leptosPage = new LeptosLearningPage(page);
    await leptosPage.goto();
    await leptosPage.waitForLeptosHydration();

    console.log(`🌐 Testing WebGL in ${browserName}`);

    // Test WebGL initialization
    await expect(leptosPage.gardenCanvas).toBeVisible();
    await leptosPage.validate3DRendering();

    // Browser-specific WebGL features
    const webglCapabilities = await page.evaluate(() => {
      const canvas = document.querySelector('canvas[data-testid="3d-garden"]') as HTMLCanvasElement;
      const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
      
      if (!gl) return { supported: false };
      
      return {
        supported: true,
        version: gl.getParameter(gl.VERSION),
        webgl2: !!canvas?.getContext('webgl2'),
        instancedArrays: !!gl.getExtension('ANGLE_instanced_arrays'),
        vertexArrayObject: !!gl.getExtension('OES_vertex_array_object'),
        textureFloat: !!gl.getExtension('OES_texture_float'),
        depthTexture: !!gl.getExtension('WEBGL_depth_texture')
      };
    });

    expect(webglCapabilities.supported).toBeTruthy();
    
    // Test rendering performance per browser
    const performance = await leptosPage.testWebGLPerformance();
    
    // Browser-specific performance expectations
    const expectedMinFPS = browserName === 'chromium' ? 55 : 
                          browserName === 'firefox' ? 50 : 45; // Safari typically slower
    
    expect(performance.fps).toBeGreaterThanOrEqual(expectedMinFPS);
    
    console.log(`✅ ${browserName}: ${performance.fps.toFixed(1)} FPS, WebGL2: ${webglCapabilities.webgl2}`);
  });

});

test.describe('Mobile Responsive Design', () => {

  test('Given mobile viewport, when using touch interactions, then voice controls and 3D garden adapt appropriately', async ({ page }) => {
    // GIVEN: Mobile viewport (iPhone 12 Pro)
    await page.setViewportSize({ width: 390, height: 844 });
    
    const leptosPage = new LeptosLearningPage(page);
    await leptosPage.goto();
    await leptosPage.waitForLeptosHydration();

    // Validate mobile layout
    await leptosPage.validateResponsiveDesign();

    // WHEN: Using touch interactions
    await leptosPage.gardenCanvas.tap();
    
    // Mobile-optimized voice controls should appear
    const mobileVoiceButton = page.locator('[data-testid="mobile-voice-button"]');
    await expect(mobileVoiceButton).toBeVisible();

    // Test touch gesture for pronunciation
    await mobileVoiceButton.tap();
    await page.context().grantPermissions(['microphone']);

    // Verify mobile voice UI
    const mobileVoiceUI = page.locator('[data-testid="mobile-voice-ui"]');
    await expect(mobileVoiceUI).toBeVisible();

    // Test 3D garden mobile optimization
    const mobileGardenControls = page.locator('[data-testid="mobile-garden-controls"]');
    await expect(mobileGardenControls).toBeVisible();

    await leptosPage.captureStep('then-mobile-responsive-layout', { fullPage: true });
  });

});

test.describe('Accessibility with Screen Readers', () => {

  test('Given screen reader usage, when navigating Leptos app, then ARIA labels and semantic HTML provide proper accessibility', async ({ page }) => {
    const leptosPage = new LeptosLearningPage(page);
    await leptosPage.goto();
    await leptosPage.waitForLeptosHydration();

    // Comprehensive accessibility validation
    await leptosPage.validateAccessibility();

    // Test keyboard navigation of reactive elements
    await page.keyboard.press('Tab');
    await expect(leptosPage.pronunciationButton).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(leptosPage.gardenCanvas).toBeFocused();

    // Test ARIA live regions for voice feedback
    const voiceFramework = new VoiceTestingFramework(page);
    await voiceFramework.initialize();

    const voiceInput = voiceFramework.createTaiwanVoiceInput('早安', 0.91);
    await voiceFramework.simulateVoiceInput(voiceInput);

    // Check for screen reader announcements
    const ariaLiveRegion = page.locator('[aria-live="polite"]');
    await expect(ariaLiveRegion).toContainText('91%');

    // Test 3D garden accessibility
    const canvasDescription = await leptosPage.gardenCanvas.getAttribute('aria-label');
    expect(canvasDescription).toContain('3D garden visualization');

    // Alternative text descriptions for 3D content
    const gardenDescription = page.locator('[data-testid="garden-text-description"]');
    await expect(gardenDescription).toBeVisible();
  });

});