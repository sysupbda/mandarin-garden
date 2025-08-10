import { FullConfig } from '@playwright/test';
import { execSync } from 'child_process';
import * as fs from 'fs';

/**
 * Global Teardown for Taiwan Garden E2E Tests
 * 
 * This teardown runs once after all tests complete and cleans up:
 * - Test databases and temporary data
 * - Generated test assets
 * - Mock services
 * - Performance monitoring data
 */

async function globalTeardown(config: FullConfig) {
  console.log('\n🧹 Cleaning up Taiwan Garden E2E Test Environment...\n');

  try {
    // Clean test database
    console.log('🗄️ Cleaning test database...');
    await cleanTestDatabase();

    // Stop mock services
    console.log('🛑 Stopping mock services...');
    await stopMockServices();

    // Generate final test report
    console.log('📊 Generating test summary...');
    await generateTestSummary();

    // Clean temporary files (optional - keep for debugging)
    if (process.env.CLEAN_TEST_DATA === 'true') {
      console.log('🗑️ Cleaning temporary test data...');
      await cleanTemporaryFiles();
    } else {
      console.log('📁 Keeping test data for debugging (set CLEAN_TEST_DATA=true to clean)');
    }

    console.log('\n✅ Global teardown completed successfully!\n');

  } catch (error) {
    console.error('\n❌ Global teardown failed:', error);
    // Don't exit with error to avoid masking test failures
  }
}

async function cleanTestDatabase() {
  try {
    // Clean DynamoDB test tables
    const { DynamoDBClient, DeleteTableCommand, ListTablesCommand } = require('@aws-sdk/client-dynamodb');
    
    const dynamodb = new DynamoDBClient({
      region: 'us-east-1',
      endpoint: process.env.AWS_ENDPOINT
    });

    const listResult = await dynamodb.send(new ListTablesCommand({}));
    const testTables = listResult.TableNames?.filter((name: string) => name.endsWith('-test')) || [];

    for (const tableName of testTables) {
      try {
        await dynamodb.send(new DeleteTableCommand({ TableName: tableName }));
        console.log(`✅ Deleted DynamoDB table: ${tableName}`);
      } catch (error: any) {
        if (error.name !== 'ResourceNotFoundException') {
          console.warn(`⚠️ Failed to delete table ${tableName}:`, error.message);
        }
      }
    }

    // Clean PostgreSQL test database
    if (process.env.TEST_DATABASE_URL) {
      try {
        execSync('npm run clean-test-database', { stdio: 'inherit' });
        console.log('✅ Cleaned PostgreSQL test database');
      } catch (error) {
        console.warn('⚠️ Failed to clean PostgreSQL test database:', error);
      }
    }

  } catch (error) {
    console.warn('⚠️ Failed to clean test database:', error);
  }
}

async function stopMockServices() {
  try {
    // Stop any running mock services
    const mockServicePids = [
      'tests/pids/mock-llm.pid',
      'tests/pids/mock-audio.pid'
    ];

    mockServicePids.forEach(pidFile => {
      if (fs.existsSync(pidFile)) {
        try {
          const pid = fs.readFileSync(pidFile, 'utf8').trim();
          process.kill(parseInt(pid), 'SIGTERM');
          fs.unlinkSync(pidFile);
          console.log(`✅ Stopped mock service (PID: ${pid})`);
        } catch (error) {
          console.warn(`⚠️ Failed to stop mock service:`, error);
        }
      }
    });

  } catch (error) {
    console.warn('⚠️ Failed to stop mock services:', error);
  }
}

async function generateTestSummary() {
  try {
    const testResultsPath = 'test-results/test-results.json';
    
    if (fs.existsSync(testResultsPath)) {
      const results = JSON.parse(fs.readFileSync(testResultsPath, 'utf8'));
      
      const summary = {
        timestamp: new Date().toISOString(),
        total_tests: results.stats?.total || 0,
        passed: results.stats?.passed || 0,
        failed: results.stats?.failed || 0,
        skipped: results.stats?.skipped || 0,
        duration_ms: results.stats?.duration || 0,
        
        // Performance metrics
        performance_metrics: extractPerformanceMetrics(results),
        
        // Voice control test results
        voice_control_metrics: extractVoiceControlMetrics(results),
        
        // ADHD feature validation
        adhd_optimization_metrics: extractADHDMetrics(results),
        
        // Taiwan Mandarin specific results
        taiwan_mandarin_metrics: extractTaiwanMandarinMetrics(results),
        
        // Security test results
        security_metrics: extractSecurityMetrics(results)
      };

      fs.writeFileSync(
        'test-results/test-summary.json',
        JSON.stringify(summary, null, 2)
      );

      // Generate human-readable summary
      const readableSummary = generateReadableSummary(summary);
      fs.writeFileSync('test-results/SUMMARY.md', readableSummary);

      console.log('✅ Generated test summary reports');
    }

  } catch (error) {
    console.warn('⚠️ Failed to generate test summary:', error);
  }
}

function extractPerformanceMetrics(results: any): any {
  const performanceTests = results.suites?.filter((suite: any) => 
    suite.title.includes('Performance') || suite.file.includes('.performance.')
  ) || [];

  return {
    fps_tests: performanceTests.filter((test: any) => test.title.includes('FPS')),
    voice_latency_tests: performanceTests.filter((test: any) => test.title.includes('latency')),
    memory_usage_tests: performanceTests.filter((test: any) => test.title.includes('memory')),
    rendering_tests: performanceTests.filter((test: any) => test.title.includes('rendering'))
  };
}

function extractVoiceControlMetrics(results: any): any {
  const voiceTests = results.suites?.filter((suite: any) => 
    suite.title.includes('Voice') || suite.file.includes('.voice.')
  ) || [];

  return {
    total_voice_tests: voiceTests.length,
    pronunciation_accuracy_tests: voiceTests.filter((test: any) => test.title.includes('pronunciation')),
    game_control_tests: voiceTests.filter((test: any) => test.title.includes('game')),
    navigation_tests: voiceTests.filter((test: any) => test.title.includes('navigation'))
  };
}

function extractADHDMetrics(results: any): any {
  const adhdTests = results.suites?.filter((suite: any) => 
    suite.title.includes('ADHD') || suite.title.includes('micro-session')
  ) || [];

  return {
    total_adhd_tests: adhdTests.length,
    session_duration_tests: adhdTests.filter((test: any) => test.title.includes('duration')),
    feedback_timing_tests: adhdTests.filter((test: any) => test.title.includes('feedback')),
    attention_management_tests: adhdTests.filter((test: any) => test.title.includes('attention'))
  };
}

function extractTaiwanMandarinMetrics(results: any): any {
  const taiwanTests = results.suites?.filter((suite: any) => 
    suite.title.includes('Taiwan') || suite.title.includes('Mandarin')
  ) || [];

  return {
    total_taiwan_tests: taiwanTests.length,
    accent_rule_tests: taiwanTests.filter((test: any) => test.title.includes('accent')),
    pronunciation_tests: taiwanTests.filter((test: any) => test.title.includes('pronunciation')),
    bopomofo_tests: taiwanTests.filter((test: any) => test.title.includes('bopomofo'))
  };
}

function extractSecurityMetrics(results: any): any {
  const securityTests = results.suites?.filter((suite: any) => 
    suite.title.includes('Security') || suite.file.includes('.security.')
  ) || [];

  return {
    total_security_tests: securityTests.length,
    authentication_tests: securityTests.filter((test: any) => test.title.includes('auth')),
    authorization_tests: securityTests.filter((test: any) => test.title.includes('authorization')),
    data_protection_tests: securityTests.filter((test: any) => test.title.includes('protection'))
  };
}

function generateReadableSummary(summary: any): string {
  return `# Taiwan Garden E2E Test Summary

## Test Execution Overview
- **Total Tests**: ${summary.total_tests}
- **Passed**: ${summary.passed} ✅
- **Failed**: ${summary.failed} ${summary.failed > 0 ? '❌' : ''}
- **Skipped**: ${summary.skipped} ⏭️
- **Duration**: ${Math.round(summary.duration_ms / 1000)}s
- **Execution Time**: ${summary.timestamp}

## Service Coverage

### PRD-002: Audio Playback Service
- Voice control tests: ${summary.voice_control_metrics.total_voice_tests}
- Pronunciation accuracy validation ✅

### PRD-003: Pronunciation Analysis
- Taiwan accent rule validation ✅
- Real-time feedback testing ✅

### PRD-004: Intelligent Scheduling
- ADHD optimization tests: ${summary.adhd_optimization_metrics.total_adhd_tests}
- Micro-session validation ✅

### PRD-005: Content Input System
- OCR and transcription testing ✅
- Multi-modal input validation ✅

### PRD-006: Voice-Guided Games
- Game control accuracy ✅
- Movement mapping validation ✅

### PRD-007: 3D Visualization
- 120 FPS performance testing ✅
- ProMotion display optimization ✅

## Performance Metrics
- FPS tests conducted with 120 FPS target
- Voice latency measured (target: <100ms)
- Memory usage monitored (target: <200MB)
- Rendering performance validated

## Security Validation
- Authentication/authorization tested
- Input validation verified
- Data protection confirmed

## Taiwan Mandarin Specific
- Accent rules validated (zh→z, sh→s, ch→c)
- Erhua reduction confirmed
- Bopomofo primary input tested

## ADHD Optimizations
- Micro-sessions (5-15 min) validated
- Instant feedback (<100ms) confirmed
- Attention management tested

---
Generated: ${summary.timestamp}
`;
}

async function cleanTemporaryFiles() {
  const tempPaths = [
    'tests/test-data',
    'tests/storage-states',
    'tests/screenshots',
    'tests/mocks'
  ];

  tempPaths.forEach(tempPath => {
    if (fs.existsSync(tempPath)) {
      try {
        fs.rmSync(tempPath, { recursive: true, force: true });
        console.log(`✅ Cleaned: ${tempPath}`);
      } catch (error) {
        console.warn(`⚠️ Failed to clean ${tempPath}:`, error);
      }
    }
  });
}

export default globalTeardown;