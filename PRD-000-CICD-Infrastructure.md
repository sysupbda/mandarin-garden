# PRD-000: CI/CD Infrastructure & Private Deployment Pipeline

## Executive Summary
This PRD defines the comprehensive CI/CD infrastructure for the Taiwan Mandarin Learning System, enabling automated building, testing, and deployment to private iPad Pro devices without App Store publication. The solution leverages GitHub Actions, AWS CodeBuild, AWS Device Farm, and AWS CDK for infrastructure as code, with Ad Hoc distribution for private deployment.

## 1. Overview

### 1.1 Purpose
Establish a professional-grade CI/CD pipeline that automates the build, test, and deployment process for the Taiwan Mandarin Learning app, with emphasis on comprehensive device testing via AWS Device Farm and private distribution to personal iPad Pro devices.

### 1.2 Scope
- Dual-track CI/CD: GitHub Actions for development, AWS CodeBuild for production
- AWS Device Farm integration for comprehensive iOS testing
- Ad Hoc distribution for private iPad deployment (up to 100 devices)
- Infrastructure as Code using AWS CDK
- Automated testing across all iPad Pro models (M1, M2, M4)

### 1.3 Key Benefits
- **No App Store Required**: Direct deployment to personal devices
- **Comprehensive Testing**: Real device testing on multiple iPad configurations
- **Cost Optimization**: Hybrid approach balances speed and cost
- **Professional Grade**: Enterprise-level CI/CD practices for personal project

## 2. Architecture

### 2.1 High-Level Pipeline Flow
```mermaid
graph LR
    A[GitHub Push] --> B[GitHub Actions]
    B --> C{Branch?}
    C -->|Feature| D[Quick Build & Unit Tests]
    C -->|Main| E[AWS CodeBuild]
    E --> F[Build iOS App]
    F --> G[AWS Device Farm Tests]
    G --> H[Generate IPA]
    H --> I[Ad Hoc Distribution]
    I --> J[Install on iPad Pro]
```

### 2.2 Infrastructure Components

#### 2.2.1 Source Control
- **Repository**: GitHub (private repository)
- **Branch Strategy**: GitFlow (main, develop, feature/*, release/*)
- **Commit Hooks**: Pre-commit for linting, format validation

#### 2.2.2 Build Infrastructure
- **Development Builds**: GitHub Actions (macos-latest runners)
- **Production Builds**: AWS CodeBuild with EC2 Mac instances (M2)
- **Build Cache**: S3 bucket for dependency caching
- **Artifacts**: S3 bucket for IPA storage

#### 2.2.3 Testing Infrastructure
- **Unit Tests**: Run on every commit via GitHub Actions
- **Integration Tests**: AWS Device Farm on merge to develop
- **Performance Tests**: AWS Device Farm on release candidates
- **Device Pool**: iPad Pro 12.9" (M1, M2, M4), iPad Pro 11" (M1, M2)

#### 2.2.4 Distribution
- **Method**: Ad Hoc distribution with device UDID registration
- **Signing**: Automatic with Fastlane match
- **Delivery**: Direct download link or AirDrop
- **Fallback**: SideStore for development builds

## 3. GitHub Actions Configuration

### 3.1 Development Pipeline (.github/workflows/dev.yml)
```yaml
name: Development Build
on:
  push:
    branches: [develop, feature/*]
  pull_request:
    branches: [develop]

jobs:
  build-and-test:
    runs-on: macos-14
    steps:
      - uses: actions/checkout@v4
      
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Run unit tests
        run: npm test
      
      - name: Setup Xcode
        uses: maxim-lobanov/setup-xcode@v1
        with:
          xcode-version: '15.2'
      
      - name: Build iOS app
        run: |
          cd ios
          xcodebuild -workspace TaiwanMandarin.xcworkspace \
            -scheme TaiwanMandarin \
            -configuration Debug \
            -sdk iphonesimulator \
            -derivedDataPath build
      
      - name: Run iOS unit tests
        run: |
          xcodebuild test -workspace TaiwanMandarin.xcworkspace \
            -scheme TaiwanMandarinTests \
            -sdk iphonesimulator \
            -destination 'platform=iOS Simulator,name=iPad Pro (12.9-inch)'
```

### 3.2 Production Pipeline (.github/workflows/prod.yml)
```yaml
name: Production Build & Deploy
on:
  push:
    branches: [main]
  release:
    types: [created]

jobs:
  trigger-aws-build:
    runs-on: ubuntu-latest
    steps:
      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v4
        with:
          aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}
          aws-secret-access-key: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          aws-region: us-west-2
      
      - name: Start CodeBuild project
        run: |
          aws codebuild start-build \
            --project-name taiwan-mandarin-ios-build \
            --source-version ${{ github.sha }}
```

## 4. AWS CodeBuild Configuration

### 4.1 Build Project Specification (buildspec.yml)
```yaml
version: 0.2

phases:
  install:
    runtime-versions:
      nodejs: 20
    commands:
      - echo "Installing Fastlane"
      - gem install fastlane
      - echo "Installing CocoaPods"
      - gem install cocoapods
      
  pre_build:
    commands:
      - echo "Installing npm dependencies"
      - npm ci
      - echo "Setting up iOS certificates"
      - fastlane match adhoc --readonly
      
  build:
    commands:
      - echo "Building iOS app"
      - fastlane build_adhoc
      - echo "Running unit tests"
      - fastlane test
      
  post_build:
    commands:
      - echo "Uploading to Device Farm"
      - aws devicefarm create-upload \
          --project-arn $DEVICE_FARM_PROJECT_ARN \
          --name "TaiwanMandarin-${CODEBUILD_BUILD_NUMBER}.ipa" \
          --type IOS_APP
      - echo "Triggering Device Farm tests"
      - aws devicefarm schedule-run \
          --project-arn $DEVICE_FARM_PROJECT_ARN \
          --device-pool-arn $DEVICE_POOL_ARN \
          --test-type BUILTIN_FUZZ

artifacts:
  files:
    - 'build/TaiwanMandarin.ipa'
    - 'build/TaiwanMandarin.app.dSYM.zip'
  name: taiwan-mandarin-$CODEBUILD_BUILD_NUMBER
```

### 4.2 Reserved Fleet Configuration
```typescript
// CDK configuration for macOS build fleet
const macFleet = new codebuild.Fleet(this, 'MacBuildFleet', {
  computeType: codebuild.ComputeType.BUILD_GENERAL1_LARGE,
  environmentType: codebuild.EnvironmentType.MAC_ARM,
  baseCapacity: 1,
  fleetName: 'taiwan-mandarin-mac-fleet',
});

const buildProject = new codebuild.Project(this, 'iOSBuildProject', {
  projectName: 'taiwan-mandarin-ios-build',
  source: codebuild.Source.gitHub({
    owner: 'your-github-username',
    repo: 'taiwan-mandarin-tree',
  }),
  fleet: macFleet,
  environment: {
    buildImage: codebuild.MacBuildImage.BASE_14,
  },
  cache: codebuild.Cache.s3({
    bucket: cacheBucket,
    prefix: 'build-cache',
  }),
});
```

## 5. AWS Device Farm Integration

### 5.1 Device Pool Configuration
```json
{
  "name": "iPad Pro Test Pool",
  "devices": [
    {
      "model": "iPad Pro 12.9 (6th generation)",
      "os": "iPadOS 18.0"
    },
    {
      "model": "iPad Pro 12.9 (5th generation)",
      "os": "iPadOS 18.0"
    },
    {
      "model": "iPad Pro 11 (4th generation)",
      "os": "iPadOS 18.0"
    },
    {
      "model": "iPad Pro 11 (3rd generation)",
      "os": "iPadOS 18.0"
    }
  ]
}
```

### 5.2 Test Suites

#### 5.2.1 Smoke Tests
- App launch and initialization
- Basic navigation flow
- Voice permission request
- NATS connection establishment

#### 5.2.2 Feature Tests
- **PRD-001**: NATS sync reliability
- **PRD-002**: Audio playback quality
- **PRD-003**: Pronunciation accuracy benchmarks
- **PRD-004**: Scheduling algorithm correctness
- **PRD-005**: OCR and transcription accuracy
- **PRD-006**: Game performance metrics
- **PRD-007**: 3D rendering benchmarks

#### 5.2.3 Performance Tests
- 120 FPS consistency on ProMotion displays
- Memory usage under 200MB GPU
- Voice processing latency < 100ms
- Battery consumption over 3-hour session

### 5.3 Test Specification (testspec.yml)
```yaml
version: 0.1

phases:
  install:
    commands:
      - export DEVICEFARM_APP_PATH=$DEVICEFARM_TEST_PACKAGE_PATH/TaiwanMandarin.ipa
      
  pre_test:
    commands:
      - echo "Setting up test environment"
      - xcrun simctl install $DEVICEFARM_DEVICE_UDID $DEVICEFARM_APP_PATH
      
  test:
    commands:
      - echo "Running XCUITests"
      - xcodebuild test \
          -workspace TaiwanMandarin.xcworkspace \
          -scheme TaiwanMandarinUITests \
          -destination "id=$DEVICEFARM_DEVICE_UDID" \
          -resultBundlePath $DEVICEFARM_LOG_DIR/test_results
      
  post_test:
    commands:
      - echo "Collecting test artifacts"
      - cp -r test_results/* $DEVICEFARM_LOG_DIR/

artifacts:
  - $DEVICEFARM_LOG_DIR
```

## 6. Private Distribution Setup

### 6.1 Ad Hoc Provisioning
```ruby
# Fastfile configuration for Ad Hoc distribution
lane :build_adhoc do
  # Increment build number
  increment_build_number(
    build_number: ENV["CODEBUILD_BUILD_NUMBER"] || Time.now.to_i.to_s
  )
  
  # Sync certificates and profiles
  match(
    type: "adhoc",
    app_identifier: "com.yourname.taiwanmandarin",
    readonly: true
  )
  
  # Build the app
  gym(
    workspace: "ios/TaiwanMandarin.xcworkspace",
    scheme: "TaiwanMandarin",
    export_method: "ad-hoc",
    export_options: {
      provisioningProfiles: {
        "com.yourname.taiwanmandarin" => "Taiwan Mandarin Ad Hoc"
      }
    },
    output_directory: "./build",
    output_name: "TaiwanMandarin.ipa"
  )
end
```

### 6.2 Device Registration
```bash
# Register your iPad Pro UDID
fastlane run register_device \
  name:"Personal iPad Pro M1" \
  udid:"YOUR_DEVICE_UDID"

# Update provisioning profiles
fastlane match adhoc --force
```

### 6.3 Installation Methods

#### Method 1: Direct Installation via Xcode
```bash
# Install IPA using Xcode
xcrun devicectl device install app \
  --device YOUR_DEVICE_ID \
  path/to/TaiwanMandarin.ipa
```

#### Method 2: Over-the-Air (OTA) Distribution
```xml
<!-- manifest.plist for OTA installation -->
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>items</key>
  <array>
    <dict>
      <key>assets</key>
      <array>
        <dict>
          <key>kind</key>
          <string>software-package</string>
          <key>url</key>
          <string>https://your-s3-bucket.s3.amazonaws.com/TaiwanMandarin.ipa</string>
        </dict>
      </array>
      <key>metadata</key>
      <dict>
        <key>bundle-identifier</key>
        <string>com.yourname.taiwanmandarin</string>
        <key>bundle-version</key>
        <string>1.0.0</string>
        <key>kind</key>
        <string>software</string>
        <key>title</key>
        <string>Taiwan Mandarin Learning</string>
      </dict>
    </dict>
  </array>
</dict>
</plist>
```

## 7. AWS CDK Infrastructure

### 7.1 Complete CDK Stack
```typescript
import * as cdk from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as codebuild from 'aws-cdk-lib/aws-codebuild';
import * as codepipeline from 'aws-cdk-lib/aws-codepipeline';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';

export class TaiwanMandarinCICDStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // S3 Buckets
    const artifactBucket = new s3.Bucket(this, 'ArtifactBucket', {
      bucketName: 'taiwan-mandarin-artifacts',
      versioned: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      lifecycleRules: [{
        id: 'delete-old-artifacts',
        expiration: cdk.Duration.days(30),
      }],
    });

    const cacheBucket = new s3.Bucket(this, 'CacheBucket', {
      bucketName: 'taiwan-mandarin-build-cache',
      lifecycleRules: [{
        id: 'delete-old-cache',
        expiration: cdk.Duration.days(7),
      }],
    });

    // Secrets for Apple certificates
    const appleCredentials = new secretsmanager.Secret(this, 'AppleCredentials', {
      secretName: 'taiwan-mandarin-apple-creds',
      description: 'Apple Developer certificates and provisioning profiles',
    });

    // macOS Build Fleet
    const macFleet = new codebuild.Fleet(this, 'MacBuildFleet', {
      computeType: codebuild.ComputeType.BUILD_GENERAL1_LARGE,
      environmentType: codebuild.EnvironmentType.MAC_ARM,
      baseCapacity: 1,
      fleetName: 'taiwan-mandarin-mac-fleet',
    });

    // CodeBuild Project
    const buildProject = new codebuild.Project(this, 'iOSBuildProject', {
      projectName: 'taiwan-mandarin-ios-build',
      source: codebuild.Source.gitHub({
        owner: 'your-github-username',
        repo: 'taiwan-mandarin-tree',
        webhook: true,
        webhookFilters: [
          codebuild.FilterGroup
            .inEventOf(codebuild.EventAction.PUSH)
            .andBranchIs('main'),
        ],
      }),
      fleet: macFleet,
      environment: {
        buildImage: codebuild.MacBuildImage.BASE_14,
        environmentVariables: {
          FASTLANE_USER: {
            type: codebuild.BuildEnvironmentVariableType.SECRETS_MANAGER,
            value: `${appleCredentials.secretArn}:username`,
          },
          FASTLANE_PASSWORD: {
            type: codebuild.BuildEnvironmentVariableType.SECRETS_MANAGER,
            value: `${appleCredentials.secretArn}:password`,
          },
          MATCH_PASSWORD: {
            type: codebuild.BuildEnvironmentVariableType.SECRETS_MANAGER,
            value: `${appleCredentials.secretArn}:match_password`,
          },
          DEVICE_FARM_PROJECT_ARN: {
            value: 'arn:aws:devicefarm:us-west-2:YOUR_ACCOUNT:project:YOUR_PROJECT_ID',
          },
        },
      },
      artifacts: codebuild.Artifacts.s3({
        bucket: artifactBucket,
        path: 'builds',
        name: 'taiwan-mandarin-build-${CODEBUILD_BUILD_NUMBER}',
        packageZip: true,
      }),
      cache: codebuild.Cache.s3({
        bucket: cacheBucket,
        prefix: 'ios-build-cache',
      }),
    });

    // Grant permissions
    artifactBucket.grantReadWrite(buildProject);
    cacheBucket.grantReadWrite(buildProject);
    appleCredentials.grantRead(buildProject);

    // Device Farm permissions
    buildProject.addToRolePolicy(new iam.PolicyStatement({
      actions: [
        'devicefarm:CreateUpload',
        'devicefarm:GetUpload',
        'devicefarm:ScheduleRun',
        'devicefarm:GetRun',
        'devicefarm:ListArtifacts',
      ],
      resources: ['*'],
    }));

    // CloudWatch Dashboard
    new cloudwatch.Dashboard(this, 'CICDDashboard', {
      dashboardName: 'taiwan-mandarin-cicd',
      widgets: [
        [
          new cloudwatch.GraphWidget({
            title: 'Build Success Rate',
            left: [buildProject.metricSuccessRate()],
          }),
          new cloudwatch.GraphWidget({
            title: 'Build Duration',
            left: [buildProject.metricDuration()],
          }),
        ],
      ],
    });
  }
}
```

## 8. Security & Secrets Management

### 8.1 Secret Storage
- **AWS Secrets Manager**: Apple Developer credentials, API keys
- **GitHub Secrets**: AWS credentials, Fastlane match password
- **Encrypted S3**: Certificates and provisioning profiles

### 8.2 Access Control
```typescript
// IAM role for CodeBuild
const buildRole = new iam.Role(this, 'BuildRole', {
  assumedBy: new iam.ServicePrincipal('codebuild.amazonaws.com'),
  inlinePolicies: {
    BuildPolicy: new iam.PolicyDocument({
      statements: [
        new iam.PolicyStatement({
          actions: ['s3:GetObject', 's3:PutObject'],
          resources: ['arn:aws:s3:::taiwan-mandarin-*/*'],
        }),
        new iam.PolicyStatement({
          actions: ['devicefarm:*'],
          resources: ['*'],
        }),
        new iam.PolicyStatement({
          actions: ['secretsmanager:GetSecretValue'],
          resources: [appleCredentials.secretArn],
        }),
      ],
    }),
  },
});
```

## 9. Cost Optimization

### 9.1 Build Strategy
- **Feature Branches**: GitHub Actions only (free for public repos)
- **Main Branch**: AWS CodeBuild with reserved capacity
- **Release Builds**: Full Device Farm test suite

### 9.2 Cost Estimates
```yaml
Monthly Cost Breakdown:
  GitHub Actions:
    - Private repo: ~$4/month
    - macOS minutes: ~2000 minutes/month = $160
  
  AWS CodeBuild:
    - Reserved Mac instance: $840/month (24-hour minimum)
    - Can be shared across multiple projects
  
  AWS Device Farm:
    - Device minutes: $0.17/minute
    - Estimated 500 minutes/month = $85
  
  AWS Storage:
    - S3 artifacts: ~$5/month
    - CloudWatch logs: ~$2/month
  
  Total: ~$1,096/month (with dedicated Mac)
  Alternative: ~$251/month (GitHub Actions only)
```

### 9.3 Cost Optimization Tips
1. Use GitHub Actions for most builds
2. Schedule AWS Mac instance only for releases
3. Implement aggressive caching
4. Clean up old artifacts automatically
5. Use spot pricing where available

## 10. Monitoring & Alerting

### 10.1 Key Metrics
- Build success rate > 95%
- Average build time < 15 minutes
- Test pass rate > 90%
- Device Farm test completion rate > 95%

### 10.2 Alerts Configuration
```typescript
// CloudWatch alarms
new cloudwatch.Alarm(this, 'BuildFailureAlarm', {
  metric: buildProject.metricFailedBuilds(),
  threshold: 2,
  evaluationPeriods: 1,
  alarmDescription: 'Alert when builds fail',
});

new cloudwatch.Alarm(this, 'TestFailureAlarm', {
  metric: new cloudwatch.Metric({
    namespace: 'AWS/DeviceFarm',
    metricName: 'TestFailures',
    dimensionsMap: {
      ProjectName: 'taiwan-mandarin',
    },
  }),
  threshold: 5,
  evaluationPeriods: 1,
});
```

## 11. Deployment Checklist

### 11.1 Initial Setup
- [ ] Create Apple Developer account ($99/year)
- [ ] Register iPad Pro UDID in Apple Developer Portal
- [ ] Generate Ad Hoc provisioning profile
- [ ] Export certificates and create p12 file
- [ ] Set up AWS account and configure CLI
- [ ] Create GitHub repository and add secrets
- [ ] Deploy CDK stack
- [ ] Configure Device Farm project

### 11.2 Per-Release Checklist
- [ ] Update version number and release notes
- [ ] Ensure all tests pass locally
- [ ] Create git tag for release
- [ ] Monitor CodeBuild execution
- [ ] Verify Device Farm test results
- [ ] Download IPA from S3
- [ ] Install on iPad Pro via chosen method
- [ ] Smoke test on actual device

## 12. Troubleshooting Guide

### 12.1 Common Issues

#### Build Failures
```bash
# Check CodeBuild logs
aws codebuild batch-get-builds --ids build-id

# Common fixes:
- Verify certificates haven't expired
- Check provisioning profile includes device UDID
- Ensure Xcode version compatibility
```

#### Device Farm Test Failures
```bash
# Download test artifacts
aws devicefarm list-artifacts \
  --arn run-arn \
  --type FILE

# Common issues:
- App crashes on launch: Check entitlements
- Tests timeout: Increase test spec timeout
- UI tests fail: Update element locators
```

#### Installation Issues
```bash
# Verify IPA signature
codesign -dvvv TaiwanMandarin.ipa

# Check provisioning profile
security cms -D -i embedded.mobileprovision

# Common fixes:
- Ensure device UDID is in provisioning profile
- Trust developer certificate on device
- Check iOS version compatibility
```

## 13. Alternative Approaches

### 13.1 TestFlight Distribution
If Ad Hoc becomes limiting:
1. Submit to TestFlight (requires App Store review)
2. Invite yourself as internal tester
3. No 100-device limit
4. 90-day expiration vs 1-year for Ad Hoc

### 13.2 Enterprise Distribution
For larger deployments:
1. Requires $299/year Enterprise account
2. No device limit
3. Requires MDM for distribution
4. Only for organizations with 100+ employees

### 13.3 Development Builds
For rapid iteration:
1. Use SideStore or Sideloadly
2. 7-day expiration with free account
3. No device registration required
4. Good for development testing

## 14. Success Metrics

### 14.1 Pipeline Metrics
- **Build Success Rate**: Target > 95%
- **Average Build Time**: Target < 15 minutes
- **Test Coverage**: Target > 80%
- **Device Farm Pass Rate**: Target > 90%

### 14.2 Quality Metrics
- **Crash-Free Rate**: Target > 99.5%
- **Performance Score**: Target > 95/100
- **Accessibility Score**: Target 100%
- **Battery Life**: Target > 3 hours continuous use

### 14.3 Process Metrics
- **Time to Production**: < 30 minutes from commit
- **Rollback Time**: < 5 minutes
- **Mean Time to Recovery**: < 1 hour
- **Deployment Frequency**: Daily

## 15. Future Enhancements

### 15.1 Phase 2 (Q2 2025)
- Implement blue-green deployments
- Add automated rollback on test failure
- Integrate crash reporting (Bugsnag/Sentry)
- Add performance monitoring

### 15.2 Phase 3 (Q3 2025)
- Multi-region deployment for family sharing
- A/B testing framework
- Automated App Store submission (if desired)
- ML-based test prioritization

### 15.3 Phase 4 (Q4 2025)
- Self-hosted Mac mini for cost reduction
- Custom Device Farm for specialized tests
- Automated accessibility testing
- Voice testing automation

## Appendix A: Quick Start Commands

```bash
# Clone repository
git clone https://github.com/your-username/taiwan-mandarin-tree.git
cd taiwan-mandarin-tree

# Install dependencies
npm install
cd ios && pod install && cd ..

# Set up Fastlane
fastlane init
fastlane match init

# Register device
fastlane run register_device name:"iPad Pro" udid:"YOUR_UDID"

# Create Ad Hoc profile
fastlane match adhoc

# Build for Ad Hoc
fastlane build_adhoc

# Deploy CDK stack
npm install -g aws-cdk
cdk bootstrap
cdk deploy TaiwanMandarinCICDStack

# Trigger build
git tag -a v1.0.0 -m "First release"
git push origin v1.0.0
```

## Appendix B: Configuration Files

### B.1 Fastfile
```ruby
default_platform(:ios)

platform :ios do
  desc "Build Ad Hoc IPA"
  lane :build_adhoc do
    increment_build_number
    match(type: "adhoc")
    gym(
      export_method: "ad-hoc",
      output_directory: "./build"
    )
  end

  desc "Run tests"
  lane :test do
    scan(
      workspace: "ios/TaiwanMandarin.xcworkspace",
      devices: ["iPad Pro (12.9-inch) (6th generation)"],
      clean: true
    )
  end

  desc "Upload to Device Farm"
  lane :upload_to_device_farm do
    # Custom action to upload to AWS Device Farm
    sh("aws devicefarm create-upload ...")
  end
end
```

### B.2 Package.json Scripts
```json
{
  "scripts": {
    "ios:build": "cd ios && fastlane build_adhoc",
    "ios:test": "cd ios && fastlane test",
    "ios:deploy": "cd ios && fastlane deploy",
    "cicd:deploy": "cdk deploy --all",
    "cicd:destroy": "cdk destroy --all"
  }
}
```

## Appendix C: Device Farm Test Templates

### C.1 Smoke Test Suite
```python
# test_smoke.py
import unittest
from appium import webdriver

class SmokeTests(unittest.TestCase):
    def setUp(self):
        self.driver = webdriver.Remote(
            command_executor='http://127.0.0.1:4723/wd/hub',
            desired_capabilities={
                'platformName': 'iOS',
                'deviceName': 'iPad Pro',
                'app': 'TaiwanMandarin.ipa'
            }
        )
    
    def test_app_launches(self):
        assert self.driver.find_element_by_id('main-view')
    
    def test_voice_permission(self):
        # Test microphone permission request
        pass
    
    def test_offline_mode(self):
        # Test NATS local persistence
        pass
```

### C.2 Performance Test Suite
```javascript
// performance.test.js
describe('Performance Tests', () => {
  it('should maintain 120 FPS', async () => {
    const fps = await device.getFPS();
    expect(fps).toBeGreaterThanOrEqual(118);
  });
  
  it('should process voice in < 100ms', async () => {
    const startTime = Date.now();
    await triggerVoiceProcessing();
    const latency = Date.now() - startTime;
    expect(latency).toBeLessThan(100);
  });
});
```

---

*This PRD serves as the foundation for professional CI/CD implementation, ensuring reliable, tested, and secure deployment of the Taiwan Mandarin Learning System to private iPad Pro devices.*