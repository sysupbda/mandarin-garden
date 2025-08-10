# PRD-006a: Voice-Guided Game Engine

## Executive Summary
This PRD defines a revolutionary voice-controlled game engine where pronunciation quality directly drives gameplay. Instead of manual controls, learners navigate games by pronouncing Taiwan Mandarin words correctly, creating seamless integration between learning and playing that maintains flow state for ADHD learners.

## 1. Overview

### 1.1 Purpose
Create a game engine where voice pronunciation IS the control mechanism, eliminating the separation between gameplay and learning. Players guide characters by pronouncing words that appear as navigational beacons, with accuracy determining movement speed and success.

### 1.2 Scope
- Continuous voice recognition and analysis pipeline
- Pronunciation-to-movement mapping system
- Voice-guided game plugins (Snake, Pacman, Tower Defense)
- Adaptive word placement algorithms
- Real-time visual and audio feedback
- Performance optimization for voice processing

## 2. User Stories

### 2.1 Core User Stories
- **US-001**: As a learner, I want to control games entirely through pronunciation
- **US-002**: As an ADHD learner, I want continuous engagement without mode switching
- **US-003**: As a learner, I want immediate feedback on my pronunciation through gameplay
- **US-004**: As a learner, I want natural repetition through game progression
- **US-005**: As a learner, I want words to guide me toward objectives
- **US-006**: As a learner, I want my pronunciation quality to affect game success

### 2.2 Acceptance Criteria
- Voice recognition latency < 100ms
- Smooth movement based on pronunciation accuracy
- No manual controls required
- Natural word repetition through gameplay
- Clear visual guidance showing word targets

## 3. Functional Requirements

### 3.0 Service Integration Overview

This voice-guided game engine integrates with all major services defined in other PRDs:

#### Integration Points:
```typescript
interface ServiceIntegrations {
  // PRD-001: NATS Data Persistence
  natsService: {
    publisher: NATSEventPublisher;
    streams: ['LEARNING_PROGRESS', 'PRONUNCIATION_METRICS'];
    persistence: 'game.events.*';
  };
  
  // PRD-002: Taiwan Mandarin Audio
  audioService: {
    tts: AudioGenerationService;
    pronunciationEngine: TaiwanPronunciationEngine;
    playback: AudioPlayer;
  };
  
  // PRD-003: Pronunciation Analysis
  pronunciationService: {
    analyzer: PronunciationAnalyzer;
    toneDetector: MandarinToneAnalyzer;
    feedbackGenerator: ImprovementEngine;
  };
  
  // PRD-004: Intelligent Scheduling
  schedulingService: {
    scheduler: IntelligentScheduler;
    sessionPlanner: SessionPlanner;
    adaptiveLearning: AdaptiveLearningEngine;
  };
  
  // PRD-005: Content Input
  contentService: {
    vocabularyExtractor: SmartVocabularyExtractor;
    journalProcessor: JournalProcessor;
    imageOCR: TraditionalChineseOCR;
  };
  
  // PRD-007: 3D Visualization
  visualizationService: {
    tree3D: Tree3D;
    flowerField: FlowerField;
    particleSystem: ParticleEffectSystem;
    lightingSystem: DynamicLightingSystem;
  };
}
```

### 3.1 Voice Control Architecture

#### 3.1.1 Continuous Voice Processing Pipeline
```typescript
interface VoiceControlSystem {
  // Core voice processing
  pipeline: {
    audioCapture: ContinuousAudioCapture;
    voiceActivityDetection: VAD;
    pronunciationAnalyzer: RealtimeAnalyzer;
    accuracyCalculator: AccuracyEngine;
    movementMapper: MovementCalculator;
  };
  
  // Processing configuration
  config: {
    sampleRate: 16000;
    windowSize: 256;  // ~16ms at 16kHz
    hopSize: 128;     // 50% overlap
    bufferSize: 2048; // ~128ms lookahead
    smoothing: 0.3;   // Smooth accuracy variations
  };
  
  // Real-time feedback
  feedback: {
    latency: number;  // Target < 100ms
    confidence: number;
    currentWord: LearningWord | null;
    accuracyStream: Float32Array;
  };
}

class ContinuousVoiceProcessor {
  private audioContext: AudioContext;
  private analyser: AnalyserNode;
  private processor: AudioWorkletNode;
  private currentTarget: WordTarget | null = null;
  
  // Integration with other PRD services
  private pronunciationEngine: PronunciationAnalyzer; // PRD-003
  private audioService: AudioGenerationService; // PRD-002
  private schedulingSystem: IntelligentScheduler; // PRD-004
  private natsService: NATSEventPublisher; // PRD-001
  
  async initialize(): Promise<void> {
    // Low-latency audio context
    this.audioContext = new AudioContext({
      latencyHint: 'interactive',
      sampleRate: 16000
    });
    
    // Load audio worklet for real-time processing
    await this.audioContext.audioWorklet.addModule(
      'voice-processor.js'
    );
    
    // Create processing chain
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        sampleRate: 16000
      }
    });
    
    const source = this.audioContext.createMediaStreamSource(stream);
    this.processor = new AudioWorkletNode(
      this.audioContext,
      'voice-processor'
    );
    
    source.connect(this.processor);
    
    // Handle processed audio chunks
    this.processor.port.onmessage = (event) => {
      this.processVoiceChunk(event.data);
    };
  }
  
  private async processVoiceChunk(data: VoiceChunk): Promise<void> {
    if (!this.currentTarget) return;
    
    // Use PRD-003 pronunciation engine for analysis
    const result = await this.pronunciationEngine.analyze(
      data.audio,
      this.currentTarget.word.traditional,
      { mode: 'realtime', taiwanAccent: true }
    );
    
    const accuracy = result.overallScore / 100;
    
    // Smooth accuracy to prevent jitter
    const smoothedAccuracy = this.smoothAccuracy(accuracy);
    
    // Calculate movement
    const movement = this.calculateMovement(smoothedAccuracy);
    
    // Emit movement event
    this.emit('movement', {
      accuracy: smoothedAccuracy,
      distance: movement,
      word: this.currentTarget.word,
      timestamp: data.timestamp,
      toneAccuracy: result.tones, // From PRD-003
      phonemeDetails: result.phonemes // From PRD-003
    });
    
    // Publish to NATS for persistence (PRD-001)
    await this.natsService.publish(
      'game.pronunciation.attempt',
      {
        wordId: this.currentTarget.word.id,
        accuracy: smoothedAccuracy,
        timestamp: data.timestamp,
        gameContext: this.getGameContext()
      }
    );
  }
  
  setTarget(word: LearningWord): void {
    this.currentTarget = {
      word,
      phonemes: this.extractPhonemes(word),
      expectedDuration: this.estimateDuration(word),
      startTime: performance.now()
    };
  }
}
```

#### 3.1.2 Pronunciation-to-Movement Mapping
```typescript
interface MovementMapping {
  // Accuracy thresholds
  thresholds: {
    perfect: 0.95;   // Bonus movement
    excellent: 0.90; // Full movement
    good: 0.80;     // Normal movement
    acceptable: 0.70; // Reduced movement
    minimum: 0.60;   // Minimal movement
    failed: 0.0;     // No movement
  };
  
  // Movement calculation
  calculate(accuracy: number): MovementResult;
  
  // Special mechanics
  mechanics: {
    combo: ComboSystem;
    boost: BoostSystem;
    penalty: PenaltySystem;
  };
}

class AccuracyMovementMapper implements MovementMapping {
  private comboStreak: number = 0;
  private lastAccuracy: number = 0;
  
  calculate(accuracy: number): MovementResult {
    // Base movement calculation
    let distance = 0;
    let speed = 0;
    
    if (accuracy >= this.thresholds.perfect) {
      distance = 1.5; // 150% movement
      speed = 2.0;
      this.comboStreak++;
      
      // Perfect pronunciation effects
      return {
        distance,
        speed,
        effect: 'perfect',
        combo: this.comboStreak,
        particles: this.createPerfectParticles(),
        sound: 'perfect_chime.mp3',
        bonus: {
          points: 100 * this.comboStreak,
          powerup: this.comboStreak > 3 ? 'speed_boost' : null
        }
      };
      
    } else if (accuracy >= this.thresholds.excellent) {
      distance = 1.0; // Full movement
      speed = 1.5;
      this.comboStreak++;
      
    } else if (accuracy >= this.thresholds.good) {
      distance = 0.8; // 80% movement
      speed = 1.2;
      this.maintainCombo();
      
    } else if (accuracy >= this.thresholds.acceptable) {
      distance = 0.6; // 60% movement
      speed = 1.0;
      this.comboStreak = Math.max(0, this.comboStreak - 1);
      
    } else if (accuracy >= this.thresholds.minimum) {
      distance = 0.3; // 30% movement
      speed = 0.8;
      this.comboStreak = 0;
      
    } else {
      // Failed pronunciation
      distance = 0;
      speed = 0;
      this.comboStreak = 0;
      
      return {
        distance: 0,
        speed: 0,
        effect: 'failed',
        combo: 0,
        particles: this.createFailParticles(),
        sound: 'try_again.mp3',
        feedback: this.generateHint(accuracy)
      };
    }
    
    // Apply combo multiplier
    if (this.comboStreak > 0) {
      const comboMultiplier = 1 + (this.comboStreak * 0.1);
      distance *= comboMultiplier;
      speed *= Math.min(2, 1 + (this.comboStreak * 0.05));
    }
    
    return {
      distance,
      speed,
      effect: this.getEffect(accuracy),
      combo: this.comboStreak,
      particles: this.createParticles(accuracy),
      sound: this.getSound(accuracy)
    };
  }
  
  private createPerfectParticles(): ParticleEffect {
    return {
      type: 'burst',
      count: 50,
      color: 0xFFD700, // Gold
      size: 0.2,
      velocity: 2,
      lifetime: 1000,
      emissionPattern: 'sphere'
    };
  }
}
```

### 3.2 Voice-Guided Game Mechanics

#### 3.2.1 Word Beacon System
```typescript
interface WordBeacon {
  // Word display in game world
  display: {
    position: Vector3D;
    word: LearningWord;
    displayMode: 'traditional' | 'bopomofo' | 'meaning';
    size: number;
    color: THREE.Color;
    glow: number;
  };
  
  // Interaction properties
  interaction: {
    activationDistance: number;
    requiredAccuracy: number;
    attemptsAllowed: number;
    timeLimit?: number;
  };
  
  // Visual feedback
  feedback: {
    pulseRate: number;      // Increases as player approaches
    glowIntensity: number;  // Based on distance
    particleEmission: boolean;
    audioGuidance: boolean;
  };
}

class WordBeaconManager {
  private beacons: Map<string, WordBeacon> = new Map();
  private activeBeacon: WordBeacon | null = null;
  private pathPlanner: PathPlanner;
  
  createNavigationPath(
    start: Vector3D,
    goal: Vector3D,
    words: LearningWord[]
  ): WordBeacon[] {
    // Calculate optimal path
    const path = this.pathPlanner.findPath(start, goal);
    
    // Distribute words along path
    const beacons: WordBeacon[] = [];
    const segmentLength = path.length / words.length;
    
    words.forEach((word, index) => {
      const position = path.getPointAt(index * segmentLength);
      
      const beacon = this.createBeacon({
        word,
        position,
        
        // Adaptive difficulty
        requiredAccuracy: this.calculateRequiredAccuracy(word),
        
        // Visual prominence based on importance
        size: this.calculateSize(word.importance),
        glow: this.calculateGlow(word.difficulty),
        
        // Navigation hints
        showArrow: index === 0,
        showDistance: true,
        
        // Audio cues
        audioGuidance: word.isNew
      });
      
      beacons.push(beacon);
      this.beacons.set(word.id, beacon);
    });
    
    return beacons;
  }
  
  updateBeacons(playerPosition: Vector3D): void {
    this.beacons.forEach(beacon => {
      const distance = beacon.display.position.distanceTo(playerPosition);
      
      // Update visual feedback based on proximity
      beacon.feedback.pulseRate = this.calculatePulseRate(distance);
      beacon.feedback.glowIntensity = this.calculateGlowIntensity(distance);
      
      // Activate nearest beacon
      if (distance < beacon.interaction.activationDistance) {
        this.activateBeacon(beacon);
      }
      
      // Visual effects for active beacon
      if (beacon === this.activeBeacon) {
        beacon.display.glow = Math.sin(Date.now() * 0.005) * 0.5 + 1;
        this.createProximityParticles(beacon, distance);
      }
    });
  }
  
  private activateBeacon(beacon: WordBeacon): void {
    if (this.activeBeacon !== beacon) {
      this.activeBeacon = beacon;
      
      // Start listening for this word
      this.voiceProcessor.setTarget(beacon.display.word);
      
      // Show pronunciation guide
      this.showPronunciationGuide(beacon.display.word);
      
      // Play audio example if needed
      if (beacon.feedback.audioGuidance) {
        this.playAudioExample(beacon.display.word);
      }
    }
  }
}
```

#### 3.2.2 Voice-Guided Movement System
```typescript
interface VoiceMovementController {
  // Movement state
  state: {
    currentPosition: Vector3D;
    targetBeacon: WordBeacon;
    velocity: Vector3D;
    isMoving: boolean;
    movementQueue: Movement[];
  };
  
  // Movement mechanics
  mechanics: {
    baseSpeed: number;
    acceleration: number;
    deceleration: number;
    turnSpeed: number;
    smoothing: number;
  };
  
  // Voice-driven updates
  onVoiceInput(accuracy: number): void;
  update(deltaTime: number): void;
}

class CharacterMovementController implements VoiceMovementController {
  private character: GameCharacter;
  private smoothedVelocity: Vector3D = new Vector3D();
  
  onVoiceInput(accuracy: number): void {
    if (!this.state.targetBeacon) return;
    
    // Calculate movement from accuracy
    const movement = this.movementMapper.calculate(accuracy);
    
    if (movement.distance > 0) {
      // Calculate direction to beacon
      const direction = this.state.targetBeacon.display.position
        .clone()
        .sub(this.state.currentPosition)
        .normalize();
      
      // Apply movement
      const displacement = direction.multiplyScalar(
        movement.distance * this.mechanics.baseSpeed
      );
      
      // Queue smooth movement
      this.queueMovement({
        displacement,
        duration: 1000 / movement.speed,
        easing: 'easeOutQuad',
        onComplete: () => this.checkBeaconReached()
      });
      
      // Visual feedback
      this.createMovementTrail(movement.effect);
      
      // Audio feedback
      this.playMovementSound(movement.sound);
      
      // Update character animation
      this.character.setAnimation('move', movement.speed);
    } else {
      // Failed pronunciation - show struggle
      this.character.setAnimation('struggle');
      this.showPronunciationHint();
    }
  }
  
  update(deltaTime: number): void {
    // Process movement queue
    if (this.state.movementQueue.length > 0) {
      const movement = this.state.movementQueue[0];
      
      // Interpolate position
      const t = Math.min(1, movement.elapsed / movement.duration);
      const easedT = this.applyEasing(t, movement.easing);
      
      const frameDisplacement = movement.displacement
        .clone()
        .multiplyScalar(easedT - movement.lastT);
      
      this.state.currentPosition.add(frameDisplacement);
      this.character.setPosition(this.state.currentPosition);
      
      movement.elapsed += deltaTime;
      movement.lastT = easedT;
      
      // Complete movement
      if (movement.elapsed >= movement.duration) {
        this.state.movementQueue.shift();
        movement.onComplete?.();
      }
    }
    
    // Update character orientation
    if (this.state.velocity.length() > 0.01) {
      const targetRotation = Math.atan2(
        this.state.velocity.z,
        this.state.velocity.x
      );
      
      this.character.rotation.y = this.lerpAngle(
        this.character.rotation.y,
        targetRotation,
        this.mechanics.turnSpeed * deltaTime
      );
    }
  }
  
  private checkBeaconReached(): void {
    if (!this.state.targetBeacon) return;
    
    const distance = this.state.currentPosition.distanceTo(
      this.state.targetBeacon.display.position
    );
    
    if (distance < 1.0) {
      // Beacon reached!
      this.consumeBeacon(this.state.targetBeacon);
      
      // Find next beacon
      const nextBeacon = this.findNextBeacon();
      if (nextBeacon) {
        this.state.targetBeacon = nextBeacon;
        this.voiceProcessor.setTarget(nextBeacon.display.word);
      } else {
        // Level complete!
        this.onLevelComplete();
      }
    }
  }
}
```

### 3.3 Voice-Guided Game Implementations

#### 3.3.1 Voice Snake Game
```typescript
class VoiceSnakeGame implements VoiceGamePlugin {
  metadata = {
    id: 'voice-snake',
    name: 'Pronunciation Snake',
    description: 'Guide your snake by pronouncing words correctly'
  };
  
  private snake: Snake;
  private wordPath: WordBeacon[];
  private currentWordIndex: number = 0;
  private grid: HexGrid; // Hexagonal grid for more directions
  
  // Service integrations
  private audioService: TaiwanPronunciationEngine; // PRD-002
  private schedulingSystem: SessionPlanner; // PRD-004
  private progressTracker: NATSEventPublisher; // PRD-001
  private contentLoader: SmartVocabularyExtractor; // PRD-005
  
  initialize(config: GameConfig): void {
    // Create hexagonal grid for smoother movement
    this.grid = new HexGrid(config.gridSize);
    
    // Initialize snake
    this.snake = new Snake({
      startPosition: this.grid.getCenter(),
      length: 3,
      speed: 0 // Speed controlled by voice
    });
    
    // Generate word path to goal
    this.generateWordPath();
  }
  
  private async generateWordPath(): Promise<void> {
    // Use PRD-004 scheduling system to get appropriate words
    const session = await this.schedulingSystem.generateDailySession(
      this.userProfile,
      this.getDueItems()
    );
    const words = session.items.map(item => item.word);
    
    // Create optimal path through grid
    const goal = this.placeGoal();
    const pathCells = this.grid.findPath(
      this.snake.head,
      goal
    );
    
    // Place words along path
    this.wordPath = [];
    const wordsPerSegment = Math.ceil(words.length / pathCells.length);
    
    pathCells.forEach((cell, index) => {
      const word = words[Math.min(index, words.length - 1)];
      
      const beacon = this.createWordBeacon({
        word,
        position: this.grid.cellToWorld(cell),
        
        // Visual indicators
        displayMode: this.getDisplayMode(word),
        color: this.getDifficultyColor(word.difficulty),
        
        // Show direction to next beacon
        showArrow: true,
        arrowTarget: pathCells[index + 1] || goal
      });
      
      this.wordPath.push(beacon);
    });
    
    // Activate first beacon
    this.activateBeacon(this.wordPath[0]);
  }
  
  async onVoiceInput(accuracy: number, pronunciationResult?: PronunciationResult): Promise<void> {
    const currentBeacon = this.wordPath[this.currentWordIndex];
    if (!currentBeacon) return;
    
    // Move snake based on accuracy
    const movement = this.calculateMovement(accuracy);
    
    // Play feedback audio (PRD-002)
    if (accuracy > 0.9) {
      await this.audioService.generateAudio(
        '太棒了！', 
        { speed: 1.0, voice: 'encouraging' }
      );
    }
    
    if (movement.distance > 0) {
      // Move snake toward beacon
      const direction = this.grid.getDirection(
        this.snake.head,
        currentBeacon.position
      );
      
      const steps = Math.floor(movement.distance);
      for (let i = 0; i < steps; i++) {
        this.snake.move(direction);
        
        // Check if beacon reached
        if (this.snake.head.equals(currentBeacon.position)) {
          this.collectBeacon(currentBeacon);
          break;
        }
      }
      
      // Visual feedback
      this.createMovementParticles(movement.effect);
      
      // Update snake appearance based on combo
      if (movement.combo > 0) {
        this.snake.setGlow(movement.combo * 0.2);
        this.snake.setSpeed(1 + movement.combo * 0.1);
      }
    } else {
      // Show pronunciation hint
      this.showHint(currentBeacon.display.word);
      
      // Snake shows frustration
      this.snake.wiggle();
    }
  }
  
  private async collectBeacon(beacon: WordBeacon): Promise<void> {
    // Snake grows
    this.snake.grow();
    
    // Visual celebration
    this.createCollectionEffect(beacon);
    
    // Update learning progress (PRD-004)
    await this.schedulingSystem.recordSuccess(beacon.display.word);
    
    // Persist to NATS (PRD-001)
    await this.progressTracker.publish('learning.word.collected', {
      word: beacon.display.word,
      gameId: this.metadata.id,
      accuracy: this.lastAccuracy,
      timestamp: Date.now()
    });
    
    // Move to next word
    this.currentWordIndex++;
    
    if (this.currentWordIndex < this.wordPath.length) {
      // Activate next beacon
      this.activateBeacon(this.wordPath[this.currentWordIndex]);
    } else {
      // Reached goal!
      this.onGoalReached();
    }
  }
  
  private onGoalReached(): void {
    // Celebration effects
    this.createFireworks();
    this.playVictorySound();
    
    // Show performance summary
    this.showSummary({
      wordsLearned: this.wordPath.length,
      accuracy: this.getAverageAccuracy(),
      time: this.getElapsedTime(),
      combo: this.getMaxCombo()
    });
    
    // Next level
    this.level++;
    this.generateWordPath();
  }
}
```

#### 3.3.2 Voice Pacman Game
```typescript
class VoicePacmanGame implements VoiceGamePlugin {
  metadata = {
    id: 'voice-pacman',
    name: 'Word Maze Navigator',
    description: 'Navigate mazes by pronouncing directional words'
  };
  
  private pacman: Pacman;
  private maze: Maze;
  private intersectionWords: Map<Position, DirectionalWords>;
  private pellets: WordPellet[];
  
  initialize(config: GameConfig): void {
    // Generate maze
    this.maze = new MazeGenerator().generate(config.mazeSize);
    
    // Place Pacman
    this.pacman = new Pacman({
      position: this.maze.getStartPosition(),
      speed: 0 // Controlled by voice
    });
    
    // Place word pellets throughout maze
    this.placeWordPellets();
    
    // Setup intersection navigation
    this.setupIntersectionWords();
  }
  
  private setupIntersectionWords(): void {
    this.intersectionWords = new Map();
    
    this.maze.getIntersections().forEach(intersection => {
      const availableDirections = this.maze.getDirections(intersection);
      
      // Assign words to each direction
      const words = {};
      availableDirections.forEach(direction => {
        words[direction] = this.learningSystem.getWordForContext({
          difficulty: this.getCurrentDifficulty(),
          category: 'direction',
          avoid: Object.values(words) // Don't repeat words
        });
      });
      
      this.intersectionWords.set(intersection, words);
    });
  }
  
  update(deltaTime: number): void {
    // Check if Pacman at intersection
    const currentPos = this.pacman.position;
    
    if (this.maze.isIntersection(currentPos)) {
      // Show directional word choices
      const words = this.intersectionWords.get(currentPos);
      
      if (words && !this.pacman.hasChosenDirection) {
        this.displayDirectionalWords(words);
        
        // Pacman stops at intersection until word pronounced
        this.pacman.stop();
        
        // Listen for any of the directional words
        this.voiceProcessor.setTargets(Object.values(words));
      }
    } else {
      // Continue in current direction
      this.pacman.continueMoving(deltaTime);
    }
    
    // Check pellet collection
    this.checkPelletCollection();
  }
  
  onVoiceInput(word: LearningWord, accuracy: number): void {
    // Find which direction this word corresponds to
    const currentPos = this.pacman.position;
    const words = this.intersectionWords.get(currentPos);
    
    if (words) {
      const direction = Object.entries(words).find(
        ([dir, w]) => w.id === word.id
      )?.[0];
      
      if (direction && accuracy > 0.7) {
        // Set Pacman direction
        this.pacman.setDirection(direction);
        
        // Speed based on accuracy
        this.pacman.setSpeed(accuracy * this.baseSpeed);
        
        // Mark direction as chosen
        this.pacman.hasChosenDirection = true;
        
        // Visual feedback
        this.showDirectionChoice(direction, accuracy);
        
        // Clear direction words display
        this.hideDirectionalWords();
      } else if (accuracy <= 0.7) {
        // Not accurate enough
        this.showPronunciationFeedback(word, accuracy);
        
        // Pacman shows confusion
        this.pacman.showConfusion();
      }
    }
  }
  
  private displayDirectionalWords(words: DirectionalWords): void {
    // Show words floating at each corridor entrance
    Object.entries(words).forEach(([direction, word]) => {
      const position = this.getDirectionPosition(
        this.pacman.position,
        direction
      );
      
      this.createFloatingWord({
        word,
        position,
        direction,
        
        // Visual style
        size: 20,
        color: this.getDirectionColor(direction),
        glow: true,
        
        // Animation
        float: true,
        pulse: true
      });
    });
  }
  
  private checkPelletCollection(): void {
    const pacmanCell = this.maze.worldToCell(this.pacman.position);
    
    this.pellets = this.pellets.filter(pellet => {
      if (pellet.cell.equals(pacmanCell)) {
        // Collected pellet - immediate mini-challenge
        this.triggerMiniChallenge(pellet.word);
        
        // Visual effect
        this.createCollectionEffect(pellet);
        
        // Score based on word difficulty
        this.score += pellet.word.difficulty * 10;
        
        return false; // Remove pellet
      }
      return true;
    });
  }
  
  private triggerMiniChallenge(word: LearningWord): void {
    // Quick pronunciation check
    this.miniChallenge = {
      word,
      timeLimit: 3000,
      
      onSuccess: (accuracy: number) => {
        // Bonus points for good pronunciation
        this.score += Math.floor(accuracy * 50);
        
        // Speed boost
        this.pacman.addSpeedBoost(accuracy * 2);
        
        // Visual reward
        this.createSuccessParticles();
      },
      
      onSkip: () => {
        // Can skip but no bonus
        this.showSkipFeedback();
      }
    };
    
    this.voiceProcessor.setTarget(word);
  }
}
```

#### 3.3.3 Voice Tower Defense Game
```typescript
class VoiceTowerDefenseGame implements VoiceGamePlugin {
  metadata = {
    id: 'voice-defense',
    name: 'Pronunciation Defense',
    description: 'Cast spells by pronouncing words to defend your base'
  };
  
  private towers: Tower[] = [];
  private enemies: Enemy[] = [];
  private spellWords: Map<string, Spell> = new Map();
  private activeSpell: Spell | null = null;
  
  initialize(config: GameConfig): void {
    // Setup path for enemies
    this.path = new Path(config.pathPoints);
    
    // Create spell word mappings
    this.createSpellWords();
    
    // Start enemy waves
    this.startWave(1);
  }
  
  private createSpellWords(): void {
    // Different spell types with associated words
    const spellTypes = [
      { 
        type: 'fireball',
        power: 50,
        cooldown: 1000,
        effect: 'damage',
        particleColor: 0xFF4500
      },
      {
        type: 'freeze',
        power: 0,
        duration: 3000,
        effect: 'slow',
        particleColor: 0x00BFFF
      },
      {
        type: 'lightning',
        power: 100,
        chains: 3,
        effect: 'chain_damage',
        particleColor: 0xFFFF00
      }
    ];
    
    spellTypes.forEach(spellType => {
      // Get appropriate word for spell
      const word = this.learningSystem.getWordForContext({
        difficulty: this.calculateSpellDifficulty(spellType),
        preferredLength: spellType.type === 'lightning' ? 'long' : 'short'
      });
      
      const spell = {
        ...spellType,
        word,
        requiredAccuracy: 0.75,
        castTime: this.calculateCastTime(word)
      };
      
      this.spellWords.set(word.id, spell);
    });
  }
  
  update(deltaTime: number): void {
    // Move enemies along path
    this.enemies.forEach(enemy => {
      enemy.moveAlongPath(this.path, deltaTime);
      
      // Check if enemy reached base
      if (enemy.reachedEnd()) {
        this.takeDamage(enemy.damage);
        this.removeEnemy(enemy);
      }
    });
    
    // Update spell cooldowns
    this.updateSpellCooldowns(deltaTime);
    
    // Show available spells
    this.displayAvailableSpells();
  }
  
  onVoiceInput(word: LearningWord, accuracy: number): void {
    const spell = this.spellWords.get(word.id);
    
    if (spell && accuracy >= spell.requiredAccuracy) {
      // Start casting spell
      this.startCasting(spell, accuracy);
    } else if (spell && accuracy < spell.requiredAccuracy) {
      // Not accurate enough - show feedback
      this.showCastingFeedback(spell, accuracy);
      
      // Fizzle effect
      this.createFizzleEffect(spell);
    }
  }
  
  private startCasting(spell: Spell, accuracy: number): void {
    // Show casting animation
    this.showCastingCircle(spell);
    
    // Calculate cast time based on accuracy
    const castTime = spell.castTime * (2 - accuracy);
    
    // After cast time, execute spell
    setTimeout(() => {
      this.castSpell(spell, accuracy);
    }, castTime);
    
    // Visual feedback during casting
    this.createCastingParticles(spell, castTime);
  }
  
  private castSpell(spell: Spell, accuracy: number): void {
    // Power modified by accuracy
    const power = spell.power * accuracy;
    
    switch (spell.effect) {
      case 'damage':
        // Find nearest enemy
        const target = this.findNearestEnemy();
        if (target) {
          target.takeDamage(power);
          this.createDamageEffect(target, spell);
        }
        break;
        
      case 'slow':
        // Freeze all enemies in range
        const range = 200 * accuracy;
        this.enemies.forEach(enemy => {
          if (enemy.distanceToCenter < range) {
            enemy.applySlowEffect(spell.duration * accuracy);
            this.createFreezeEffect(enemy);
          }
        });
        break;
        
      case 'chain_damage':
        // Lightning chains between enemies
        this.createLightningChain(power, spell.chains);
        break;
    }
    
    // Put spell on cooldown
    spell.lastCast = Date.now();
    
    // Success feedback
    this.createSuccessEffect(spell, accuracy);
    
    // Award points
    this.score += Math.floor(power);
  }
  
  private displayAvailableSpells(): void {
    const availableSpells = Array.from(this.spellWords.values())
      .filter(spell => {
        const timeSinceCast = Date.now() - (spell.lastCast || 0);
        return timeSinceCast > spell.cooldown;
      });
    
    // Show spell words as floating UI elements
    availableSpells.forEach((spell, index) => {
      this.createSpellUI({
        spell,
        position: this.getSpellPosition(index),
        
        // Visual state
        ready: true,
        glowing: this.enemies.length > 5, // Urgent
        
        // Display word with pronunciation guide
        showWord: true,
        showBopomofo: spell.word.isNew,
        showMeaning: false,
        
        // Cooldown indicator
        cooldownProgress: 1.0
      });
    });
  }
  
  private createLightningChain(
    power: number,
    maxChains: number
  ): void {
    const hitEnemies: Set<Enemy> = new Set();
    let currentTarget = this.findNearestEnemy();
    let chains = 0;
    
    while (currentTarget && chains < maxChains) {
      // Damage current target
      currentTarget.takeDamage(power * (1 - chains * 0.2));
      hitEnemies.add(currentTarget);
      
      // Visual lightning effect
      this.createLightningBolt(
        chains === 0 ? this.castPosition : lastTarget.position,
        currentTarget.position
      );
      
      // Find next target
      const lastTarget = currentTarget;
      currentTarget = this.findNearestEnemy(
        lastTarget.position,
        hitEnemies
      );
      
      chains++;
    }
  }
}
```

### 3.4 Integration with 3D Progress Visualization

#### 3.4.1 Real-time Progress Updates
```typescript
class GameProgressIntegration {
  private tree3D: Tree3D; // From PRD-007
  private flowerField: FlowerField; // From PRD-007
  private particleSystem: ParticleEffectSystem; // From PRD-007
  
  async onWordMastered(word: LearningWord, gameContext: GameContext): Promise<void> {
    // Update 3D tree (PRD-007)
    await this.tree3D.grow({
      wordsLearned: 1,
      pronunciationQuality: gameContext.accuracy,
      newWords: [word]
    });
    
    // Add flower to field (PRD-007)
    this.flowerField.addWordFlower(word);
    
    // Create visual celebration
    this.particleSystem.createGrowthParticles(
      this.tree3D.getPosition()
    );
  }
  
  async onSentenceCompleted(sentence: LearningSentence): Promise<void> {
    // Create bouquet in flower field (PRD-007)
    this.flowerField.createSentenceBouquet(sentence);
    
    // Trigger tree branch growth
    if (this.shouldGrowBranch()) {
      await this.tree3D.addBranch(this.calculateBranchLevel());
    }
  }
}
```

### 3.5 Adaptive Word Placement

#### 3.5.1 Intelligent Word Distribution
```typescript
class AdaptiveWordPlacer {
  private learnerProfile: LearnerProfile;
  private performanceTracker: PerformanceTracker;
  
  placeWords(
    gameSpace: GameSpace,
    wordPool: LearningWord[]
  ): WordPlacement[] {
    // Analyze current performance
    const recentPerformance = this.performanceTracker.getRecent();
    
    // Categorize words by difficulty and importance
    const categorized = this.categorizeWords(wordPool);
    
    // Calculate optimal distribution
    const distribution = this.calculateDistribution(
      recentPerformance,
      categorized
    );
    
    // Place words strategically
    return this.strategicPlacement(gameSpace, distribution);
  }
  
  private calculateDistribution(
    performance: PerformanceMetrics,
    words: CategorizedWords
  ): Distribution {
    const distribution = {
      easy: 0,
      medium: 0,
      hard: 0,
      review: 0,
      new: 0
    };
    
    // Adaptive difficulty based on performance
    if (performance.averageAccuracy > 0.85) {
      // Doing well - increase challenge
      distribution.hard = 0.4;
      distribution.medium = 0.3;
      distribution.easy = 0.1;
      distribution.new = 0.2;
      
    } else if (performance.averageAccuracy > 0.70) {
      // Balanced mix
      distribution.medium = 0.4;
      distribution.easy = 0.2;
      distribution.hard = 0.2;
      distribution.review = 0.1;
      distribution.new = 0.1;
      
    } else {
      // Struggling - focus on easier words
      distribution.easy = 0.4;
      distribution.review = 0.3;
      distribution.medium = 0.2;
      distribution.new = 0.1;
    }
    
    // Adjust for ADHD attention patterns
    if (performance.sessionDuration > 600000) { // 10 minutes
      // Longer session - reduce difficulty
      distribution.easy += 0.1;
      distribution.hard = Math.max(0, distribution.hard - 0.1);
    }
    
    return distribution;
  }
  
  private strategicPlacement(
    gameSpace: GameSpace,
    distribution: Distribution
  ): WordPlacement[] {
    const placements: WordPlacement[] = [];
    
    // Critical path words (must learn)
    const criticalPath = gameSpace.getCriticalPath();
    criticalPath.forEach(position => {
      const word = this.selectWord('medium', distribution);
      placements.push({
        word,
        position,
        optional: false,
        bonus: false
      });
    });
    
    // Optional bonus words (for extra points)
    const bonusPositions = gameSpace.getBonusPositions();
    bonusPositions.forEach(position => {
      const word = this.selectWord('hard', distribution);
      placements.push({
        word,
        position,
        optional: true,
        bonus: true,
        reward: word.difficulty * 100
      });
    });
    
    // Review words (scattered throughout)
    const reviewPositions = gameSpace.getSecondaryPositions();
    reviewPositions.forEach(position => {
      const word = this.selectWord('review', distribution);
      if (word) {
        placements.push({
          word,
          position,
          optional: true,
          bonus: false
        });
      }
    });
    
    return placements;
  }
}
```

### 3.6 Real-time Feedback System

#### 3.6.1 Continuous Visual Feedback
```typescript
class VisualFeedbackSystem {
  private renderer: THREE.WebGLRenderer;
  private particleSystem: ParticleSystem;
  private uiOverlay: UIOverlay;
  
  showPronunciationFeedback(
    accuracy: number,
    word: LearningWord,
    position: Vector3D
  ): void {
    // Color gradient based on accuracy
    const color = this.getAccuracyColor(accuracy);
    
    // Particle intensity based on accuracy
    const particleCount = Math.floor(accuracy * 100);
    
    // Create feedback particles
    this.particleSystem.emit({
      position,
      count: particleCount,
      color,
      size: accuracy * 0.5,
      velocity: new Vector3D(0, accuracy * 2, 0),
      lifetime: 1000 + accuracy * 1000,
      
      // Special effects for high accuracy
      ...(accuracy > 0.9 && {
        trail: true,
        glow: true,
        sparkle: true
      })
    });
    
    // UI feedback
    this.uiOverlay.showAccuracy({
      value: accuracy,
      word: word.traditional,
      position: this.worldToScreen(position),
      
      // Encouraging messages
      message: this.getEncouragingMessage(accuracy),
      
      // Visual style based on performance
      style: {
        color,
        size: 20 + accuracy * 10,
        bold: accuracy > 0.85,
        animation: accuracy > 0.9 ? 'bounce' : 'fade'
      }
    });
    
    // Combo indicator
    if (this.comboTracker.isActive()) {
      this.uiOverlay.showCombo({
        count: this.comboTracker.count,
        multiplier: this.comboTracker.multiplier,
        timeRemaining: this.comboTracker.timeRemaining
      });
    }
  }
  
  private getAccuracyColor(accuracy: number): THREE.Color {
    if (accuracy > 0.9) return new THREE.Color(0xFFD700); // Gold
    if (accuracy > 0.8) return new THREE.Color(0x00FF00); // Green
    if (accuracy > 0.7) return new THREE.Color(0xFFFF00); // Yellow
    if (accuracy > 0.6) return new THREE.Color(0xFFA500); // Orange
    return new THREE.Color(0xFF0000); // Red
  }
  
  private getEncouragingMessage(accuracy: number): string {
    if (accuracy > 0.95) return "Perfect! 完美!";
    if (accuracy > 0.90) return "Excellent! 太棒了!";
    if (accuracy > 0.80) return "Great job! 很好!";
    if (accuracy > 0.70) return "Good! 不錯!";
    if (accuracy > 0.60) return "Keep trying! 加油!";
    return "Try again! 再試一次!";
  }
}
```

#### 3.6.2 Audio Feedback
```typescript
class AudioFeedbackSystem {
  private audioContext: AudioContext;
  private sounds: Map<string, AudioBuffer> = new Map();
  
  async initialize(): Promise<void> {
    this.audioContext = new AudioContext();
    
    // Preload feedback sounds
    const soundFiles = [
      'perfect.mp3',
      'good.mp3',
      'try_again.mp3',
      'combo.mp3',
      'level_up.mp3'
    ];
    
    for (const file of soundFiles) {
      const buffer = await this.loadSound(file);
      this.sounds.set(file, buffer);
    }
  }
  
  playAccuracyFeedback(accuracy: number): void {
    // Dynamic pitch based on accuracy
    const pitch = 0.5 + accuracy;
    
    // Select sound based on accuracy
    let soundName: string;
    if (accuracy > 0.9) soundName = 'perfect.mp3';
    else if (accuracy > 0.7) soundName = 'good.mp3';
    else soundName = 'try_again.mp3';
    
    this.playSound(soundName, {
      pitch,
      volume: 0.5 + accuracy * 0.3,
      
      // Spatial audio if position provided
      position: this.gamePosition
    });
    
    // Generate musical note based on accuracy
    if (accuracy > 0.8) {
      this.playMusicalNote(accuracy);
    }
  }
  
  private playMusicalNote(accuracy: number): void {
    const oscillator = this.audioContext.createOscillator();
    const gainNode = this.audioContext.createGain();
    
    // Frequency based on accuracy (pentatonic scale)
    const baseFreq = 440; // A4
    const notes = [1, 1.125, 1.25, 1.5, 1.667]; // Pentatonic ratios
    const noteIndex = Math.floor(accuracy * notes.length);
    
    oscillator.frequency.value = baseFreq * notes[noteIndex];
    oscillator.type = 'sine';
    
    // Envelope
    gainNode.gain.setValueAtTime(0, this.audioContext.currentTime);
    gainNode.gain.linearRampToValueAtTime(
      0.3,
      this.audioContext.currentTime + 0.01
    );
    gainNode.gain.exponentialRampToValueAtTime(
      0.01,
      this.audioContext.currentTime + 0.3
    );
    
    oscillator.connect(gainNode);
    gainNode.connect(this.audioContext.destination);
    
    oscillator.start();
    oscillator.stop(this.audioContext.currentTime + 0.3);
  }
}
```

## 4. Technical Architecture

### 4.1 Voice Processing Pipeline
```mermaid
graph LR
    A[Microphone] --> B[Audio Capture]
    B --> C[VAD]
    C --> D[Feature Extraction]
    D --> E[Pronunciation Analysis]
    E --> F[Accuracy Calculation]
    F --> G[Movement Mapping]
    G --> H[Game Update]
    H --> I[Visual Feedback]
    H --> J[Audio Feedback]
```

### 4.2 Performance Optimization

#### 4.2.1 Voice Processing Optimization
```typescript
class OptimizedVoiceProcessor {
  private workerPool: Worker[] = [];
  private processingQueue: AudioChunk[] = [];
  
  initialize(): void {
    // Create worker pool for parallel processing
    const workerCount = navigator.hardwareConcurrency || 4;
    
    for (let i = 0; i < workerCount; i++) {
      const worker = new Worker('voice-worker.js');
      worker.onmessage = (e) => this.handleWorkerResult(e.data);
      this.workerPool.push(worker);
    }
  }
  
  processAudioChunk(chunk: AudioChunk): void {
    // Find available worker
    const worker = this.getAvailableWorker();
    
    if (worker) {
      // Process immediately
      worker.postMessage({
        type: 'process',
        audio: chunk.data,
        expectedWord: this.currentTarget
      }, [chunk.data.buffer]); // Transfer ownership
    } else {
      // Queue for later
      this.processingQueue.push(chunk);
    }
  }
  
  // Use WebAssembly for critical path
  async loadWasmModule(): Promise<void> {
    const wasmModule = await WebAssembly.instantiateStreaming(
      fetch('pronunciation-analyzer.wasm')
    );
    
    this.wasmAnalyzer = wasmModule.instance.exports;
  }
}
```

## 5. Performance Requirements

### 5.1 Voice Processing Performance
- Voice recognition latency: < 100ms
- Accuracy calculation: < 20ms
- Movement update: < 16ms (60 FPS)
- Audio feedback: < 50ms

### 5.2 Game Performance
- Consistent 60 FPS during voice input
- No frame drops during pronunciation analysis
- Smooth character movement
- Particle effects without stuttering

## 6. Testing Requirements

### 6.1 Voice Input Testing
- Various microphone qualities
- Background noise levels
- Different accents and speaking speeds
- Child vs adult voices

### 6.2 Game Mechanics Testing
- Movement accuracy mapping
- Word beacon activation distances
- Difficulty progression
- Combo system balance

## 7. Success Metrics

- **Engagement**: Average session > 20 minutes
- **Flow State**: < 5% manual intervention needed
- **Learning Efficiency**: 30% faster than traditional methods
- **Pronunciation Improvement**: 25% increase in accuracy over 30 days
- **User Satisfaction**: > 4.7/5 rating

## 8. Risks & Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| Poor microphone quality | High | Adaptive noise cancellation, visual feedback |
| Voice recognition lag | High | Local processing, predictive movement |
| Frustration from failures | Medium | Adaptive difficulty, encouraging feedback |
| Motion sickness from movement | Low | Smooth transitions, optional camera modes |

## 9. Future Enhancements

- Multiplayer voice battles
- Voice-controlled puzzles
- Tonal pattern games
- Rhythm games with pronunciation
- Story mode with voice acting
- Voice-controlled world building

## 11. AWS Device Farm Testing Strategy

### 11.1 Test Objectives
Validate voice-controlled gameplay mechanics, pronunciation-to-movement mapping accuracy, and real-time game performance across iPad models, ensuring smooth 60+ FPS gameplay with < 100ms voice-to-action latency.

### 11.2 Test Suites

#### 11.2.1 Voice Control Accuracy Tests
```yaml
Voice_Control_Tests:
  - test_movement_mapping:
      description: "Test pronunciation accuracy to movement speed mapping"
      accuracy_ranges:
        - "0-60%": "No movement (struggle animation)"
        - "60-70%": "30% movement speed"
        - "70-80%": "60% movement speed"
        - "80-90%": "Normal movement"
        - "90-95%": "150% speed + particles"
        - "95%+": "200% speed + special effects"
      validation:
        - Record test phrases at different accuracies
        - Verify correct movement speed
        - Check visual feedback triggers
      expected: "Smooth speed transitions"
      
  - test_directional_commands:
      description: "Test voice navigation in games"
      commands:
        - "上 (shàng)": "Move up"
        - "下 (xià)": "Move down"
        - "左 (zuǒ)": "Move left"
        - "右 (yòu)": "Move right"
      response_time: "< 100ms"
      
  - test_continuous_voice_mode:
      description: "Test always-listening gameplay"
      duration: 10 # minutes
      metrics:
        - No missed commands
        - Correct noise filtering
        - Battery usage < 5%
```

#### 11.2.2 Game Performance Tests
```javascript
// game-performance.test.js
describe('Voice Game Performance', () => {
  it('should maintain 60+ FPS during voice snake', async () => {
    const game = await startVoiceSnake();
    const frameRates = [];
    
    // Play for 5 minutes
    for (let i = 0; i < 300; i++) {
      await pronounceWord(getNextWord());
      frameRates.push(await measureFPS());
      await wait(1000);
    }
    
    const avgFPS = average(frameRates);
    const minFPS = Math.min(...frameRates);
    
    expect(avgFPS).toBeGreaterThan(60);
    expect(minFPS).toBeGreaterThan(30);
  });
  
  it('should handle voice-to-movement with < 100ms latency', async () => {
    const latencies = [];
    
    for (let i = 0; i < 50; i++) {
      const start = performance.now();
      await pronounceCommand('上'); // up
      await waitForMovement();
      latencies.push(performance.now() - start);
    }
    
    expect(average(latencies)).toBeLessThan(100);
    expect(Math.max(...latencies)).toBeLessThan(150);
  });
  
  it('should support 3 concurrent games', async () => {
    const games = [
      startVoiceSnake(),
      startVoicePacman(),
      startVoiceTowerDefense()
    ];
    
    const results = await Promise.all(games);
    expect(results.every(r => r.fps > 30)).toBe(true);
  });
});
```

#### 11.2.3 Game Mechanics Tests
```python
# game_mechanics_tests.py
class GameMechanicsTests(unittest.TestCase):
    def test_voice_snake_collision(self):
        """Test snake collision detection with voice control"""
        game = VoiceSnake()
        game.start()
        
        # Navigate to wall
        for _ in range(10):
            self.pronounce('右', accuracy=0.9)  # right
        
        self.assertTrue(game.is_game_over())
        self.assertEqual(game.game_over_reason, 'wall_collision')
    
    def test_pacman_ghost_avoidance(self):
        """Test voice-controlled ghost evasion"""
        game = VoicePacman()
        game.spawn_ghost_nearby()
        
        # Quick pronunciation to escape
        start = time.time()
        self.pronounce('左', accuracy=0.95)  # left with boost
        escape_time = time.time() - start
        
        self.assertLess(escape_time, 0.5)
        self.assertFalse(game.is_caught())
    
    def test_tower_defense_spell_power(self):
        """Test spell power based on pronunciation"""
        game = VoiceTowerDefense()
        
        # Cast spells with different accuracies
        weak_spell = game.cast_spell('火球', accuracy=0.65)
        strong_spell = game.cast_spell('火球', accuracy=0.95)
        
        self.assertGreater(strong_spell.damage, weak_spell.damage * 1.5)
        self.assertTrue(strong_spell.has_particle_effects)
```

### 11.3 Hexagonal Grid Tests

#### 11.3.1 Movement Smoothness
```yaml
Hexagonal_Grid_Tests:
  - test_six_direction_movement:
      description: "Test smooth movement in hex grid"
      directions: 6
      transition_time: "< 200ms between cells"
      animation: "Smooth interpolation required"
      
  - test_pathfinding:
      description: "Test A* pathfinding on hex grid"
      grid_size: "50x50 hexagons"
      max_calculation_time: "< 10ms"
      
  - test_grid_rendering:
      description: "Test hex grid rendering performance"
      visible_hexagons: 500
      target_fps: 120 # ProMotion display
      particle_effects: enabled
```

### 11.4 Device-Specific Tests

#### 11.4.1 ProMotion Display Tests
```javascript
// promotion-display.test.js
describe('ProMotion 120Hz Support', () => {
  it('should achieve 120 FPS on iPad Pro', async () => {
    if (!device.hasProMotion()) {
      pending('Device does not support ProMotion');
    }
    
    const game = await startVoiceSnake();
    await game.enableHighFrameRate();
    
    const samples = await collectFrameRateSamples(1000);
    const avg = average(samples);
    
    expect(avg).toBeGreaterThan(110);
    expect(avg).toBeLessThanOrEqual(120);
  });
  
  it('should adapt to 60Hz on standard iPads', async () => {
    const game = await startGame();
    const frameRate = await game.getTargetFrameRate();
    
    if (device.hasProMotion()) {
      expect(frameRate).toBe(120);
    } else {
      expect(frameRate).toBe(60);
    }
  });
});
```

#### 11.4.2 Audio Processing Load
```python
def test_voice_processing_cpu_usage():
    """Test CPU usage during continuous voice processing"""
    game = VoiceSnake()
    game.start_continuous_listening()
    
    cpu_samples = []
    for _ in range(60):  # 1 minute
        pronounce_test_word()
        cpu_samples.append(get_cpu_usage())
        time.sleep(1)
    
    avg_cpu = sum(cpu_samples) / len(cpu_samples)
    peak_cpu = max(cpu_samples)
    
    assert avg_cpu < 30, f"Average CPU {avg_cpu}% exceeds 30%"
    assert peak_cpu < 50, f"Peak CPU {peak_cpu}% exceeds 50%"
```

### 11.5 Test Scenarios

#### 11.5.1 Combo System Tests
```yaml
Combo_System_Tests:
  - test_streak_multiplier:
      description: "Test consecutive correct pronunciation combos"
      combo_thresholds:
        - 3_correct: "1.5x points"
        - 5_correct: "2x points"
        - 10_correct: "3x points + special effects"
      visual_feedback:
        - Screen shake at 5 combo
        - Particle explosion at 10 combo
        - Color change for multiplier level
        
  - test_combo_break:
      description: "Test combo reset on mistake"
      scenario:
        - Build 7-word combo
        - Mispronounce next word (<60%)
        - Verify combo resets to 0
        - Verify visual feedback
```

#### 11.5.2 Word Beacon Navigation
```javascript
// beacon-navigation.test.js
describe('Word Beacon System', () => {
  it('should spawn beacons based on difficulty', async () => {
    const game = await startVoiceSnake();
    await game.setDifficulty('medium');
    
    const beacons = await game.getActiveBeacons();
    const avgHSK = average(beacons.map(b => b.hskLevel));
    
    expect(avgHSK).toBeGreaterThan(2);
    expect(avgHSK).toBeLessThan(4);
  });
  
  it('should guide snake to beacon', async () => {
    const beacon = await game.spawnBeacon('你好');
    const path = await game.calculatePath(snake.position, beacon.position);
    
    for (const step of path) {
      await pronounceDirection(step.direction);
      await waitForMovement();
    }
    
    expect(snake.position).toEqual(beacon.position);
    expect(game.score).toHaveIncreased();
  });
});
```

### 11.6 Test Data Generation
```typescript
// game-test-data.ts
export class GameTestData {
  static generateVoiceCommands() {
    return [
      { word: '上', direction: 'up', minAccuracy: 0.7 },
      { word: '下', direction: 'down', minAccuracy: 0.7 },
      { word: '左', direction: 'left', minAccuracy: 0.7 },
      { word: '右', direction: 'right', minAccuracy: 0.7 },
      { word: '停', action: 'stop', minAccuracy: 0.8 },
      { word: '快', action: 'boost', minAccuracy: 0.9 }
    ];
  }
  
  static generateSpellVocabulary() {
    return [
      { spell: '火球', element: 'fire', power: 100 },
      { spell: '冰魔法', element: 'ice', power: 80 },
      { spell: '閃電', element: 'lightning', power: 120 },
      { spell: '治療', element: 'heal', power: 50 }
    ];
  }
}
```

### 11.7 Device Farm Configuration
```json
{
  "name": "Voice_Game_Test_Pool",
  "description": "iPads for voice game testing",
  "rules": [
    {
      "attribute": "MODEL",
      "operator": "IN",
      "value": [
        "iPad Pro 12.9 (6th generation)",
        "iPad Pro 11 (4th generation)",
        "iPad Air (5th generation)"
      ]
    },
    {
      "attribute": "CAPABILITY",
      "operator": "CONTAINS",
      "value": "microphone"
    }
  ]
}
```

### 11.8 Success Criteria
| Metric | Target | Critical |
|--------|--------|----------|
| Voice-to-Action Latency | < 100ms | < 150ms |
| Frame Rate (ProMotion) | 120 FPS | 60 FPS |
| Frame Rate (Standard) | 60 FPS | 30 FPS |
| Movement Accuracy | > 95% | > 90% |
| CPU Usage (Average) | < 30% | < 50% |
| Memory Usage | < 200MB | < 300MB |
| Battery (1hr gameplay) | < 15% | < 20% |
| Combo Recognition | 100% | 95% |
| Concurrent Games | 3 | 1 |

### 11.9 Stress Testing
```python
# stress_test.py
def test_extended_gameplay_session():
    """Test 3-hour continuous gameplay"""
    game = VoiceSnake()
    game.start()
    
    metrics = {
        'crashes': 0,
        'frame_drops': 0,
        'memory_leaks': False,
        'voice_failures': 0
    }
    
    start_memory = get_memory_usage()
    
    for hour in range(3):
        for minute in range(60):
            try:
                play_one_minute()
                if get_fps() < 30:
                    metrics['frame_drops'] += 1
            except VoiceRecognitionError:
                metrics['voice_failures'] += 1
            except Exception:
                metrics['crashes'] += 1
    
    end_memory = get_memory_usage()
    if end_memory > start_memory * 1.5:
        metrics['memory_leaks'] = True
    
    assert metrics['crashes'] == 0
    assert metrics['frame_drops'] < 10
    assert not metrics['memory_leaks']
```

### 11.10 Continuous Integration
```yaml
name: Voice Game Engine Tests
on:
  push:
    paths:
      - 'src/games/**'
      - 'src/services/voice/**'
      - 'tests/games/**'

jobs:
  game-device-tests:
    runs-on: ubuntu-latest
    steps:
      - name: Schedule Game Test Suite
        run: |
          aws devicefarm schedule-run \
            --project-arn ${{ secrets.PROJECT_ARN }} \
            --device-pool-arn ${{ secrets.GAME_POOL_ARN }} \
            --test-package-arn ${{ secrets.GAME_TEST_ARN }} \
            --name "Voice Games - ${{ github.sha }}"
```