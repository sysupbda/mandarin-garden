# Taiwan Mandarin Learning System - Onboarding Guide

## Welcome! 歡迎!

This comprehensive guide will help you set up and understand the Taiwan Mandarin Learning System, an ADHD-optimized, voice-controlled learning platform for iPad Pro M1+.

## Table of Contents

1. [System Overview](#system-overview)
2. [Prerequisites](#prerequisites)
3. [Initial Setup](#initial-setup)
4. [Service-by-Service Testing](#service-by-service-testing)
5. [Integration Verification](#integration-verification)
6. [Troubleshooting](#troubleshooting)

## System Overview

The Taiwan Mandarin Learning System consists of 7 integrated services that work together through NATS messaging:

```mermaid
graph TB
    NATS[NATS Event Bus<br/>PRD-001] --> ALL[All Services]
    
    subgraph Core Services
        Audio[Audio Service<br/>PRD-002]
        Pronunciation[Pronunciation<br/>PRD-003]
        Progress[Progress Service<br/>Central State]
    end
    
    subgraph Learning Features
        Scheduling[Scheduling<br/>PRD-004]
        Content[Content Input<br/>PRD-005]
    end
    
    subgraph Interactive
        Games[Voice Games<br/>PRD-006]
        Visual[3D Visualization<br/>PRD-007]
    end
    
    Audio --> Pronunciation
    Pronunciation --> Games
    Games --> Progress
    Progress --> Visual
    Content --> Scheduling
    Scheduling --> Progress
```

### Key Architecture Principles

1. **NATS as Indirection Layer**: All progress and state flows through NATS
2. **LLM-Powered Intelligence**: Claude and GPT-4 for content processing
3. **Voice-First Interface**: No manual controls in games
4. **ADHD Optimization**: 5-15 minute micro-sessions
5. **Taiwan-Specific**: Retroflex merger, no erhua, Bopomofo support

## Prerequisites

### Hardware Requirements
- iPad Pro 12.9" with M1 chip or newer
- iPadOS 18.6 or later
- Microphone access for voice control
- 500MB available storage

### Software Requirements
- Xcode 15.2 or later
- Swift 5.9+
- Node.js 20+ (for CDK)
- Python 3.11+ (for tests)
- Docker (for local NATS)

### API Keys Required
```bash
# Create .env file
cat > .env << EOF
CLAUDE_API_KEY=your_anthropic_api_key
OPENAI_API_KEY=your_openai_api_key
NATS_URL=nats://localhost:4222
NATS_USER=your_nats_user
NATS_PASSWORD=your_nats_password
EOF
```

## Initial Setup

### Step 1: Clone and Initialize

```bash
# Clone repository
git clone git@github.com:your-username/taiwan-mandarin-ios.git
cd taiwan-mandarin-ios

# Install dependencies
cd infrastructure/cdk
npm install
cd ../..

# Build Swift packages
cd src
swift build
cd ..
```

### Step 2: Start NATS Server

```bash
# Using Docker
docker run -d \
  --name nats-taiwan \
  -p 4222:4222 \
  -p 8222:8222 \
  nats:latest -js

# Verify NATS is running
curl http://localhost:8222/varz
```

### Step 3: Deploy AWS Infrastructure

```bash
cd infrastructure/cdk

# Configure AWS credentials
aws configure

# Bootstrap CDK (first time only)
cdk bootstrap

# Deploy infrastructure
cdk deploy TaiwanMandarinCICDStack

# Note the outputs:
# - ArtifactBucketName
# - PipelineUrl
# - DashboardUrl
```

### Step 4: Configure Secrets in AWS

```bash
# Update Apple credentials
aws secretsmanager put-secret-value \
  --secret-id taiwan-mandarin/apple-credentials \
  --secret-string '{
    "username": "your-apple-id",
    "password": "your-app-specific-password",
    "teamId": "your-team-id",
    "matchPassword": "your-match-password"
  }'

# Update LLM API keys
aws secretsmanager put-secret-value \
  --secret-id taiwan-mandarin/llm-api-keys \
  --secret-string '{
    "claudeApiKey": "your-claude-key",
    "openaiApiKey": "your-openai-key"
  }'
```

## Service-by-Service Testing

### PRD-001: NATS Integration Test

```python
# Test NATS connectivity
python tests/test_integration.py::TestPRD001_NATS -v

# Expected output:
# ✓ test_nats_connectivity PASSED
# ✓ test_message_publish PASSED
# ✓ test_jetstream_streams PASSED
```

Verify in NATS:
```bash
# Check streams
curl http://localhost:8222/jsz | jq '.streams'

# Should see:
# - LEARNING_PROGRESS
# - PRONUNCIATION_METRICS
# - USER_CONTENT
```

### PRD-002: Audio Service Test

```swift
// Test Taiwan accent rules
let audio = AudioService()
let result = await audio.applyTaiwanAccent("知道吃飯是好事")

// Expected: "z道c飯s好s"
// (zh→z, ch→c, sh→s transformations)
```

### PRD-003: Pronunciation Analysis Test

```swift
// Test pronunciation scoring
let pronunciation = PronunciationService()
try await pronunciation.analyzePronunciation(
    targetText: "你好"
) { result in
    print("Accuracy: \(result.overallScore)%")
    print("Movement speed: \(result.movementSpeed)")
}

// Verify < 100ms latency
assert(result.latency < 0.1)
```

### PRD-004: Scheduling System Test

```swift
// Test ADHD-optimized sessions
let scheduler = SchedulingService()
let session = try await scheduler.getNextSession()

print("Session duration: \(session.duration) minutes")
print("Words: \(session.words.count)")

// Verify 5-15 minute sessions
assert(5...15 ~= session.duration)
```

### PRD-005: Content Input Test

```swift
// Test OCR
let content = ContentInputService()
let image = UIImage(named: "test-menu")!
let result = try await content.processImage(image)

print("OCR confidence: \(result.confidence)")
// Verify 90%+ accuracy
assert(result.confidence >= 0.9)
```

### PRD-006: Voice Games Test

```swift
// Test voice control
let gameEngine = VoiceGameEngine()
let scene = SKScene()
let snake = gameEngine.createSnakeGame(scene: scene)

try await gameEngine.startVoiceControl()

// Pronunciation accuracy → movement mapping
// 95%+ = 2.0x speed
// 90-95% = 1.5x speed
// 80-90% = 1.0x speed
```

### PRD-007: 3D Visualization Test

```swift
// Test rendering performance
let sceneView = SCNView()
let visualization = VisualizationEngine(sceneView: sceneView)

await visualization.updateProgress(ProgressData(
    overallProgress: 0.5,
    wordsLearned: 100,
    perfectPronunciations: 25
))

// Verify 120 FPS on ProMotion
assert(visualization.frameCounter.meetsTarget)
```

## Integration Verification

### Full System Test

```bash
# Run complete integration test suite
python tests/test_integration.py -v

# Expected: All tests pass
# ✓ 30+ tests passed
```

### Progress Flow Test

1. Start a learning session
2. Complete pronunciation exercises
3. Play voice-controlled games
4. Verify progress updates in 3D visualization
5. Check NATS for all events

```bash
# Monitor NATS events
nats sub "progress.>"

# You should see:
# - progress.word.completed
# - progress.pronunciation
# - progress.game.completed
# - progress.session.completed
```

### Cross-Device Sync Test

1. Install on two devices
2. Complete activities on Device A
3. Verify sync to Device B within 2 seconds

## Performance Benchmarks

Run performance tests to verify all PRD requirements:

```bash
# Run performance benchmarks
python tests/test_integration.py::TestPerformanceBenchmarks -v

# Key metrics to verify:
# ✓ Voice latency < 100ms
# ✓ 120 FPS rendering
# ✓ Memory < 200MB GPU
# ✓ Battery < 5% per hour
# ✓ Sync < 2 seconds
```

## Troubleshooting

### Common Issues

#### NATS Connection Failed
```bash
# Check NATS is running
docker ps | grep nats

# Restart if needed
docker restart nats-taiwan

# Check logs
docker logs nats-taiwan
```

#### LLM API Errors
```bash
# Verify API keys
echo $CLAUDE_API_KEY
echo $OPENAI_API_KEY

# Test Claude API
curl https://api.anthropic.com/v1/messages \
  -H "x-api-key: $CLAUDE_API_KEY" \
  -H "anthropic-version: 2023-06-01"
```

#### Low FPS on iPad
- Ensure iPad Pro M1 or newer
- Check ProMotion is enabled in Settings
- Reduce flower count in visualization
- Verify Metal acceleration is active

#### Voice Recognition Issues
- Check microphone permissions
- Ensure quiet environment
- Verify zh-TW locale is set
- Test with simple words first (你好, 謝謝)

### Debug Commands

```bash
# View NATS streams
nats stream ls

# Check message counts
nats stream info LEARNING_PROGRESS

# Monitor all events
nats sub ">"

# View AWS pipeline status
aws codepipeline get-pipeline-state \
  --name taiwan-mandarin-pipeline

# Check Device Farm results
aws devicefarm list-runs \
  --arn $PROJECT_ARN
```

## Next Steps

1. **Customize Content**: Add your own vocabulary lists
2. **Adjust Difficulty**: Modify scheduling parameters for your level
3. **Create Themes**: Design custom 3D visualization themes
4. **Add Games**: Extend the voice game engine with new game types
5. **Share Progress**: Export your learning data

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review test results in `tests/test_integration.py`
3. Monitor NATS events for debugging
4. Check CloudWatch logs in AWS Console

## Appendix: Quick Reference

### Key Files
- `src/Sources/TaiwanMandarinCore/Services/` - All service implementations
- `infrastructure/cdk/` - AWS infrastructure
- `tests/test_integration.py` - Comprehensive tests
- `.env` - Environment configuration

### Key Commands
```bash
# Build
swift build

# Test
swift test
python tests/test_integration.py

# Deploy
cdk deploy

# Monitor
nats sub "progress.>"
```

### Performance Targets
- Voice latency: < 100ms
- Frame rate: 120 FPS
- Memory: < 200MB GPU
- Battery: < 5% per hour
- Sync: < 2 seconds
- OCR accuracy: > 90%
- Transcription: > 85%

---

*Congratulations! You've successfully onboarded to the Taiwan Mandarin Learning System. 加油! (jiāyóu - keep going!)*