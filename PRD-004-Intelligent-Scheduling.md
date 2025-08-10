# PRD-004: Intelligent Scheduling System

## Executive Summary
This PRD defines an adaptive spaced repetition scheduling system optimized for ADHD learners, incorporating HSK frequency weighting, pronunciation quality metrics, and personalized learning patterns to determine optimal review timing for Taiwan Mandarin vocabulary and sentences.

## 1. Overview

### 1.1 Purpose
Create an intelligent scheduling system that adapts to individual learning patterns, prioritizes high-frequency vocabulary, and adjusts review intervals based on pronunciation quality and retention performance, with special optimizations for ADHD attention patterns.

### 1.2 Scope
- Modified SM-2 algorithm with ADHD adaptations
- HSK frequency-based prioritization
- Multi-factor scheduling optimization
- Cross-device synchronization via NATS
- Predictive scheduling based on learning patterns

## 2. User Stories

### 2.1 Core User Stories
- **US-001**: As an ADHD learner, I want shorter, more frequent review sessions that maintain engagement
- **US-002**: As a learner, I want to focus on practical, high-frequency vocabulary first
- **US-003**: As a learner, I want harder words reviewed more often until mastered
- **US-004**: As a learner, I want my pronunciation quality to influence review frequency
- **US-005**: As a learner, I want to see upcoming reviews and plan study time
- **US-006**: As a learner, I want reviews synchronized across all my devices

### 2.2 Acceptance Criteria
- Reviews scheduled at optimal intervals for retention
- Session length adapts to attention span (5-15 minutes)
- High-frequency HSK vocabulary prioritized
- Poor pronunciation triggers more frequent reviews
- Sync completes within 2 seconds across devices

## 3. Functional Requirements

### 3.1 Core Scheduling Algorithm

#### 3.1.1 Enhanced SM-2 Algorithm
```typescript
interface EnhancedSM2Config {
  // Base SM-2 parameters
  initialInterval: 1;  // days
  easyBonus: 1.3;
  minInterval: 0.5;   // 12 hours for ADHD
  maxInterval: 180;   // 6 months
  
  // ADHD optimizations
  adhd: {
    maxSessionDuration: 900;  // 15 minutes max
    microSessionEnabled: true;
    microSessionDuration: 300; // 5 minutes
    attentionCurve: 'exponential' | 'linear' | 'adaptive';
    breakReminders: boolean;
    gamificationMultiplier: 1.5;
  };
  
  // Performance factors
  factors: {
    pronunciationWeight: 0.3;
    meaningWeight: 0.4;
    writingWeight: 0.3;
    frequencyBoost: 0.2;
    contextualBoost: 0.1;
  };
}

class IntelligentScheduler {
  private config: EnhancedSM2Config;
  private userProfile: UserLearningProfile;
  
  calculateNextReview(
    item: LearningItem,
    performance: PerformanceMetrics
  ): ScheduleResult {
    // Base SM-2 calculation
    let interval = this.calculateSM2Interval(
      item.repetitions,
      item.easeFactor,
      performance.quality
    );
    
    // Apply ADHD optimizations
    interval = this.applyADHDOptimizations(interval);
    
    // Apply frequency weighting
    interval = this.applyFrequencyWeight(interval, item.hskLevel);
    
    // Apply pronunciation penalty
    if (performance.pronunciationScore < 70) {
      interval *= 0.5; // Review sooner if pronunciation is poor
    }
    
    // Apply attention pattern adjustments
    interval = this.adjustForAttentionPattern(
      interval,
      this.userProfile.attentionPattern
    );
    
    return {
      nextReviewDate: Date.now() + interval * 86400000,
      interval: interval,
      priority: this.calculatePriority(item, performance),
      confidence: this.calculateConfidence(performance)
    };
  }
  
  private calculateSM2Interval(
    repetitions: number,
    easeFactor: number,
    quality: number // 0-5
  ): number {
    if (quality < 3) {
      // Failed - reset to beginning
      return this.config.initialInterval;
    }
    
    if (repetitions === 0) {
      return this.config.initialInterval;
    } else if (repetitions === 1) {
      return 6;
    } else {
      return easeFactor * this.calculateSM2Interval(
        repetitions - 1,
        easeFactor,
        quality
      );
    }
  }
  
  private applyADHDOptimizations(interval: number): number {
    // Shorter maximum intervals for ADHD
    const maxADHDInterval = 30; // 30 days max
    
    // More frequent early reviews
    if (interval <= 7) {
      interval *= 0.7; // 30% more frequent in first week
    }
    
    // Cap at ADHD-friendly maximum
    return Math.min(interval, maxADHDInterval);
  }
}
```

#### 3.1.2 HSK Frequency Weighting
```typescript
interface HSKFrequencyData {
  character: string;
  frequency: number;  // occurrences per million
  hskLevel: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  practicalityScore: number; // 0-1
}

class FrequencyWeightedScheduler {
  private frequencyData: Map<string, HSKFrequencyData>;
  
  applyFrequencyWeight(
    baseInterval: number,
    item: LearningItem
  ): number {
    const frequency = this.frequencyData.get(item.character);
    
    if (!frequency) {
      return baseInterval;
    }
    
    // High-frequency words reviewed more often
    const frequencyMultiplier = this.calculateFrequencyMultiplier(
      frequency.frequency
    );
    
    // HSK level priority (lower levels = higher priority)
    const hskMultiplier = this.calculateHSKMultiplier(
      frequency.hskLevel
    );
    
    // Practicality boost for everyday vocabulary
    const practicalityMultiplier = 1 - (frequency.practicalityScore * 0.3);
    
    return baseInterval * 
           frequencyMultiplier * 
           hskMultiplier * 
           practicalityMultiplier;
  }
  
  private calculateFrequencyMultiplier(frequency: number): number {
    // Logarithmic scale for frequency impact
    if (frequency > 10000) return 0.6;  // Very common
    if (frequency > 1000) return 0.7;   // Common
    if (frequency > 100) return 0.85;   // Moderate
    if (frequency > 10) return 1.0;     // Less common
    return 1.2; // Rare
  }
  
  private calculateHSKMultiplier(level: number): number {
    const multipliers = {
      1: 0.5,  // HSK1 - review very frequently
      2: 0.6,
      3: 0.7,
      4: 0.85,
      5: 1.0,
      6: 1.15,
      7: 1.3   // HSK7 - less frequent reviews
    };
    return multipliers[level] || 2.0;
  }

  private calculateQualityNeedsImprovement(average_prior_quality: number): number {
    const multipliers = {
      1: 0.5,  // Did not remember the meaning of the word or how to pronounce - more frequent review
      2: 0.6,
      3: 0.7,
      4: 0.85,
      5: 1.0,
      6: 1.15,
      7: 1.3   // Excellent quality of pronunciation with immediate recall of meaning and sentence - less frequent review
    };
    return multipliers[level] || 2.0;
  }

}
```

### 3.2 Adaptive Learning Patterns

#### 3.2.1 User Learning Profile
```typescript
interface UserLearningProfile {
  userId: string;
  
  // Learning patterns
  patterns: {
    averageSessionDuration: number;
    preferredTimeOfDay: TimeRange[];
    attentionSpanCurve: AttentionCurve;
    breakFrequency: number; // minutes between breaks
    retentionRate: number;  // 0-1
  };
  
  // Performance history
  history: {
    totalWordsLearned: number;
    averagePronunciationScore: number;
    averageRetentionRate: number;
    strugglingPhonemes: string[];
    masteredTones: number[];
  };
  
  // ADHD-specific metrics
  adhdMetrics: {
    hyperfocusPeriods: TimeRange[];
    distractionTriggers: string[];
    optimalGameTypes: GameType[];
    motivationPattern: 'streaks' | 'rewards' | 'competition';
  };
  
  // Preferences
  preferences: {
    dailyGoal: number; // words per day
    sessionLength: 'micro' | 'short' | 'medium' | 'long';
    difficultyPreference: 'easy' | 'balanced' | 'challenging';
    reviewStyle: 'mixed' | 'focused' | 'random';
  };
}

class AdaptiveLearningEngine {
  analyzePattern(
    sessions: LearningSession[]
  ): LearningPattern {
    // Analyze attention span over time
    const attentionCurve = this.calculateAttentionCurve(sessions);
    
    // Identify optimal learning times
    const optimalTimes = this.findOptimalLearningTimes(sessions);
    
    // Calculate personalized intervals
    const personalizedIntervals = this.calculatePersonalizedIntervals(
      sessions,
      attentionCurve
    );
    
    return {
      attentionCurve,
      optimalTimes,
      personalizedIntervals,
      recommendations: this.generateRecommendations(sessions)
    };
  }
  
  private calculateAttentionCurve(
    sessions: LearningSession[]
  ): AttentionCurve {
    // Group performance by time into session
    const performanceByMinute = new Map<number, number[]>();
    
    sessions.forEach(session => {
      session.events.forEach(event => {
        const minute = Math.floor(event.timestamp / 60000);
        if (!performanceByMinute.has(minute)) {
          performanceByMinute.set(minute, []);
        }
        performanceByMinute.get(minute)!.push(event.accuracy);
      });
    });
    
    // Calculate average performance per minute
    const curve: Point[] = [];
    performanceByMinute.forEach((scores, minute) => {
      const avgScore = scores.reduce((a, b) => a + b) / scores.length;
      curve.push({ x: minute, y: avgScore });
    });
    
    return {
      points: curve,
      peakAttention: this.findPeakAttention(curve),
      dropoffPoint: this.findDropoffPoint(curve)
    };
  }
}
```

#### 3.2.2 Dynamic Difficulty Adjustment
```typescript
class DynamicDifficultyAdjuster {
  private readonly targetSuccessRate = 0.7; // 70% success target
  
  adjustDifficulty(
    currentPerformance: PerformanceMetrics,
    scheduledItems: ScheduledItem[]
  ): AdjustedSchedule {
    const successRate = this.calculateSuccessRate(currentPerformance);
    
    if (successRate < 0.5) {
      // Too difficult - make easier
      return this.makeEasier(scheduledItems);
    } else if (successRate > 0.85) {
      // Too easy - increase challenge
      return this.makeHarder(scheduledItems);
    }
    
    // Optimal difficulty - maintain
    return { items: scheduledItems, adjusted: false };
  }
  
  private makeEasier(items: ScheduledItem[]): AdjustedSchedule {
    return {
      items: items.map(item => ({
        ...item,
        // Reduce new items
        isNew: item.isNew && Math.random() > 0.5,
        // Increase interval for difficult items
        interval: item.difficulty > 0.7 ? item.interval * 1.5 : item.interval,
        // Add more hints
        hints: this.generateHints(item)
      })),
      adjusted: true,
      adjustment: 'easier'
    };
  }
  
  private makeHarder(items: ScheduledItem[]): AdjustedSchedule {
    return {
      items: items.map(item => ({
        ...item,
        // Add more new items
        interval: item.interval * 0.8,
        // Remove hints
        hints: [],
        // Increase complexity
        includeHomophones: true
      })),
      adjusted: true,
      adjustment: 'harder'
    };
  }
}
```

### 3.3 Session Planning

#### 3.3.1 Daily Session Generator
```typescript
interface DailySession {
  date: Date;
  items: ReviewItem[];
  estimatedDuration: number;
  difficulty: 'easy' | 'medium' | 'hard';
  focus: 'pronunciation' | 'meaning' | 'mixed';
}

class SessionPlanner {
  generateDailySession(
    user: UserLearningProfile,
    dueItems: ScheduledItem[]
  ): DailySession {
    // Sort by priority
    const prioritized = this.prioritizeItems(dueItems);
    
    // Select items for session based on attention span
    const sessionItems = this.selectForAttentionSpan(
      prioritized,
      user.patterns.averageSessionDuration
    );
    
    // Mix new and review items
    const balanced = this.balanceNewAndReview(
      sessionItems,
      user.preferences.difficultyPreference
    );
    
    // Group by similarity for better learning
    const grouped = this.groupBySimilarity(balanced);
    
    return {
      date: new Date(),
      items: grouped,
      estimatedDuration: this.estimateDuration(grouped),
      difficulty: this.calculateDifficulty(grouped),
      focus: this.determineFocus(user.history)
    };
  }
  
  private prioritizeItems(items: ScheduledItem[]): ScheduledItem[] {
    return items.sort((a, b) => {
      // Overdue items first
      const overdueA = Date.now() - a.dueDate;
      const overdueB = Date.now() - b.dueDate;
      if (overdueA > 0 && overdueB <= 0) return -1;
      if (overdueB > 0 && overdueA <= 0) return 1;
      
      // Then by HSK level
      if (a.hskLevel !== b.hskLevel) {
        return a.hskLevel - b.hskLevel;
      }
      
      // Then by frequency
      return b.frequency - a.frequency;
    });
  }
  
  private balanceNewAndReview(
    items: ScheduledItem[],
    difficulty: string
  ): ScheduledItem[] {
    const ratios = {
      easy: { new: 0.2, review: 0.8 },
      balanced: { new: 0.3, review: 0.7 },
      challenging: { new: 0.4, review: 0.6 }
    };
    
    const ratio = ratios[difficulty] || ratios.balanced;
    const totalItems = items.length;
    const newCount = Math.floor(totalItems * ratio.new);
    
    const newItems = items.filter(i => i.isNew).slice(0, newCount);
    const reviewItems = items.filter(i => !i.isNew)
      .slice(0, totalItems - newCount);
    
    // Interleave new and review items
    return this.interleave(newItems, reviewItems);
  }
}
```

#### 3.3.2 Micro-Session Support
```typescript
class MicroSessionManager {
  private readonly MICRO_SESSION_DURATION = 300; // 5 minutes
  private readonly MICRO_SESSION_ITEMS = 5;     // 5 items max
  
  generateMicroSession(
    availableItems: ScheduledItem[],
    context: LearningContext
  ): MicroSession {
    // Select high-priority items only
    const urgent = availableItems
      .filter(item => this.isUrgent(item))
      .slice(0, this.MICRO_SESSION_ITEMS);
    
    // If not enough urgent, add high-frequency
    if (urgent.length < this.MICRO_SESSION_ITEMS) {
      const highFreq = availableItems
        .filter(item => !urgent.includes(item))
        .sort((a, b) => b.frequency - a.frequency)
        .slice(0, this.MICRO_SESSION_ITEMS - urgent.length);
      
      urgent.push(...highFreq);
    }
    
    return {
      items: urgent,
      duration: this.MICRO_SESSION_DURATION,
      type: 'micro',
      rewards: this.calculateMicroRewards(urgent),
      nextAvailable: Date.now() + 3600000 // 1 hour later
    };
  }
  
  private isUrgent(item: ScheduledItem): boolean {
    const overdue = Date.now() - item.dueDate;
    return overdue > 86400000 || // More than 1 day overdue
           item.failureCount > 2 || // Failed multiple times
           item.priority === 'critical';
  }
}
```

### 3.4 Cross-Device Synchronization

#### 3.4.1 Sync Protocol
```typescript
interface SyncProtocol {
  // Sync events via NATS
  events: {
    'schedule.updated': ScheduleUpdate;
    'progress.recorded': ProgressEvent;
    'profile.changed': ProfileChange;
    'conflict.detected': ConflictEvent;
  };
  
  // Conflict resolution
  resolution: 'last-write-wins' | 'merge' | 'user-choice';
}

class ScheduleSyncService {
  private nats: NATSConnection;
  private localSchedule: Schedule;
  
  async syncSchedule(): Promise<SyncResult> {
    // Publish local changes
    const localChanges = await this.getLocalChanges();
    await this.publishChanges(localChanges);
    
    // Subscribe to remote changes
    const remoteChanges = await this.subscribeToChanges();
    
    // Merge changes
    const merged = await this.mergeSchedules(
      this.localSchedule,
      remoteChanges
    );
    
    // Resolve conflicts
    const resolved = await this.resolveConflicts(merged);
    
    // Update local schedule
    this.localSchedule = resolved;
    
    return {
      itemsSynced: resolved.items.length,
      conflictsResolved: merged.conflicts.length,
      lastSyncTime: Date.now()
    };
  }
  
  private async mergeSchedules(
    local: Schedule,
    remote: ScheduleChange[]
  ): Promise<MergedSchedule> {
    const conflicts: Conflict[] = [];
    const merged = new Map<string, ScheduledItem>();
    
    // Add all local items
    local.items.forEach(item => {
      merged.set(item.id, item);
    });
    
    // Merge remote changes
    remote.forEach(change => {
      const localItem = merged.get(change.itemId);
      
      if (!localItem) {
        // New item from remote
        merged.set(change.itemId, change.item);
      } else if (localItem.lastModified < change.timestamp) {
        // Remote is newer
        merged.set(change.itemId, change.item);
      } else if (localItem.lastModified > change.timestamp) {
        // Local is newer - keep local
      } else {
        // Same timestamp - conflict
        conflicts.push({
          itemId: change.itemId,
          local: localItem,
          remote: change.item
        });
      }
    });
    
    return {
      items: Array.from(merged.values()),
      conflicts
    };
  }
}
```

## 4. Technical Architecture

### 4.1 System Components
```mermaid
graph TB
    A[User Action] --> B[Scheduling Engine]
    B --> C{Review Due?}
    C -->|Yes| D[Session Generator]
    C -->|No| E[Calculate Next Review]
    D --> F[ADHD Optimizer]
    F --> G[Session Queue]
    E --> H[NATS Persistence]
    H --> I[Sync Service]
    I --> J[Other Devices]
    G --> K[Learning Interface]
    K --> L[Performance Tracker]
    L --> B
```

### 4.2 Data Models
```typescript
// Core scheduling data structure
interface ScheduledItem {
  id: string;
  type: 'character' | 'word' | 'sentence';
  content: {
    traditional: string;
    simplified?: string;
    bopomofo: string;
    pinyin: string;
    meaning: string[];
    audio?: string;
  };
  
  // Scheduling metadata
  scheduling: {
    dueDate: number;
    interval: number;
    repetitions: number;
    easeFactor: number;
    lastReviewed?: number;
  };
  
  // Performance tracking
  performance: {
    pronunciationScores: number[];
    meaningAccuracy: number[];
    averageResponseTime: number;
    failureCount: number;
    successStreak: number;
  };
  
  // Context
  context: {
    hskLevel?: number;
    frequency?: number;
    tags: string[];
    relatedItems: string[];
    source: 'journal' | 'lesson' | 'import' | 'street';
  };
}
```

## 5. Performance Requirements

### 5.1 Scheduling Performance
- Schedule calculation: < 100ms for 10,000 items
- Session generation: < 200ms
- Sync completion: < 2 seconds
- Conflict resolution: < 500ms

### 5.2 Scalability
- Support 50,000+ vocabulary items
- Handle 1,000+ daily reviews
- Process 100+ learning sessions per day
- Maintain performance with 1GB+ of learning data

## 6. Analytics & Insights

### 6.1 Learning Analytics
```typescript
interface LearningAnalytics {
  // Progress metrics
  progress: {
    wordsLearned: number;
    wordsmastered: number;
    currentStreak: number;
    longestStreak: number;
    totalStudyTime: number;
  };
  
  // Performance trends
  trends: {
    pronunciationImprovement: TrendLine;
    retentionRate: TrendLine;
    sessionCompletion: TrendLine;
    difficultyProgression: TrendLine;
  };
  
  // Predictions
  predictions: {
    estimatedMasteryDate: Map<string, Date>;
    optimalStudyTime: TimeRange[];
    suggestedDailyGoal: number;
    burnoutRisk: number; // 0-1
  };
  
  // Insights
  insights: {
    strugglingAreas: string[];
    strongPoints: string[];
    recommendations: string[];
    motivationalMessage: string;
  };
}
```

## 7. Testing Requirements

### 7.1 Algorithm Testing
- Validate SM-2 interval calculations
- Test ADHD optimization effectiveness
- Verify HSK frequency weighting
- Ensure proper conflict resolution

### 7.2 Performance Testing
- Load test with 100,000 items
- Sync performance across 5 devices
- Session generation under load
- Memory usage during extended sessions

## 8. Success Metrics

- **Retention Rate**: > 85% after 30 days
- **Session Completion**: > 90% of started sessions
- **Sync Success Rate**: > 99.5%
- **User Engagement**: Daily active use > 70%
- **Learning Velocity**: 20% faster than traditional methods

## 9. Risks & Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| Over-scheduling causing burnout | High | Adaptive load balancing, break reminders |
| Sync conflicts losing data | High | Comprehensive conflict resolution, backups |
| ADHD optimizations too aggressive | Medium | User-adjustable parameters |
| Poor network causing sync issues | Medium | Offline-first design, retry mechanisms |

## 10. Future Enhancements

- AI-powered schedule optimization
- Social learning with shared schedules
- Cognitive load prediction
- Circadian rhythm integration
- Stress-aware scheduling
- Group study session coordination

## 11. AWS Device Farm Testing Strategy

### 11.1 Test Objectives
Validate intelligent scheduling algorithms, cross-device synchronization, and ADHD-optimized spaced repetition across iPad models, ensuring consistent learning progression and session management.

### 11.2 Test Suites

#### 11.2.1 Algorithm Accuracy Tests
```yaml
Scheduling_Algorithm_Tests:
  - test_sm2_implementation:
      description: "Verify modified SM-2 algorithm accuracy"
      test_cases:
        - perfect_recall: "EF increases, interval doubles"
        - partial_recall: "EF decreases slightly"
        - failed_recall: "Reset to initial interval"
      validation:
        - Compare with reference SM-2 implementation
        - Verify ADHD modifications
      expected_result: "Intervals match expected progression"
      
  - test_hsk_frequency_weighting:
      description: "Test HSK level prioritization"
      word_sets:
        - HSK1: "Priority weight 1.0"
        - HSK2: "Priority weight 0.9"
        - HSK3: "Priority weight 0.8"
      expected: "Higher frequency words scheduled more often"
      
  - test_attention_curve_adaptation:
      description: "Validate ADHD attention curve modeling"
      session_lengths: [5, 10, 15, 20, 25, 30]
      metrics:
        - Engagement score
        - Completion rate
        - Retention rate
      expected: "Optimal at 5-15 minutes"
```

#### 11.2.2 Synchronization Tests
```javascript
// scheduling-sync.test.js
describe('Cross-Device Schedule Sync', () => {
  it('should sync within 2 seconds', async () => {
    const device1 = await getDevice('iPad Pro 12.9');
    const device2 = await getDevice('iPad Pro 11');
    
    // Complete session on device 1
    await device1.completeSession({
      words: ['你好', '謝謝'],
      scores: [0.95, 0.87]
    });
    
    // Measure sync time to device 2
    const syncStart = Date.now();
    await device2.waitForSync();
    const syncTime = Date.now() - syncStart;
    
    expect(syncTime).toBeLessThan(2000);
    expect(device2.getNextWords()).not.toContain('你好');
  });
  
  it('should handle conflict resolution', async () => {
    // Simulate concurrent sessions
    const [result1, result2] = await Promise.all([
      device1.completeSession(sessionData1),
      device2.completeSession(sessionData2)
    ]);
    
    // Verify merge strategy
    const mergedSchedule = await getSchedule();
    expect(mergedSchedule.conflicts).toHaveLength(0);
  });
});
```

#### 11.2.3 Session Management Tests
```python
# session_tests.py
class SessionManagementTests(unittest.TestCase):
    def test_micro_session_generation(self):
        """Test 5-minute micro-session creation"""
        session = self.scheduler.generate_micro_session()
        self.assertLessEqual(len(session.words), 10)
        self.assertLessEqual(session.estimated_time, 300)
        self.assertTrue(session.includes_review)
        self.assertTrue(session.includes_new)
    
    def test_attention_fatigue_detection(self):
        """Test attention fatigue monitoring"""
        # Simulate declining performance
        for i in range(10):
            score = max(0.5, 1.0 - i * 0.1)
            self.scheduler.record_performance(score)
        
        recommendation = self.scheduler.get_recommendation()
        self.assertEqual(recommendation, 'take_break')
    
    def test_dynamic_difficulty_adjustment(self):
        """Test real-time difficulty adjustment"""
        # Start with medium difficulty
        session = self.scheduler.start_session('medium')
        
        # Simulate high performance
        for _ in range(5):
            self.scheduler.record_success(0.95)
        
        # Should increase difficulty
        new_words = self.scheduler.get_next_words()
        avg_difficulty = sum(w.hsk_level for w in new_words) / len(new_words)
        self.assertGreater(avg_difficulty, 2.5)
```

### 11.3 Performance Tests

#### 11.3.1 Algorithm Performance
```yaml
Performance_Benchmarks:
  - test_schedule_generation_speed:
      description: "Measure schedule calculation time"
      word_counts: [100, 500, 1000, 5000, 10000]
      max_time_ms: [10, 25, 50, 200, 500]
      
  - test_memory_usage:
      description: "Memory consumption with large datasets"
      dataset_size: 10000 # words
      max_memory_mb: 50
      
  - test_database_query_performance:
      description: "Query performance for next words"
      operations:
        - get_due_words: "< 10ms"
        - update_word_stats: "< 5ms"
        - calculate_next_review: "< 2ms"
```

### 11.4 ADHD-Specific Tests

#### 11.4.1 Engagement Optimization
```javascript
// adhd-optimization.test.js
describe('ADHD Optimization Features', () => {
  it('should detect attention drift', async () => {
    const session = await startSession();
    
    // Simulate decreasing response times
    await simulateResponses([
      { time: 1000, correct: true },
      { time: 1500, correct: true },
      { time: 2500, correct: false },
      { time: 4000, correct: true }
    ]);
    
    const alert = await session.getAttentionAlert();
    expect(alert.type).toBe('attention_drift');
    expect(alert.suggestion).toContain('break');
  });
  
  it('should adapt to time of day', async () => {
    const morningSession = await generateSession('08:00');
    const eveningSession = await generateSession('20:00');
    
    expect(morningSession.difficulty).toBeGreaterThan(eveningSession.difficulty);
    expect(morningSession.duration).toBeGreaterThan(eveningSession.duration);
  });
});
```

### 11.5 Test Data Generation
```typescript
// scheduling-test-data.ts
export class SchedulingTestData {
  static generateLearningHistory(days: number) {
    const history = [];
    const words = this.getTestWords(100);
    
    for (let day = 0; day < days; day++) {
      const sessionsPerDay = Math.floor(Math.random() * 3) + 1;
      for (let session = 0; session < sessionsPerDay; session++) {
        history.push({
          date: new Date(Date.now() - day * 86400000),
          words: this.selectRandomWords(words, 10),
          scores: this.generateScores(10),
          duration: Math.floor(Math.random() * 900) + 300 // 5-20 min
        });
      }
    }
    return history;
  }
  
  static generateADHDProfile() {
    return {
      optimal_session_length: 10, // minutes
      attention_span_decay: 0.1, // per minute
      best_times: ['09:00-11:00', '14:00-16:00'],
      break_frequency: 15, // minutes
      gamification_preference: 'high'
    };
  }
}
```

### 11.6 Device Farm Configuration
```json
{
  "name": "Scheduling_Test_Pool",
  "description": "iPads for scheduling algorithm testing",
  "rules": [
    {
      "attribute": "MODEL",
      "operator": "IN",
      "value": [
        "iPad Pro 12.9 (6th generation)",
        "iPad Pro 11 (4th generation)",
        "iPad Air (5th generation)"
      ]
    }
  ]
}
```

### 11.7 Success Criteria
| Metric | Target | Critical |
|--------|--------|----------|
| Schedule Generation Time | < 50ms | < 100ms |
| Sync Latency | < 2s | < 5s |
| Algorithm Accuracy | > 95% | > 90% |
| Conflict Resolution | 100% | 95% |
| Memory Usage | < 50MB | < 100MB |
| Session Completion Rate | > 80% | > 70% |
| ADHD Engagement Score | > 4/5 | > 3.5/5 |
| Battery Impact (1hr) | < 5% | < 8% |

### 11.8 Continuous Integration
```yaml
name: Scheduling System Tests
on:
  push:
    paths:
      - 'src/services/scheduling/**'
      - 'tests/scheduling/**'

jobs:
  scheduling-tests:
    runs-on: ubuntu-latest
    steps:
      - name: Run Scheduling Test Suite
        run: |
          aws devicefarm schedule-run \
            --project-arn ${{ secrets.PROJECT_ARN }} \
            --device-pool-arn ${{ secrets.SCHEDULING_POOL_ARN }} \
            --test-package-arn ${{ secrets.SCHEDULING_TEST_ARN }} \
            --name "Scheduling System - ${{ github.ref }}"
```