# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a comprehensive Taiwan Mandarin learning system designed for an ADHD learner who speaks English, French, German, and Persian. The system consists of seven integrated services (PRD-001 through PRD-007) that work together to create an immersive, voice-controlled learning experience optimized for iPad Pro M1+ with iPadOS 18.6+.

## System Architecture

### Service Integration Map
```
PRD-001 (NATS Persistence) ← → All Services (Data Layer)
PRD-002 (Audio Playback) ← → PRD-003 (Pronunciation Analysis)
PRD-004 (Scheduling) ← → PRD-005 (Content Input)
PRD-006 (Voice Games) ← → PRD-007 (3D Visualization)
```

### Core Services

#### PRD-001: NATS Leaf Node Integration
- **Purpose**: Offline-first data persistence with cloud sync
- **Key Components**: JetStream, message schemas, sync protocol
- **Integration**: Publishes all learning events, pronunciation metrics
- **Performance**: < 1ms local publish, < 5s sync on reconnection

#### PRD-002: Taiwan Mandarin Audio Service
- **Purpose**: Generate authentic Taiwan-accented speech
- **Key Components**: LLM TTS, pronunciation rules engine, Bopomofo mapping
- **Taiwan Rules**: zh→z, sh→s, ch→c transformations, erhua reduction
- **Performance**: < 500ms generation for sentences

#### PRD-003: Pronunciation Analysis Engine
- **Purpose**: Real-time pronunciation accuracy scoring
- **Key Components**: Multi-engine analysis, tone detection, visual feedback
- **Performance**: < 100ms latency, 85%+ tone accuracy
- **Taiwan Specifics**: Accepts regional variations as correct

#### PRD-004: Intelligent Scheduling System
- **Purpose**: ADHD-optimized spaced repetition
- **Key Components**: Modified SM-2, HSK frequency weighting, micro-sessions
- **ADHD Features**: 5-15 minute sessions, attention curve adaptation
- **Sync**: Cross-device via NATS within 2 seconds

#### PRD-005: Content Input System
- **Purpose**: Multi-modal content acquisition
- **Key Components**: Journal processing, audio transcription, OCR
- **LLM Integration**: Claude/GPT-4 for parsing and extraction
- **Accuracy**: 90%+ OCR for traditional Chinese, 85%+ audio transcription

#### PRD-006: Voice-Guided Game Engine
- **Purpose**: Pronunciation-controlled gameplay (no manual controls)
- **Key Components**: Continuous voice processing, movement mapping
- **Games**: Voice Snake, Voice Pacman, Voice Tower Defense
- **Performance**: < 100ms voice-to-movement latency
- **Accuracy Mapping**: 0-60% = no move, 60-80% = slow, 80-95% = normal, 95%+ = boost

#### PRD-007: 3D Progress Visualization
- **Purpose**: Motivational progress tracking with stunning visuals
- **Key Components**: Growing tree, flower field, particle effects
- **Hardware**: iPad Pro M1+ optimization, ProMotion 120Hz, HDR/P3 color
- **Performance**: Consistent 120 FPS with Metal acceleration

## Key Requirements

### Hardware & Platform
- **Target Device**: iPad Pro 12.9" with M1 chip or newer
- **OS**: iPadOS 18.6 or later
- **Display**: ProMotion 120Hz, P3 wide color gamut, HDR support
- **Storage**: 500MB available space
- **RAM**: 8GB minimum (M1 base model)

### Core Features
- **Voice Control Everything**: Games controlled entirely by pronunciation
- **No Manual Input**: Voice accuracy directly drives character movement
- **3D Visual Feedback**: Real-time tree growth, flower spawning
- **Multi-Modal Input**: Journal entries, street audio, menu photos
- **Offline-First**: NATS leaf node for local persistence
- **Taiwan Pronunciation**: Specific accent rules and Bopomofo

### Game Mechanics

#### Voice Snake (PRD-006)
- Navigate by pronouncing directional words
- Snake grows when collecting word beacons
- Speed controlled by pronunciation accuracy
- Hexagonal grid for smoother movement

#### Voice Pacman (PRD-006)
- Choose paths at intersections with word pronunciation
- Pellets contain vocabulary challenges
- Ghost avoidance through quick pronunciation
- Power-ups from perfect accuracy streaks

#### Voice Tower Defense (PRD-006)
- Cast spells by pronouncing vocabulary
- Spell power based on pronunciation accuracy
- Different words for different spell types
- Chain combos with consecutive correct pronunciations

#### Movement Mapping
- **0-60% accuracy**: No movement (struggle animation)
- **60-70% accuracy**: 30% movement speed
- **70-80% accuracy**: 60% movement speed
- **80-90% accuracy**: Normal movement
- **90-95% accuracy**: 150% movement + particles
- **95%+ accuracy**: 200% movement + special effects

### Learning Modes
- **Continuous Voice Mode**: Always listening during gameplay
- **Word Beacon Navigation**: Words appear as navigational targets
- **Pronunciation Quality Feedback**: Real-time visual and audio
- **Adaptive Difficulty**: Word placement based on performance
- **Combo System**: Streak multipliers for consecutive successes

### Technical Architecture

#### Rendering Pipeline
- **Framework**: WebGL 2.0/Three.js with Metal acceleration
- **Target FPS**: 120 on ProMotion displays
- **LOD System**: 4 levels (high, medium, low, billboard)
- **Instancing**: Up to 50,000 flowers with GPU instancing
- **Compute Shaders**: Particle systems and terrain generation

#### Voice Processing Pipeline
- **Capture**: Web Audio API with AudioWorklet
- **Sample Rate**: 16kHz for speech
- **Window Size**: 16ms (256 samples)
- **Latency Target**: < 100ms end-to-end
- **Worker Pool**: Parallel processing across CPU cores

#### Data Pipeline
- **Local**: NATS leaf node → JetStream
- **Storage**: IndexedDB for web, Core Data for native
- **Sync**: Automatic on reconnection
- **Schemas**: Protobuf for efficiency
- **Retention**: 365 days for progress, 90 days for metrics

#### LLM Integration
- **Providers**: Claude (primary), GPT-4 (fallback)
- **Uses**: TTS generation, content parsing, OCR
- **Caching**: Local cache for common requests
- **Fallback**: Open-source models for offline

## Development Commands

### Service-Specific Commands
```bash
# PRD-001: NATS Setup
docker-compose up -d nats    # Start local NATS server
npm run nats:test            # Test NATS connectivity

# PRD-002: Audio Service
npm run audio:generate        # Generate test audio
npm run audio:test-taiwan     # Test Taiwan accent rules

# PRD-003: Pronunciation
npm run pronunciation:calibrate  # Calibrate mic input
npm run pronunciation:test       # Test analysis engine

# PRD-004: Scheduling
npm run schedule:simulate     # Simulate spaced repetition
npm run schedule:sync         # Test cross-device sync

# PRD-005: Content Input
npm run ocr:test             # Test OCR on sample images
npm run transcribe:test      # Test audio transcription

# PRD-006: Voice Games
npm run game:voice-test      # Test voice controls
npm run game:calibrate       # Calibrate voice sensitivity

# PRD-007: 3D Visualization
npm run 3d:benchmark         # Test rendering performance
npm run 3d:preview           # Preview tree growth
```

### Development Setup
```bash
# Install dependencies
npm install

# Set up environment
cp .env.example .env
# Add LLM API keys to .env

# Start development server
npm run dev

# Run with ProMotion simulator
npm run dev:120hz

# Build for production
npm run build:ipad
```

## Technical Considerations

### Performance Optimization
- Use Metal shaders for particle effects
- Implement GPU instancing for flowers
- WebAssembly for critical voice processing
- Worker threads for parallel analysis
- Offscreen canvas for background rendering

### ADHD Optimizations
- Micro-sessions (5 minutes) for quick engagement
- Instant visual feedback (< 100ms)
- Continuous rewards and particles
- No menu navigation during gameplay
- Voice-only controls to maintain flow

### Taiwan Mandarin Specifics
- Retroflex merger: zh/ch/sh → z/c/s
- Erhua reduction: 兒化音 minimized
- Neutral tone handling: 輕聲 patterns
- Local vocabulary: 計程車 not 出租車
- Bopomofo primary, Pinyin secondary

### Data Architecture
- **Events**: Every action published to NATS
- **Streams**: LEARNING_PROGRESS, PRONUNCIATION_METRICS, USER_CONTENT
- **Retention**: Configurable per stream
- **Backup**: Automatic export to cloud storage
- **Privacy**: Local-first, optional cloud sync

## Development Priorities

1. **Voice Control Core**: Implement continuous voice processing pipeline
2. **Basic Game Loop**: Voice Snake with word beacons
3. **3D Tree System**: Basic growth with particles
4. **NATS Integration**: Local persistence setup
5. **Pronunciation Analysis**: Taiwan-specific accuracy
6. **Content Input**: Journal and OCR systems
7. **Scheduling Engine**: ADHD-optimized repetition
8. **Full Game Suite**: Pacman and Tower Defense
9. **Advanced Graphics**: HDR, ray tracing (M2+)
10. **Polish**: Achievements, social features

## Testing Strategy

### Unit Tests
- Voice processing accuracy
- Movement mapping calculations
- Scheduling algorithm correctness
- Taiwan pronunciation rules

### Integration Tests
- Service communication via NATS
- LLM API fallback mechanisms
- Cross-device synchronization
- Audio playback quality

### Performance Tests
- 120 FPS consistency
- Voice latency < 100ms
- Memory usage < 200MB GPU
- Battery life > 3 hours

### User Tests
- ADHD engagement metrics
- Pronunciation improvement tracking
- Game difficulty progression
- Visual appeal ratings

## Known Constraints

- Requires iPad Pro M1+ for full features
- LLM APIs require internet connection
- Initial download ~500MB
- Microphone permission required
- Best with quiet environment

## PRD References

- **PRD-001**: NATS Integration - Data persistence layer
- **PRD-002**: Audio Playback - Taiwan Mandarin TTS
- **PRD-003**: Pronunciation Analysis - Real-time scoring
- **PRD-004**: Scheduling System - Spaced repetition
- **PRD-005**: Content Input - Multi-modal acquisition
- **PRD-006**: Voice Games - Pronunciation-controlled gameplay
- **PRD-007**: 3D Visualization - Progress tracking visuals
- Only publish to private repos