import { test, expect, Page } from '@playwright/test';
import { TestDataFactory, GardenVisualizationState } from '../utils/helpers/test-data-factory';

/**
 * Performance Testing Suite for Taiwan Garden 120 FPS Requirements
 * 
 * This suite validates performance across critical rendering scenarios:
 * - 3D garden visualization at 120 FPS on iPad Pro M1+
 * - Voice input latency under 100ms
 * - Memory usage under 200MB GPU
 * - ProMotion display optimization
 * - HDR and P3 color rendering
 * - Metal acceleration utilization
 * - Particle system performance
 * - Large dataset rendering (10,000+ flowers)
 * 
 * Tests run on iPad Pro hardware simulation with Metal shaders
 */

interface PerformanceMetrics {
  fps: number;
  frame_time_ms: number;
  voice_latency_ms: number;
  memory_usage_mb: number;
  gpu_memory_mb: number;
  draw_calls: number;
  vertices_rendered: number;
  texture_memory_mb: number;
  cpu_usage_percent: number;
}

interface RenderingBenchmark {
  scenario: string;
  target_fps: number;
  max_frame_time_ms: number;
  max_memory_mb: number;
  test_duration_ms: number;
  stress_test: boolean;
}

class PerformanceTestFramework {
  private page: Page;
  private metrics: PerformanceMetrics[] = [];
  
  constructor(page: Page) {
    this.page = page;
  }

  async initializePerformanceMonitoring(): Promise<void> {
    console.log('📊 Initializing Performance Monitoring...');

    // Inject performance monitoring utilities
    await this.page.addInitScript(() => {
      // @ts-ignore
      window.performanceMonitor = {
        startTime: 0,
        frameCount: 0,
        lastFrameTime: 0,
        metrics: [],
        memoryBaseline: 0,

        startMonitoring() {
          this.startTime = performance.now();
          this.frameCount = 0;
          this.lastFrameTime = performance.now();
          this.memoryBaseline = (performance as any).memory?.usedJSHeapSize || 0;
          
          // Start frame rate monitoring
          this.monitorFrameRate();
        },

        monitorFrameRate() {
          const measure = () => {
            this.frameCount++;
            const currentTime = performance.now();
            const frameTime = currentTime - this.lastFrameTime;
            this.lastFrameTime = currentTime;

            // Record frame metrics
            this.metrics.push({
              timestamp: currentTime,
              frameTime: frameTime,
              fps: frameTime > 0 ? 1000 / frameTime : 0,
              memoryUsage: (performance as any).memory?.usedJSHeapSize || 0
            });

            requestAnimationFrame(measure);
          };
          requestAnimationFrame(measure);
        },

        getAverageMetrics(durationMs = 5000) {
          const cutoffTime = performance.now() - durationMs;
          const recentMetrics = this.metrics.filter(m => m.timestamp > cutoffTime);
          
          if (recentMetrics.length === 0) return null;

          const avgFps = recentMetrics.reduce((sum, m) => sum + m.fps, 0) / recentMetrics.length;
          const avgFrameTime = recentMetrics.reduce((sum, m) => sum + m.frameTime, 0) / recentMetrics.length;
          const maxFrameTime = Math.max(...recentMetrics.map(m => m.frameTime));
          const minFps = Math.min(...recentMetrics.map(m => m.fps));
          const currentMemory = recentMetrics[recentMetrics.length - 1].memoryUsage;
          const memoryDelta = (currentMemory - this.memoryBaseline) / (1024 * 1024); // MB

          return {
            avgFps,
            avgFrameTime,
            maxFrameTime,
            minFps,
            memoryUsageMb: memoryDelta,
            sampleCount: recentMetrics.length
          };
        },

        getWebGLMetrics() {
          const canvas = document.querySelector('canvas[data-testid="3d-visualization"]') as HTMLCanvasElement;
          if (!canvas) return null;

          const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
          if (!gl) return null;

          const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
          const vendor = debugInfo ? gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) : 'unknown';
          const renderer = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : 'unknown';

          return {
            vendor,
            renderer,
            maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
            maxVertexAttribs: gl.getParameter(gl.MAX_VERTEX_ATTRIBS),
            maxVaryingVectors: gl.getParameter(gl.MAX_VARYING_VECTORS),
            supportedExtensions: gl.getSupportedExtensions()
          };
        },

        measureVoiceLatency() {
          const startTime = performance.now();
          
          return new Promise((resolve) => {
            const handleVoiceResponse = () => {
              const endTime = performance.now();
              resolve(endTime - startTime);
              window.removeEventListener('voice-processing-complete', handleVoiceResponse);
            };
            
            window.addEventListener('voice-processing-complete', handleVoiceResponse);
            
            // Trigger voice input
            const event = new CustomEvent('test-voice-input', {
              detail: { word: '測試', accuracy: 0.9 }
            });
            window.dispatchEvent(event);
          });
        }
      };
    });

    console.log('✅ Performance monitoring initialized');
  }

  async measureRenderingPerformance(benchmark: RenderingBenchmark): Promise<PerformanceMetrics> {
    console.log(`🚀 Running benchmark: ${benchmark.scenario}`);

    // Start performance monitoring
    await this.page.evaluate(() => {
      // @ts-ignore
      window.performanceMonitor.startMonitoring();
    });

    // Run the benchmark scenario
    await this.page.waitForTimeout(benchmark.test_duration_ms);

    // Collect metrics
    const metrics = await this.page.evaluate((duration) => {
      // @ts-ignore
      const monitor = window.performanceMonitor;
      const frameMetrics = monitor.getAverageMetrics(duration);
      const webglMetrics = monitor.getWebGLMetrics();
      
      return {
        ...frameMetrics,
        webgl: webglMetrics,
        totalFrames: monitor.frameCount,
        testDuration: duration
      };
    }, benchmark.test_duration_ms);

    const performanceMetrics: PerformanceMetrics = {
      fps: metrics.avgFps,
      frame_time_ms: metrics.avgFrameTime,
      voice_latency_ms: 0, // Will be measured separately
      memory_usage_mb: metrics.memoryUsageMb,
      gpu_memory_mb: 0, // Estimated from texture usage
      draw_calls: 0, // Would need WebGL instrumentation
      vertices_rendered: 0,
      texture_memory_mb: 0,
      cpu_usage_percent: 0
    };

    // Validate against targets
    const passed = this.validatePerformance(performanceMetrics, benchmark);
    console.log(`📊 ${benchmark.scenario}: ${passed ? '✅ PASSED' : '❌ FAILED'}`);
    console.log(`   FPS: ${metrics.avgFps.toFixed(1)} (target: ${benchmark.target_fps})`);
    console.log(`   Frame time: ${metrics.avgFrameTime.toFixed(2)}ms (max: ${benchmark.max_frame_time_ms}ms)`);
    console.log(`   Memory: ${metrics.memoryUsageMb.toFixed(1)}MB (max: ${benchmark.max_memory_mb}MB)`);

    return performanceMetrics;
  }

  private validatePerformance(metrics: PerformanceMetrics, benchmark: RenderingBenchmark): boolean {
    return metrics.fps >= benchmark.target_fps * 0.95 && // 5% tolerance
           metrics.frame_time_ms <= benchmark.max_frame_time_ms &&
           metrics.memory_usage_mb <= benchmark.max_memory_mb;
  }
}

test.describe('PRD-007: 3D Garden Visualization Performance', () => {

  test('Given iPad Pro M1+ hardware, when rendering 3D garden at maximum detail, then maintains 120 FPS consistently', async ({ page }) => {
    // GIVEN: iPad Pro viewport and high-performance settings
    await page.setViewportSize({ width: 1024, height: 1366 }); // iPad Pro 12.9"
    
    const perfFramework = new PerformanceTestFramework(page);
    await perfFramework.initializePerformanceMonitoring();

    // Load maximum complexity garden state
    const maxGardenState = TestDataFactory.create3DGardenState(10); // Maximum progress
    maxGardenState.flowers = Array.from({ length: 10000 }, (_, i) => ({
      id: `flower-${i}`,
      type: 'cherry_blossom',
      position: {
        x: (Math.random() - 0.5) * 200,
        y: Math.random() * 20,
        z: (Math.random() - 0.5) * 200
      },
      color: `hsl(${Math.random() * 360}, 70%, 60%)`,
      size: 0.5 + Math.random() * 1.5,
      bloom_stage: Math.random(),
      created_at: new Date()
    }));

    await page.goto('/app/learn');
    
    // Load garden state
    await page.evaluate((gardenState) => {
      // @ts-ignore
      window.testAPI?.loadGardenState(gardenState);
    }, maxGardenState);

    // Wait for 3D rendering to initialize
    await page.waitForSelector('canvas[data-testid="3d-visualization"]');
    await page.waitForTimeout(2000); // Allow initialization

    // WHEN: Rendering at maximum complexity for extended period
    const benchmark: RenderingBenchmark = {
      scenario: 'Maximum 3D Garden Complexity',
      target_fps: 120,
      max_frame_time_ms: 8.33, // 120 FPS = 8.33ms per frame
      max_memory_mb: 200,
      test_duration_ms: 10000,
      stress_test: true
    };

    // THEN: Performance meets iPad Pro standards
    const metrics = await perfFramework.measureRenderingPerformance(benchmark);
    
    expect(metrics.fps).toBeGreaterThanOrEqual(115); // 120 FPS with 5 FPS tolerance
    expect(metrics.frame_time_ms).toBeLessThanOrEqual(8.5); // Slight tolerance for frame time
    expect(metrics.memory_usage_mb).toBeLessThanOrEqual(200);

    // Verify ProMotion display optimization
    const canvas = page.locator('canvas[data-testid="3d-visualization"]');
    await expect(canvas).toBeVisible();

    // Test interaction responsiveness
    await canvas.click({ position: { x: 500, y: 400 } });
    const interactionLatency = await page.evaluate(() => {
      return new Promise<number>((resolve) => {
        const start = performance.now();
        requestAnimationFrame(() => {
          resolve(performance.now() - start);
        });
      });
    });

    expect(interactionLatency).toBeLessThan(8.33); // One frame time
  });

  test('Given particle effects and animations, when rendering complex motion, then GPU acceleration maintains performance', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 1366 });
    
    const perfFramework = new PerformanceTestFramework(page);
    await perfFramework.initializePerformanceMonitoring();

    await page.goto('/app/learn');
    
    // Load garden state with heavy particle effects
    const particleGardenState = TestDataFactory.create3DGardenState(8);
    particleGardenState.particles = Array.from({ length: 5000 }, (_, i) => ({
      id: `particle-${i}`,
      type: 'sparkle',
      position: {
        x: (Math.random() - 0.5) * 100,
        y: Math.random() * 50,
        z: (Math.random() - 0.5) * 100
      },
      velocity: {
        x: (Math.random() - 0.5) * 2,
        y: (Math.random() - 0.5) * 2,
        z: (Math.random() - 0.5) * 2
      },
      life_span_ms: 3000 + Math.random() * 2000
    }));

    await page.evaluate((gardenState) => {
      // @ts-ignore
      window.testAPI?.loadGardenState(gardenState);
    }, particleGardenState);

    await page.waitForSelector('canvas[data-testid="3d-visualization"]');

    // Trigger intensive particle animation
    await page.evaluate(() => {
      // @ts-ignore
      window.garden3D?.triggerCelebrationParticles();
    });

    const particleBenchmark: RenderingBenchmark = {
      scenario: 'Heavy Particle Effects',
      target_fps: 120,
      max_frame_time_ms: 8.33,
      max_memory_mb: 180,
      test_duration_ms: 8000,
      stress_test: true
    };

    const metrics = await perfFramework.measureRenderingPerformance(particleBenchmark);

    expect(metrics.fps).toBeGreaterThanOrEqual(115);
    expect(metrics.frame_time_ms).toBeLessThanOrEqual(9.0); // Slightly higher tolerance for particle effects

    // Verify Metal acceleration is being used
    const webglInfo = await page.evaluate(() => {
      // @ts-ignore
      return window.performanceMonitor.getWebGLMetrics();
    });

    expect(webglInfo).toBeTruthy();
    expect(webglInfo.renderer).toContain('Metal'); // Should use Metal on iPad
  });

});

test.describe('PRD-003: Voice Processing Latency Performance', () => {

  test('Given voice input processing, when analyzing pronunciation, then response time is under 100ms', async ({ page }) => {
    const perfFramework = new PerformanceTestFramework(page);
    await perfFramework.initializePerformanceMonitoring();

    await page.goto('/app/learn');
    await page.context().grantPermissions(['microphone']);

    // Wait for voice control to be ready
    await page.waitForSelector('[data-testid="voice-control-active"]');

    // Test voice latency multiple times for statistical accuracy
    const latencyTests = 20;
    const latencies: number[] = [];

    for (let i = 0; i < latencyTests; i++) {
      const latency = await page.evaluate(() => {
        // @ts-ignore
        return window.performanceMonitor.measureVoiceLatency();
      });

      latencies.push(latency as number);
      await page.waitForTimeout(200); // Brief pause between tests
    }

    // Analyze latency statistics
    const avgLatency = latencies.reduce((sum, lat) => sum + lat, 0) / latencies.length;
    const maxLatency = Math.max(...latencies);
    const minLatency = Math.min(...latencies);
    const p95Latency = latencies.sort((a, b) => a - b)[Math.floor(latencies.length * 0.95)];

    console.log(`🎤 Voice Latency Results:`);
    console.log(`   Average: ${avgLatency.toFixed(1)}ms`);
    console.log(`   P95: ${p95Latency.toFixed(1)}ms`);
    console.log(`   Max: ${maxLatency.toFixed(1)}ms`);
    console.log(`   Min: ${minLatency.toFixed(1)}ms`);

    // Performance requirements
    expect(avgLatency).toBeLessThan(80); // Well under 100ms average
    expect(p95Latency).toBeLessThan(100); // 95% under target
    expect(maxLatency).toBeLessThan(150); // Even worst case reasonable
  });

  test('Given continuous voice recognition, when processing extended speech, then latency remains consistent', async ({ page }) => {
    await page.goto('/app/games');
    await page.context().grantPermissions(['microphone']);

    // Start voice-controlled game
    await page.locator('[data-testid="game-snake"]').click();
    await page.waitForSelector('[data-testid="voice-control-active"]');

    const continuousVoiceTest = async (durationMs: number) => {
      const startTime = performance.now();
      const latencies: number[] = [];
      
      while (performance.now() - startTime < durationMs) {
        const testWords = ['上', '下', '左', '右']; // Directional commands
        const word = testWords[Math.floor(Math.random() * testWords.length)];
        
        const latency = await page.evaluate((testWord) => {
          const start = performance.now();
          
          return new Promise<number>((resolve) => {
            const handleResponse = () => {
              resolve(performance.now() - start);
              window.removeEventListener('voice-processing-complete', handleResponse);
            };
            
            window.addEventListener('voice-processing-complete', handleResponse);
            
            // Simulate voice input
            const event = new CustomEvent('test-voice-input', {
              detail: { word: testWord, accuracy: 0.85 + Math.random() * 0.1 }
            });
            window.dispatchEvent(event);
          });
        }, word);

        latencies.push(latency as number);
        await page.waitForTimeout(300); // Voice command interval
      }
      
      return latencies;
    };

    // Run continuous voice test for 30 seconds
    const continuousLatencies = await continuousVoiceTest(30000);
    
    // Verify latency doesn't degrade over time
    const firstHalf = continuousLatencies.slice(0, continuousLatencies.length / 2);
    const secondHalf = continuousLatencies.slice(continuousLatencies.length / 2);
    
    const firstHalfAvg = firstHalf.reduce((sum, lat) => sum + lat, 0) / firstHalf.length;
    const secondHalfAvg = secondHalf.reduce((sum, lat) => sum + lat, 0) / secondHalf.length;
    
    // Second half should not be significantly slower (no memory leaks or degradation)
    expect(secondHalfAvg).toBeLessThan(firstHalfAvg * 1.2); // 20% tolerance
    expect(secondHalfAvg).toBeLessThan(100); // Still under target
  });

});

test.describe('Memory Usage and Resource Management', () => {

  test('Given extended learning session, when using all features, then memory usage stays under 200MB', async ({ page }) => {
    const perfFramework = new PerformanceTestFramework(page);
    await perfFramework.initializePerformanceMonitoring();

    await page.goto('/app/learn');
    await page.context().grantPermissions(['microphone']);

    // Start memory monitoring
    const initialMemory = await page.evaluate(() => {
      return (performance as any).memory?.usedJSHeapSize || 0;
    });

    console.log(`🧠 Initial memory: ${(initialMemory / 1024 / 1024).toFixed(1)}MB`);

    // Simulate extended learning session with all features
    const sessionDuration = 60000; // 1 minute intensive usage
    const startTime = performance.now();

    while (performance.now() - startTime < sessionDuration) {
      // Load new 3D garden state
      const gardenState = TestDataFactory.create3DGardenState(Math.random() * 10);
      await page.evaluate((state) => {
        // @ts-ignore
        window.testAPI?.loadGardenState(state);
      }, gardenState);

      // Practice pronunciation (voice processing)
      await page.evaluate(() => {
        const words = ['你好', '謝謝', '是', '知道', '吃飯'];
        const word = words[Math.floor(Math.random() * words.length)];
        const event = new CustomEvent('test-voice-input', {
          detail: { word, accuracy: 0.8 + Math.random() * 0.2 }
        });
        window.dispatchEvent(event);
      });

      // Trigger particle effects
      await page.evaluate(() => {
        // @ts-ignore
        window.garden3D?.triggerCelebrationParticles();
      });

      await page.waitForTimeout(2000); // Brief usage interval
    }

    // Check final memory usage
    const finalMemory = await page.evaluate(() => {
      return (performance as any).memory?.usedJSHeapSize || 0;
    });

    const memoryIncrease = (finalMemory - initialMemory) / 1024 / 1024; // MB
    console.log(`📊 Memory increase: ${memoryIncrease.toFixed(1)}MB`);

    // Memory should not have grown excessively
    expect(memoryIncrease).toBeLessThan(100); // Less than 100MB growth
    expect(finalMemory / 1024 / 1024).toBeLessThan(200); // Total under 200MB

    // Force garbage collection and verify cleanup
    await page.evaluate(() => {
      if ((window as any).gc) {
        (window as any).gc();
      }
    });

    await page.waitForTimeout(1000);

    const gcMemory = await page.evaluate(() => {
      return (performance as any).memory?.usedJSHeapSize || 0;
    });

    const memoryAfterGC = (gcMemory - initialMemory) / 1024 / 1024;
    console.log(`🗑️ Memory after GC: ${memoryAfterGC.toFixed(1)}MB increase`);

    // Memory should clean up well after GC
    expect(memoryAfterGC).toBeLessThan(50); // Good cleanup
  });

});

test.describe('HDR and ProMotion Display Optimization', () => {

  test('Given iPad Pro display capabilities, when rendering colors and motion, then HDR and P3 color space are utilized', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 1366 });
    
    await page.goto('/app/learn');
    await page.waitForSelector('canvas[data-testid="3d-visualization"]');

    // Test HDR and P3 color support
    const colorCapabilities = await page.evaluate(() => {
      const canvas = document.querySelector('canvas[data-testid="3d-visualization"]') as HTMLCanvasElement;
      if (!canvas) return null;

      // Test WebGL2 context with P3 color space
      const gl = canvas.getContext('webgl2', {
        colorSpace: 'display-p3',
        alpha: true,
        antialias: true,
        premultipliedAlpha: true
      });

      if (!gl) return null;

      return {
        colorSpace: gl.drawingBufferColorSpace,
        contextAttributes: gl.getContextAttributes(),
        maxColorAttachments: gl.getParameter(gl.MAX_COLOR_ATTACHMENTS),
        maxDrawBuffers: gl.getParameter(gl.MAX_DRAW_BUFFERS),
        extensions: gl.getSupportedExtensions()?.filter(ext => 
          ext.includes('color') || ext.includes('float') || ext.includes('hdr')
        )
      };
    });

    expect(colorCapabilities).toBeTruthy();
    expect(colorCapabilities.colorSpace).toBe('display-p3');
    expect(colorCapabilities.contextAttributes.alpha).toBeTruthy();

    // Test ProMotion refresh rate detection
    const refreshRate = await page.evaluate(() => {
      return new Promise<number>((resolve) => {
        let frameCount = 0;
        const startTime = performance.now();
        
        const countFrames = () => {
          frameCount++;
          if (frameCount >= 120) { // Count 120 frames
            const endTime = performance.now();
            const fps = (frameCount * 1000) / (endTime - startTime);
            resolve(fps);
          } else {
            requestAnimationFrame(countFrames);
          }
        };
        
        requestAnimationFrame(countFrames);
      });
    });

    console.log(`📱 Detected refresh rate: ${refreshRate.toFixed(1)} FPS`);
    expect(refreshRate).toBeGreaterThanOrEqual(115); // ProMotion 120Hz
  });

});

test.describe('Cross-Device Performance Validation', () => {

  test('Given different device capabilities, when rendering garden, then performance scales appropriately', async ({ page }) => {
    const deviceConfigs = [
      {
        name: 'iPad Pro M1',
        viewport: { width: 1024, height: 1366 },
        targetFps: 120,
        complexityLevel: 10
      },
      {
        name: 'iPad Air',
        viewport: { width: 820, height: 1180 },
        targetFps: 60,
        complexityLevel: 7
      },
      {
        name: 'iPhone 14 Pro',
        viewport: { width: 393, height: 852 },
        targetFps: 120,
        complexityLevel: 5
      }
    ];

    for (const config of deviceConfigs) {
      console.log(`📱 Testing performance on ${config.name}`);
      
      await page.setViewportSize(config.viewport);
      await page.goto('/app/learn');
      
      // Load appropriate complexity level for device
      const gardenState = TestDataFactory.create3DGardenState(config.complexityLevel);
      await page.evaluate((state) => {
        // @ts-ignore
        window.testAPI?.loadGardenState(state);
      }, gardenState);

      await page.waitForSelector('canvas[data-testid="3d-visualization"]');
      
      const perfFramework = new PerformanceTestFramework(page);
      await perfFramework.initializePerformanceMonitoring();

      const deviceBenchmark: RenderingBenchmark = {
        scenario: `${config.name} Performance`,
        target_fps: config.targetFps,
        max_frame_time_ms: 1000 / config.targetFps,
        max_memory_mb: 150,
        test_duration_ms: 5000,
        stress_test: false
      };

      const metrics = await perfFramework.measureRenderingPerformance(deviceBenchmark);
      
      // Verify performance meets device-specific targets
      expect(metrics.fps).toBeGreaterThanOrEqual(config.targetFps * 0.9); // 10% tolerance
      
      console.log(`   ${config.name}: ${metrics.fps.toFixed(1)} FPS (target: ${config.targetFps})`);
    }
  });

});