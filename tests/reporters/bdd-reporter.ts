import { Reporter, FullConfig, Suite, TestCase, TestResult, FullResult } from '@playwright/test/reporter';
import * as fs from 'fs';
import * as path from 'path';

/**
 * BDD (Behavior Driven Development) Reporter for Taiwan Garden E2E Tests
 * 
 * This reporter generates Cucumber-style output with Given-When-Then syntax
 * that serves as both test results and living documentation for stakeholders.
 * 
 * Features:
 * - Cucumber-style scenario reporting
 * - Business-readable test names
 * - Screenshot integration for visual documentation
 * - Performance metrics integration
 * - ADHD-friendly progress tracking
 * - Taiwan Mandarin specific validation results
 */

interface BDDScenario {
  feature: string;
  scenario: string;
  steps: BDDStep[];
  status: 'passed' | 'failed' | 'skipped';
  duration: number;
  screenshots: string[];
  performance_metrics?: any;
  error?: string;
}

interface BDDStep {
  type: 'given' | 'when' | 'then' | 'and' | 'but';
  description: string;
  status: 'passed' | 'failed' | 'skipped';
  duration: number;
  screenshot?: string;
  details?: any;
}

interface BDDFeature {
  name: string;
  description: string;
  scenarios: BDDScenario[];
  tags: string[];
  service_coverage: string[]; // PRD-001 through PRD-007
}

export class BDDReporter implements Reporter {
  private features: Map<string, BDDFeature> = new Map();
  private config?: FullConfig;
  private outputDir: string;

  constructor(options: { outputDir?: string } = {}) {
    this.outputDir = options.outputDir || 'test-results/bdd-reports';
    
    // Ensure output directory exists
    if (!fs.existsSync(this.outputDir)) {
      fs.mkdirSync(this.outputDir, { recursive: true });
    }
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.config = config;
    console.log('\n🥒 Starting BDD Test Execution for Taiwan Garden Learning System\n');
    console.log('Testing all 7 services with Given-When-Then scenarios...\n');
  }

  onTestBegin(test: TestCase): void {
    const featureName = this.extractFeatureName(test);
    const scenarioName = this.extractScenarioName(test);
    
    console.log(`🔍 Scenario: ${scenarioName}`);
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const featureName = this.extractFeatureName(test);
    const scenarioName = this.extractScenarioName(test);
    const steps = this.extractStepsFromTest(test, result);
    const serviceCoverage = this.extractServiceCoverage(test);
    
    // Get or create feature
    if (!this.features.has(featureName)) {
      this.features.set(featureName, {
        name: featureName,
        description: this.getFeatureDescription(featureName),
        scenarios: [],
        tags: this.extractTags(test),
        service_coverage: serviceCoverage
      });
    }
    
    const feature = this.features.get(featureName)!;
    
    // Create BDD scenario
    const scenario: BDDScenario = {
      feature: featureName,
      scenario: scenarioName,
      steps: steps,
      status: result.status as 'passed' | 'failed' | 'skipped',
      duration: result.duration,
      screenshots: this.extractScreenshots(result),
      performance_metrics: this.extractPerformanceMetrics(test, result),
      error: result.error?.message
    };
    
    feature.scenarios.push(scenario);
    
    // Print BDD-style result
    this.printBDDScenario(scenario);
  }

  onEnd(result: FullResult): void {
    console.log('\n📊 Generating BDD Documentation Reports...\n');
    
    // Generate feature files
    this.features.forEach((feature, featureName) => {
      this.generateFeatureFile(feature);
      this.generateFeatureReport(feature);
    });
    
    // Generate master summary
    this.generateMasterSummary(result);
    
    console.log(`✅ BDD reports generated in: ${this.outputDir}\n`);
  }

  private extractFeatureName(test: TestCase): string {
    const titleParts = test.title.split(' ');
    
    // Try to extract service from title
    if (titleParts[0].startsWith('PRD-')) {
      return `${titleParts[0]}: ${titleParts.slice(1, 4).join(' ')}`;
    }
    
    // Extract from file path
    const filePath = test.location.file;
    const fileName = path.basename(filePath, '.ts');
    
    // Convert file names to feature names
    const featureMap: { [key: string]: string } = {
      'audio-playback': 'PRD-002: Taiwan Mandarin Audio Service',
      'pronunciation-analysis': 'PRD-003: Pronunciation Analysis Engine', 
      'intelligent-scheduling': 'PRD-004: Intelligent Scheduling System',
      'content-input': 'PRD-005: Content Input System',
      'voice-games': 'PRD-006: Voice-Guided Game Engine',
      '3d-visualization': 'PRD-007: 3D Progress Visualization',
      'user-journey': 'End-to-End User Journeys',
      'cross-device-sync': 'Cross-Device Synchronization',
      'adhd-optimizations': 'ADHD Learning Optimizations',
      'taiwan-mandarin': 'Taiwan Mandarin Specific Features',
      'security': 'Security and Data Protection',
      'performance': 'Performance and Rendering',
      'accessibility': 'Accessibility Compliance'
    };
    
    return featureMap[fileName] || `Feature: ${fileName.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}`;
  }

  private extractScenarioName(test: TestCase): string {
    return test.title
      .replace(/^test_?/, '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, l => l.toUpperCase());
  }

  private extractStepsFromTest(test: TestCase, result: TestResult): BDDStep[] {
    // Parse test title and annotations to extract BDD steps
    const steps: BDDStep[] = [];
    
    // Extract from test title patterns
    const title = test.title.toLowerCase();
    
    // Common patterns for Given-When-Then extraction
    if (title.includes('given') || title.includes('user')) {
      steps.push({
        type: 'given',
        description: this.parseGivenStep(title),
        status: 'passed',
        duration: 0
      });
    }
    
    if (title.includes('when') || title.includes('action') || title.includes('click') || title.includes('input')) {
      steps.push({
        type: 'when', 
        description: this.parseWhenStep(title),
        status: result.status === 'failed' ? 'failed' : 'passed',
        duration: Math.floor(result.duration / 3)
      });
    }
    
    if (title.includes('then') || title.includes('should') || title.includes('expect') || title.includes('verify')) {
      steps.push({
        type: 'then',
        description: this.parseThenStep(title),
        status: result.status as 'passed' | 'failed' | 'skipped',
        duration: Math.floor(result.duration / 3)
      });
    }
    
    // If no specific steps found, create generic ones
    if (steps.length === 0) {
      steps.push(
        {
          type: 'given',
          description: 'the Taiwan Garden system is available',
          status: 'passed',
          duration: 100
        },
        {
          type: 'when',
          description: this.parseWhenStep(title),
          status: 'passed',
          duration: Math.floor(result.duration * 0.7)
        },
        {
          type: 'then',
          description: this.parseThenStep(title),
          status: result.status as 'passed' | 'failed' | 'skipped',
          duration: Math.floor(result.duration * 0.3)
        }
      );
    }
    
    return steps;
  }

  private parseGivenStep(title: string): string {
    if (title.includes('student')) return 'a student is logged into the system';
    if (title.includes('teacher')) return 'a teacher has access to the observer portal';
    if (title.includes('voice')) return 'voice control is enabled and working';
    if (title.includes('session')) return 'a learning session is prepared';
    if (title.includes('game')) return 'a voice-controlled game is ready to start';
    if (title.includes('pronunciation')) return 'the pronunciation analysis engine is active';
    if (title.includes('3d') || title.includes('garden')) return 'the 3D garden visualization is loaded';
    if (title.includes('device')) return 'multiple devices are connected to the same account';
    if (title.includes('taiwan')) return 'Taiwan Mandarin accent rules are configured';
    return 'the system is ready for testing';
  }

  private parseWhenStep(title: string): string {
    if (title.includes('login')) return 'the user logs in';
    if (title.includes('practice')) return 'the user practices pronunciation';
    if (title.includes('play') || title.includes('game')) return 'the user plays a voice-controlled game';
    if (title.includes('contribute')) return 'content is contributed through the observer portal';
    if (title.includes('sync')) return 'data synchronizes across devices';
    if (title.includes('voice')) return 'voice input is processed';
    if (title.includes('render')) return '3D visualization is rendered';
    if (title.includes('session')) return 'a learning session is completed';
    if (title.includes('input')) return 'content is input into the system';
    return 'the user interacts with the system';
  }

  private parseThenStep(title: string): string {
    if (title.includes('accuracy') || title.includes('pronunciation')) return 'pronunciation accuracy is measured correctly';
    if (title.includes('fps') || title.includes('120')) return 'the system maintains 120 FPS performance';
    if (title.includes('latency')) return 'voice latency is under 100ms';
    if (title.includes('sync')) return 'data is synchronized across all devices';
    if (title.includes('taiwan') && title.includes('accent')) return 'Taiwan accent rules are applied correctly';
    if (title.includes('adhd')) return 'ADHD optimizations improve the learning experience';
    if (title.includes('game') && title.includes('control')) return 'game controls respond to voice accuracy';
    if (title.includes('3d') || title.includes('garden')) return 'the 3D garden reflects learning progress';
    if (title.includes('security')) return 'the system maintains security standards';
    if (title.includes('accessibility')) return 'the interface meets accessibility requirements';
    return 'the expected outcome is achieved';
  }

  private extractServiceCoverage(test: TestCase): string[] {
    const title = test.title.toLowerCase();
    const filePath = test.location.file.toLowerCase();
    const coverage: string[] = [];

    // Map test patterns to services
    if (title.includes('audio') || title.includes('tts') || filePath.includes('audio')) {
      coverage.push('PRD-002');
    }
    if (title.includes('pronunciation') || title.includes('voice') || filePath.includes('pronunciation')) {
      coverage.push('PRD-003');
    }
    if (title.includes('schedule') || title.includes('session') || title.includes('adhd')) {
      coverage.push('PRD-004');
    }
    if (title.includes('input') || title.includes('ocr') || title.includes('contribution')) {
      coverage.push('PRD-005');
    }
    if (title.includes('game') || title.includes('snake') || title.includes('pacman')) {
      coverage.push('PRD-006');
    }
    if (title.includes('3d') || title.includes('visualization') || title.includes('garden')) {
      coverage.push('PRD-007');
    }
    if (title.includes('sync') || title.includes('device') || title.includes('dynamodb')) {
      coverage.push('PRD-001');
    }

    return coverage;
  }

  private extractTags(test: TestCase): string[] {
    const tags: string[] = [];
    const title = test.title.toLowerCase();
    
    if (title.includes('performance')) tags.push('@performance');
    if (title.includes('voice')) tags.push('@voice-control');
    if (title.includes('security')) tags.push('@security');
    if (title.includes('accessibility')) tags.push('@accessibility');
    if (title.includes('taiwan')) tags.push('@taiwan-mandarin');
    if (title.includes('adhd')) tags.push('@adhd-optimized');
    if (title.includes('mobile')) tags.push('@mobile');
    if (title.includes('3d')) tags.push('@3d-visualization');
    if (title.includes('sync')) tags.push('@cross-device');
    
    return tags;
  }

  private extractScreenshots(result: TestResult): string[] {
    return result.attachments
      .filter(attachment => attachment.contentType.startsWith('image/'))
      .map(attachment => attachment.path || '');
  }

  private extractPerformanceMetrics(test: TestCase, result: TestResult): any {
    // Look for performance data in test attachments or annotations
    const perfAttachment = result.attachments.find(
      attachment => attachment.name === 'performance-metrics'
    );
    
    if (perfAttachment && perfAttachment.body) {
      try {
        return JSON.parse(perfAttachment.body.toString());
      } catch (e) {
        return null;
      }
    }
    
    return null;
  }

  private getFeatureDescription(featureName: string): string {
    const descriptions: { [key: string]: string } = {
      'PRD-002: Taiwan Mandarin Audio Service': 
        'As a Mandarin learner, I want to hear authentic Taiwan-accented speech so that I can learn proper pronunciation.',
      'PRD-003: Pronunciation Analysis Engine':
        'As a student, I want real-time pronunciation feedback so that I can improve my spoken Mandarin.',
      'PRD-004: Intelligent Scheduling System':
        'As an ADHD learner, I want optimized learning sessions so that I can maintain focus and retention.',
      'PRD-005: Content Input System':
        'As a user, I want to input content in multiple ways so that I can learn from real-world materials.',
      'PRD-006: Voice-Guided Game Engine':
        'As a learner, I want to play pronunciation-controlled games so that learning is engaging and fun.',
      'PRD-007: 3D Progress Visualization':
        'As a visual learner, I want to see my progress in 3D so that I stay motivated to continue.',
      'End-to-End User Journeys':
        'As a user, I want the complete learning experience to work seamlessly across all features.',
      'Cross-Device Synchronization':
        'As a multi-device user, I want my progress to sync everywhere so that I can learn anywhere.',
      'ADHD Learning Optimizations':
        'As an ADHD learner, I need specialized features so that I can learn effectively despite attention challenges.',
      'Taiwan Mandarin Specific Features':
        'As someone learning Taiwan Mandarin, I want region-specific features so that I learn the correct accent.',
      'Security and Data Protection':
        'As a user, I want my learning data to be secure so that my privacy is protected.',
      'Performance and Rendering':
        'As an iPad Pro user, I want smooth 120 FPS performance so that the experience is premium.',
      'Accessibility Compliance':
        'As a user with accessibility needs, I want the app to be fully accessible so that everyone can learn.'
    };

    return descriptions[featureName] || 'Feature functionality validation';
  }

  private printBDDScenario(scenario: BDDScenario): void {
    const statusIcon = scenario.status === 'passed' ? '✅' : scenario.status === 'failed' ? '❌' : '⏭️';
    console.log(`  ${statusIcon} ${scenario.scenario} (${scenario.duration}ms)`);
    
    scenario.steps.forEach((step, index) => {
      const stepIcon = step.status === 'passed' ? '  ✓' : step.status === 'failed' ? '  ✗' : '  ○';
      const stepKeyword = step.type.toUpperCase().padEnd(5);
      console.log(`    ${stepIcon} ${stepKeyword} ${step.description}`);
    });
    
    if (scenario.performance_metrics) {
      console.log(`    📊 Performance: ${JSON.stringify(scenario.performance_metrics, null, 2)}`);
    }
    
    if (scenario.error) {
      console.log(`    💥 Error: ${scenario.error}`);
    }
    
    console.log('');
  }

  private generateFeatureFile(feature: BDDFeature): void {
    const fileName = feature.name.toLowerCase().replace(/[^a-z0-9]/g, '-') + '.feature';
    const filePath = path.join(this.outputDir, fileName);
    
    let content = `# ${feature.name}\n\n`;
    content += `${feature.description}\n\n`;
    
    if (feature.tags.length > 0) {
      content += feature.tags.join(' ') + '\n';
    }
    
    content += `Feature: ${feature.name}\n\n`;
    
    if (feature.service_coverage.length > 0) {
      content += `  # Service Coverage: ${feature.service_coverage.join(', ')}\n\n`;
    }
    
    feature.scenarios.forEach(scenario => {
      content += `  Scenario: ${scenario.scenario}\n`;
      
      scenario.steps.forEach(step => {
        content += `    ${step.type.charAt(0).toUpperCase() + step.type.slice(1)} ${step.description}\n`;
      });
      
      if (scenario.performance_metrics) {
        content += `    # Performance: ${JSON.stringify(scenario.performance_metrics)}\n`;
      }
      
      content += '\n';
    });
    
    fs.writeFileSync(filePath, content);
  }

  private generateFeatureReport(feature: BDDFeature): void {
    const fileName = feature.name.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-report.html';
    const filePath = path.join(this.outputDir, fileName);
    
    const passed = feature.scenarios.filter(s => s.status === 'passed').length;
    const failed = feature.scenarios.filter(s => s.status === 'failed').length;
    const total = feature.scenarios.length;
    
    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${feature.name} - BDD Report</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 20px; }
        .header { border-bottom: 2px solid #e1e5e9; padding-bottom: 20px; margin-bottom: 30px; }
        .feature-title { color: #1f2328; font-size: 2em; margin: 0; }
        .feature-description { color: #636c76; font-size: 1.1em; margin-top: 10px; }
        .stats { display: flex; gap: 20px; margin: 20px 0; }
        .stat { padding: 10px 15px; border-radius: 6px; font-weight: 600; }
        .stat-passed { background: #d1f6d1; color: #137716; }
        .stat-failed { background: #ffd8d8; color: #d1242f; }
        .stat-total { background: #dbeafe; color: #0969da; }
        .scenario { margin: 20px 0; padding: 15px; border-left: 4px solid #e1e5e9; }
        .scenario.passed { border-left-color: #1f883d; }
        .scenario.failed { border-left-color: #d1242f; }
        .scenario-title { font-size: 1.2em; font-weight: 600; margin-bottom: 10px; }
        .steps { margin-left: 20px; }
        .step { margin: 5px 0; padding: 5px 0; }
        .step.given { color: #8250df; }
        .step.when { color: #0969da; }
        .step.then { color: #1f883d; }
        .step.failed { color: #d1242f; }
        .performance { background: #f6f8fa; padding: 10px; border-radius: 6px; margin-top: 10px; font-family: monospace; }
        .screenshots { margin-top: 10px; }
        .screenshots img { max-width: 200px; margin: 5px; border: 1px solid #e1e5e9; }
        .service-coverage { margin: 10px 0; }
        .service-tag { background: #0969da; color: white; padding: 3px 8px; border-radius: 12px; font-size: 0.8em; margin-right: 5px; }
    </style>
</head>
<body>
    <div class="header">
        <h1 class="feature-title">🥒 ${feature.name}</h1>
        <p class="feature-description">${feature.description}</p>
        <div class="service-coverage">
            ${feature.service_coverage.map(service => `<span class="service-tag">${service}</span>`).join('')}
        </div>
        <div class="stats">
            <div class="stat stat-total">Total: ${total}</div>
            <div class="stat stat-passed">Passed: ${passed}</div>
            <div class="stat stat-failed">Failed: ${failed}</div>
        </div>
    </div>
    
    ${feature.scenarios.map(scenario => `
        <div class="scenario ${scenario.status}">
            <div class="scenario-title">📋 ${scenario.scenario} (${scenario.duration}ms)</div>
            <div class="steps">
                ${scenario.steps.map(step => `
                    <div class="step ${step.type} ${step.status}">
                        <strong>${step.type.toUpperCase()}:</strong> ${step.description}
                    </div>
                `).join('')}
            </div>
            ${scenario.performance_metrics ? `
                <div class="performance">
                    <strong>Performance Metrics:</strong><br>
                    ${JSON.stringify(scenario.performance_metrics, null, 2)}
                </div>
            ` : ''}
            ${scenario.screenshots.length > 0 ? `
                <div class="screenshots">
                    <strong>Screenshots:</strong><br>
                    ${scenario.screenshots.map(screenshot => `<img src="${screenshot}" alt="Test screenshot">`).join('')}
                </div>
            ` : ''}
            ${scenario.error ? `
                <div class="performance" style="background: #ffd8d8; color: #d1242f;">
                    <strong>Error:</strong> ${scenario.error}
                </div>
            ` : ''}
        </div>
    `).join('')}
    
    <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #e1e5e9; color: #636c76; text-align: center;">
        Generated by Taiwan Garden BDD Reporter • ${new Date().toISOString()}
    </div>
</body>
</html>`;
    
    fs.writeFileSync(filePath, html);
  }

  private generateMasterSummary(result: FullResult): void {
    const summaryPath = path.join(this.outputDir, 'index.html');
    const totalFeatures = this.features.size;
    const totalScenarios = Array.from(this.features.values()).reduce((sum, feature) => sum + feature.scenarios.length, 0);
    const passedScenarios = Array.from(this.features.values()).reduce(
      (sum, feature) => sum + feature.scenarios.filter(s => s.status === 'passed').length, 0
    );
    const failedScenarios = totalScenarios - passedScenarios;

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Taiwan Garden E2E Test Results - BDD Summary</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 20px; background: #f6f8fa; }
        .container { max-width: 1200px; margin: 0 auto; }
        .header { background: white; padding: 30px; border-radius: 12px; margin-bottom: 20px; text-align: center; }
        .title { color: #1f2328; font-size: 2.5em; margin: 0 0 10px 0; }
        .subtitle { color: #636c76; font-size: 1.2em; margin: 0; }
        .overview { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin: 20px 0; }
        .metric { background: white; padding: 20px; border-radius: 8px; text-align: center; }
        .metric-value { font-size: 2em; font-weight: bold; margin-bottom: 5px; }
        .metric-label { color: #636c76; font-size: 0.9em; }
        .passed { color: #1f883d; }
        .failed { color: #d1242f; }
        .total { color: #0969da; }
        .features { display: grid; grid-template-columns: repeat(auto-fill, minmax(400px, 1fr)); gap: 20px; }
        .feature-card { background: white; padding: 20px; border-radius: 8px; }
        .feature-title { font-size: 1.3em; font-weight: 600; margin-bottom: 10px; }
        .feature-description { color: #636c76; margin-bottom: 15px; font-size: 0.9em; }
        .service-tags { margin-bottom: 15px; }
        .service-tag { background: #0969da; color: white; padding: 3px 8px; border-radius: 12px; font-size: 0.7em; margin-right: 5px; }
        .feature-stats { display: flex; gap: 15px; }
        .feature-stat { font-size: 0.9em; }
        .legend { background: white; padding: 20px; border-radius: 8px; margin-top: 20px; }
        .legend h3 { margin-top: 0; color: #1f2328; }
        .service-legend { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 15px; }
        .service-item { padding: 10px; border-left: 4px solid #0969da; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1 class="title">🌱 Taiwan Garden E2E Test Results</h1>
            <p class="subtitle">Behavior Driven Development (BDD) Test Summary</p>
            <p style="color: #636c76; margin-top: 20px;">
                Comprehensive validation of all 7 services with Given-When-Then scenarios<br>
                Focused on ADHD-optimized learning, Taiwan Mandarin specifics, and 120 FPS performance
            </p>
        </div>

        <div class="overview">
            <div class="metric">
                <div class="metric-value total">${totalFeatures}</div>
                <div class="metric-label">Features Tested</div>
            </div>
            <div class="metric">
                <div class="metric-value total">${totalScenarios}</div>
                <div class="metric-label">Total Scenarios</div>
            </div>
            <div class="metric">
                <div class="metric-value passed">${passedScenarios}</div>
                <div class="metric-label">Passed</div>
            </div>
            <div class="metric">
                <div class="metric-value failed">${failedScenarios}</div>
                <div class="metric-label">Failed</div>
            </div>
        </div>

        <div class="features">
            ${Array.from(this.features.values()).map(feature => {
              const featurePassed = feature.scenarios.filter(s => s.status === 'passed').length;
              const featureTotal = feature.scenarios.length;
              const featureFailed = featureTotal - featurePassed;
              const reportFile = feature.name.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-report.html';
              
              return `
                <div class="feature-card">
                    <div class="feature-title">
                        <a href="${reportFile}" style="text-decoration: none; color: #1f2328;">
                            ${feature.name}
                        </a>
                    </div>
                    <div class="feature-description">${feature.description}</div>
                    <div class="service-tags">
                        ${feature.service_coverage.map(service => `<span class="service-tag">${service}</span>`).join('')}
                    </div>
                    <div class="feature-stats">
                        <span class="feature-stat total">Total: ${featureTotal}</span>
                        <span class="feature-stat passed">✅ ${featurePassed}</span>
                        <span class="feature-stat failed">❌ ${featureFailed}</span>
                    </div>
                </div>
              `;
            }).join('')}
        </div>

        <div class="legend">
            <h3>Taiwan Garden Service Architecture (PRD Coverage)</h3>
            <div class="service-legend">
                <div class="service-item">
                    <strong>PRD-001: DynamoDB Integration</strong><br>
                    Cloud-first data persistence with direct access and cross-device sync
                </div>
                <div class="service-item">
                    <strong>PRD-002: Taiwan Mandarin Audio Service</strong><br>
                    Authentic Taiwan-accented speech generation with regional pronunciation rules
                </div>
                <div class="service-item">
                    <strong>PRD-003: Pronunciation Analysis Engine</strong><br>
                    Real-time pronunciation accuracy scoring with Taiwan-specific acceptance
                </div>
                <div class="service-item">
                    <strong>PRD-004: Intelligent Scheduling System</strong><br>
                    ADHD-optimized spaced repetition with micro-sessions and adaptive difficulty
                </div>
                <div class="service-item">
                    <strong>PRD-005: Content Input System</strong><br>
                    Multi-modal content acquisition through OCR, audio transcription, and journals
                </div>
                <div class="service-item">
                    <strong>PRD-006: Voice-Guided Game Engine</strong><br>
                    Pronunciation-controlled gameplay with accuracy-based movement mapping
                </div>
                <div class="service-item">
                    <strong>PRD-007: 3D Progress Visualization</strong><br>
                    iPad Pro M1+ optimized 3D garden with 120 FPS rendering and HDR support
                </div>
            </div>
        </div>

        <div style="margin-top: 40px; padding: 20px; text-align: center; color: #636c76;">
            Generated: ${new Date().toISOString()} • 
            <a href="https://github.com/taiwan-garden/e2e-tests" style="color: #0969da;">View Test Source</a>
        </div>
    </div>
</body>
</html>`;
    
    fs.writeFileSync(summaryPath, html);
  }
}