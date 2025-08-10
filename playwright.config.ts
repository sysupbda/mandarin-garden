import { defineConfig, devices } from '@playwright/test';

/**
 * Taiwan Garden E2E Test Configuration
 * 
 * This configuration sets up Playwright for comprehensive end-to-end testing
 * across all seven services of the Taiwan Mandarin learning system.
 * 
 * Features:
 * - BDD-style testing with Cucumber syntax
 * - Voice control testing capabilities
 * - Performance monitoring for 120 FPS requirements
 * - Cross-device synchronization testing
 * - Taiwan Mandarin specific pronunciation tests
 * - ADHD-optimized learning flow validation
 */

export default defineConfig({
  testDir: './tests/e2e',
  
  /* Run tests in files in parallel */
  fullyParallel: true,
  
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : undefined,

  /* Reporter configuration for BDD-style output */
  reporter: [
    ['html', { outputFolder: 'test-results/html-report' }],
    ['json', { outputFile: 'test-results/test-results.json' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
    ['allure-playwright', { detail: true, outputFolder: 'test-results/allure-results' }],
    // Custom BDD reporter for Cucumber-style output
    ['./tests/reporters/bdd-reporter.ts'],
    // Performance monitoring reporter
    ['./tests/reporters/performance-reporter.ts']
  ],

  /* Shared settings for all the projects below */
  use: {
    /* Base URL for Taiwan Garden services */
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    
    /* Collect trace when retrying the failed test */
    trace: 'on-first-retry',
    
    /* Record video for failed tests */
    video: 'retain-on-failure',
    
    /* Take screenshot on failure */
    screenshot: 'only-on-failure',
    
    /* Global test timeout */
    actionTimeout: 10000,
    
    /* Navigation timeout for page loads */
    navigationTimeout: 30000,
    
    /* Viewport size for consistent testing */
    viewport: { width: 1280, height: 720 },
    
    /* User agent for consistent behavior */
    userAgent: 'TaiwanGarden-E2E-Tests',
    
    /* Permissions for voice testing */
    permissions: ['microphone', 'camera'],
    
    /* Context options for cross-origin testing */
    contextOptions: {
      permissions: ['microphone', 'camera'],
      recordVideo: {
        mode: 'retain-on-failure',
        size: { width: 1280, height: 720 }
      }
    }
  },

  /* Configure projects for major browsers and devices */
  projects: [
    {
      name: 'setup',
      testMatch: /.*\.setup\.ts/,
      teardown: 'cleanup',
    },
    
    {
      name: 'cleanup',
      testMatch: /.*\.teardown\.ts/,
    },

    // Desktop browsers for web app testing
    {
      name: 'chromium-desktop',
      use: { 
        ...devices['Desktop Chrome'],
        // Use Guix-specific Chromium path
        launchOptions: {
          executablePath: '/home/flame/.guix-profile/bin/chromium'
        }
      },
      dependencies: ['setup'],
    },

    {
      name: 'firefox-desktop',
      use: { ...devices['Desktop Firefox'] },
      dependencies: ['setup'],
    },

    {
      name: 'webkit-desktop',
      use: { ...devices['Desktop Safari'] },
      dependencies: ['setup'],
    },

    // Mobile devices for responsive testing
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 5'] },
      dependencies: ['setup'],
    },

    {
      name: 'mobile-safari',
      use: { ...devices['iPhone 12'] },
      dependencies: ['setup'],
    },

    // Tablet devices (primary target: iPad Pro)
    {
      name: 'tablet-safari',
      use: { 
        ...devices['iPad Pro'],
        viewport: { width: 1024, height: 1366 }, // iPad Pro 12.9"
      },
      dependencies: ['setup'],
    },

    // High-DPI displays for 3D visualization testing
    {
      name: 'high-dpi',
      use: {
        ...devices['Desktop Chrome'],
        deviceScaleFactor: 2,
        viewport: { width: 1920, height: 1080 },
        launchOptions: {
          executablePath: '/home/flame/.guix-profile/bin/chromium',
          args: ['--force-device-scale-factor=2']
        }
      },
      dependencies: ['setup'],
    },

    // Performance testing project
    {
      name: 'performance',
      testMatch: /.*\.performance\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          executablePath: '/home/flame/.guix-profile/bin/chromium',
          args: [
            '--enable-gpu',
            '--disable-web-security',
            '--allow-running-insecure-content',
            '--disable-features=TranslateUI',
            '--no-sandbox'
          ]
        }
      },
      dependencies: ['setup'],
    },

    // Voice control testing project
    {
      name: 'voice-control',
      testMatch: /.*\.voice\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        permissions: ['microphone'],
        launchOptions: {
          executablePath: '/home/flame/.guix-profile/bin/chromium',
          args: [
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
            '--allow-file-access-from-files',
            '--disable-web-security'
          ]
        }
      },
      dependencies: ['setup'],
    },

    // Security testing project
    {
      name: 'security',
      testMatch: /.*\.security\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          executablePath: '/home/flame/.guix-profile/bin/chromium'
        }
      },
      dependencies: ['setup'],
    },

    // Cross-device synchronization testing
    {
      name: 'sync-device-1',
      testMatch: /.*\.sync\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'tests/storage-states/device-1.json',
        launchOptions: {
          executablePath: '/home/flame/.guix-profile/bin/chromium'
        }
      },
      dependencies: ['setup'],
    },

    {
      name: 'sync-device-2',
      testMatch: /.*\.sync\.ts/,
      use: {
        ...devices['iPhone 12'],
        storageState: 'tests/storage-states/device-2.json',
      },
      dependencies: ['setup'],
    }
  ],

  /* Configure local dev server for testing */
  webServer: [
    {
      command: 'npm run dev:backend',
      port: 8080,
      reuseExistingServer: !process.env.CI,
      env: {
        NODE_ENV: 'test'
      }
    },
    {
      command: 'npm run dev:frontend',
      port: 3000,
      reuseExistingServer: !process.env.CI,
      env: {
        NODE_ENV: 'test'
      }
    }
  ],

  /* Global setup and teardown */
  globalSetup: require.resolve('./tests/global-setup.ts'),
  globalTeardown: require.resolve('./tests/global-teardown.ts'),

  /* Test data and environment configuration */
  metadata: {
    testEnvironment: process.env.TEST_ENV || 'local',
    taiwan_mandarin: {
      accent_rules: {
        zh_to_z: true,
        sh_to_s: true,
        ch_to_c: true,
        erhua_reduction: true
      },
      pronunciation_tolerance: 0.15,
      tone_accuracy_threshold: 0.85
    },
    performance_targets: {
      fps_120_threshold: 115,
      voice_latency_max_ms: 100,
      rendering_frame_time_max_ms: 8.33,
      memory_usage_max_mb: 200
    },
    adhd_optimizations: {
      max_session_duration_minutes: 15,
      min_session_duration_minutes: 5,
      feedback_delay_max_ms: 100,
      attention_break_interval_minutes: 20
    }
  }
});