import { faker } from '@faker-js/faker';

/**
 * Test Data Factory for Taiwan Garden E2E Tests
 * 
 * This factory provides realistic test data for all aspects of the system:
 * - User profiles with ADHD considerations
 * - Taiwan Mandarin words and phrases  
 * - Pronunciation data
 * - Learning sessions and progress
 * - Voice game scenarios
 * - 3D visualization states
 */

export class TestDataFactory {
  
  /**
   * Create a test student with ADHD-optimized preferences
   */
  static createStudent(overrides: Partial<TestStudent> = {}): TestStudent {
    const sourceLanguages = faker.helpers.arrayElements(
      ['en', 'fr', 'de', 'fa'], 
      faker.number.int({ min: 1, max: 4 })
    );

    return {
      id: faker.string.uuid(),
      email: faker.internet.email(),
      password: 'TestPass123!@#',
      role: 'student',
      subscription_tier: faker.helpers.arrayElement(['trial', 'starter', 'premium']),
      source_languages: sourceLanguages,
      adhd_preferences: {
        max_session_duration_minutes: faker.number.int({ min: 5, max: 15 }),
        preferred_break_interval_minutes: faker.number.int({ min: 15, max: 30 }),
        visual_feedback_intensity: faker.helpers.arrayElement(['low', 'medium', 'high']),
        audio_feedback_enabled: faker.datatype.boolean(),
        gamification_level: faker.helpers.arrayElement(['minimal', 'moderate', 'full'])
      },
      learning_preferences: {
        primary_script: faker.helpers.arrayElement(['traditional', 'simplified']),
        pronunciation_guide: faker.helpers.arrayElement(['pinyin', 'bopomofo', 'both']),
        taiwan_accent_preferred: faker.datatype.boolean({ probability: 0.7 }),
        voice_speed: faker.helpers.arrayElement(['slow', 'normal', 'fast']),
        difficulty_progression: faker.helpers.arrayElement(['gradual', 'adaptive', 'challenging'])
      },
      created_at: faker.date.recent(),
      ...overrides
    };
  }

  /**
   * Create a test teacher/observer
   */
  static createObserver(overrides: Partial<TestObserver> = {}): TestObserver {
    return {
      id: faker.string.uuid(),
      email: faker.internet.email(),
      password: 'TeacherPass123!@#',
      role: faker.helpers.arrayElement(['teacher', 'tutor', 'native_speaker', 'family']),
      name: faker.person.fullName(),
      languages: ['zh-TW', 'zh-CN', 'en'],
      specializations: faker.helpers.arrayElements([
        'pronunciation', 'grammar', 'conversation', 'business_chinese', 
        'hsk_prep', 'cultural_context', 'traditional_characters'
      ], faker.number.int({ min: 1, max: 4 })),
      location: faker.location.city(),
      timezone: faker.location.timeZone(),
      created_at: faker.date.recent(),
      ...overrides
    };
  }

  /**
   * Create Taiwan Mandarin words with pronunciation data
   */
  static createTaiwanWords(count: number = 10): TaiwanWord[] {
    const commonWords = [
      { traditional: '你好', simplified: '你好', mainland_pinyin: 'nǐ hǎo', taiwan_pinyin: 'nǐ hǎo', english: 'hello', difficulty: 1 },
      { traditional: '謝謝', simplified: '谢谢', mainland_pinyin: 'xiè xiè', taiwan_pinyin: 'xiè xiè', english: 'thank you', difficulty: 1 },
      { traditional: '是', simplified: '是', mainland_pinyin: 'shì', taiwan_pinyin: 'sì', english: 'to be', difficulty: 1 },
      { traditional: '知道', simplified: '知道', mainland_pinyin: 'zhī dào', taiwan_pinyin: 'zī dào', english: 'to know', difficulty: 2 },
      { traditional: '吃飯', simplified: '吃饭', mainland_pinyin: 'chī fàn', taiwan_pinyin: 'cī fàn', english: 'to eat', difficulty: 2 },
      { traditional: '學習', simplified: '学习', mainland_pinyin: 'xué xí', taiwan_pinyin: 'xué xí', english: 'to study', difficulty: 2 },
      { traditional: '計程車', simplified: '出租车', mainland_pinyin: 'chū zū chē', taiwan_pinyin: 'jì chéng chē', english: 'taxi', difficulty: 3 },
      { traditional: '垃圾', simplified: '垃圾', mainland_pinyin: 'lā jī', taiwan_pinyin: 'lè sè', english: 'garbage', difficulty: 2 },
      { traditional: '軟體', simplified: '软件', mainland_pinyin: 'ruǎn jiàn', taiwan_pinyin: 'ruǎn tǐ', english: 'software', difficulty: 4 },
      { traditional: '機車', simplified: '摩托车', mainland_pinyin: 'mó tuō chē', taiwan_pinyin: 'jī chē', english: 'motorcycle', difficulty: 3 }
    ];

    const selectedWords = faker.helpers.arrayElements(commonWords, Math.min(count, commonWords.length));
    
    return selectedWords.map(word => ({
      id: faker.string.uuid(),
      ...word,
      bopomofo: this.generateBopomofo(word.taiwan_pinyin),
      tone_pattern: this.extractTones(word.taiwan_pinyin),
      frequency_rank: faker.number.int({ min: 1, max: 10000 }),
      categories: faker.helpers.arrayElements([
        'daily_life', 'transportation', 'food', 'family', 'work', 
        'technology', 'education', 'health', 'entertainment'
      ], faker.number.int({ min: 1, max: 3 })),
      example_sentences: [
        {
          traditional: `我${word.traditional}。`,
          simplified: `我${word.simplified}。`,
          pinyin: `wǒ ${word.taiwan_pinyin}.`,
          english: `I ${word.english}.`
        }
      ],
      audio_url: `tests/test-data/audio/${word.traditional}-${word.taiwan_pinyin.replace(/\s/g, '_')}.wav`,
      created_at: faker.date.recent()
    }));
  }

  /**
   * Create pronunciation practice session data
   */
  static createPronunciationSession(words: TaiwanWord[]): PronunciationSession {
    return {
      id: faker.string.uuid(),
      user_id: faker.string.uuid(),
      words: words,
      session_type: faker.helpers.arrayElement(['practice', 'assessment', 'game', 'review']),
      estimated_duration_minutes: faker.number.int({ min: 5, max: 15 }),
      difficulty_level: faker.number.int({ min: 1, max: 5 }),
      focus_areas: faker.helpers.arrayElements([
        'tones', 'initials', 'finals', 'rhythm', 'intonation'
      ], faker.number.int({ min: 1, max: 3 })),
      taiwan_accent_emphasis: faker.datatype.boolean({ probability: 0.7 }),
      adhd_optimizations: {
        micro_sessions_enabled: faker.datatype.boolean({ probability: 0.8 }),
        visual_feedback_frequency: faker.helpers.arrayElement(['low', 'medium', 'high']),
        break_reminders_enabled: faker.datatype.boolean({ probability: 0.9 }),
        gamification_elements: faker.helpers.arrayElements([
          'points', 'streaks', 'badges', 'leaderboard', 'achievements'
        ], faker.number.int({ min: 1, max: 3 }))
      },
      created_at: faker.date.recent()
    };
  }

  /**
   * Create voice game session data
   */
  static createVoiceGameSession(gameType: 'snake' | 'pacman' | 'tower_defense' = 'snake'): VoiceGameSession {
    const gameWords = this.createTaiwanWords(10);
    
    return {
      id: faker.string.uuid(),
      user_id: faker.string.uuid(),
      game_type: gameType,
      words: gameWords,
      difficulty_level: faker.number.int({ min: 1, max: 5 }),
      movement_sensitivity: faker.number.float({ min: 0.5, max: 1.5 }),
      accuracy_thresholds: {
        no_movement: 0.6,
        slow_movement: 0.7,
        normal_movement: 0.8,
        fast_movement: 0.9,
        boost_movement: 0.95
      },
      game_settings: {
        grid_size: gameType === 'snake' ? { width: 20, height: 20 } : { width: 25, height: 25 },
        initial_speed: faker.number.float({ min: 0.5, max: 2.0 }),
        power_up_frequency: faker.number.float({ min: 0.1, max: 0.3 }),
        combo_multiplier_enabled: faker.datatype.boolean({ probability: 0.8 })
      },
      performance_targets: {
        min_accuracy: 0.7,
        target_words_per_minute: faker.number.int({ min: 8, max: 15 }),
        max_latency_ms: 100
      },
      created_at: faker.date.recent()
    };
  }

  /**
   * Create 3D garden visualization state
   */
  static create3DGardenState(progressLevel: number = 1): GardenVisualizationState {
    const flowerCount = Math.floor(progressLevel * 10);
    const flowers = Array.from({ length: flowerCount }, (_, i) => ({
      id: faker.string.uuid(),
      type: faker.helpers.arrayElement(['cherry_blossom', 'plum_blossom', 'orchid', 'bamboo', 'lotus']),
      position: {
        x: faker.number.float({ min: -50, max: 50 }),
        y: faker.number.float({ min: 0, max: 10 }),
        z: faker.number.float({ min: -50, max: 50 })
      },
      color: faker.color.rgb(),
      size: faker.number.float({ min: 0.5, max: 2.0 }),
      bloom_stage: faker.number.float({ min: 0, max: 1 }),
      created_at: faker.date.recent()
    }));

    return {
      id: faker.string.uuid(),
      user_id: faker.string.uuid(),
      tree_height: Math.log(progressLevel + 1) * 10,
      tree_fullness: Math.min(progressLevel / 10, 1.0),
      flowers: flowers,
      environment: {
        lighting: faker.helpers.arrayElement(['dawn', 'morning', 'afternoon', 'evening', 'night']),
        weather: faker.helpers.arrayElement(['clear', 'cloudy', 'misty', 'light_rain']),
        season: faker.helpers.arrayElement(['spring', 'summer', 'autumn', 'winter']),
        wind_intensity: faker.number.float({ min: 0, max: 1 })
      },
      particles: Array.from({ length: faker.number.int({ min: 0, max: 20 }) }, () => ({
        id: faker.string.uuid(),
        type: faker.helpers.arrayElement(['sparkle', 'leaf', 'petal', 'light']),
        position: {
          x: faker.number.float({ min: -100, max: 100 }),
          y: faker.number.float({ min: 0, max: 50 }),
          z: faker.number.float({ min: -100, max: 100 })
        },
        velocity: {
          x: faker.number.float({ min: -1, max: 1 }),
          y: faker.number.float({ min: -1, max: 1 }),
          z: faker.number.float({ min: -1, max: 1 })
        },
        life_span_ms: faker.number.int({ min: 1000, max: 5000 })
      })),
      performance_stats: {
        target_fps: 120,
        current_fps: faker.number.float({ min: 115, max: 120 }),
        frame_time_ms: faker.number.float({ min: 7, max: 8.5 }),
        memory_usage_mb: faker.number.float({ min: 150, max: 200 }),
        draw_calls: faker.number.int({ min: 100, max: 500 })
      },
      achievements: faker.helpers.arrayElements([
        'first_word', 'week_streak', 'perfect_pronunciation', 'game_master', 
        'garden_bloom', 'cultural_explorer', 'tone_master', 'speed_learner'
      ], faker.number.int({ min: 0, max: 4 })),
      created_at: faker.date.recent(),
      last_updated: faker.date.recent()
    };
  }

  /**
   * Create contribution/observation data
   */
  static createContribution(observerId: string, studentId: string): WordContribution {
    const word = this.createTaiwanWords(1)[0];
    
    return {
      id: faker.string.uuid(),
      observer_id: observerId,
      student_id: studentId,
      word: word,
      contribution_type: faker.helpers.arrayElement(['word', 'photo', 'audio', 'video', 'correction']),
      context: faker.lorem.sentence(),
      media_urls: [],
      pronunciation_notes: faker.helpers.arrayElement([
        'Focus on the third tone',
        'Taiwan pronunciation uses "sì" not "shì"',
        'Emphasize the final consonant',
        'This is a common daily expression'
      ]),
      cultural_context: faker.lorem.paragraph(),
      review_status: faker.helpers.arrayElement(['pending', 'approved', 'rejected', 'needs_revision']),
      quality_flags: faker.helpers.arrayElements([
        'verified_native_speaker', 'taiwan_specific', 'common_usage', 
        'beginner_friendly', 'advanced_usage'
      ], faker.number.int({ min: 0, max: 3 })),
      created_at: faker.date.recent()
    };
  }

  /**
   * Generate Bopomofo from Pinyin (simplified approximation)
   */
  private static generateBopomofo(pinyin: string): string {
    // Simplified Bopomofo generation - in real implementation would use proper conversion
    const bopomofMap: { [key: string]: string } = {
      'nǐ': 'ㄋㄧˇ',
      'hǎo': 'ㄏㄠˇ',
      'xiè': 'ㄒㄧㄝˋ',
      'sì': 'ㄙˋ',
      'zī': 'ㄗ',
      'dào': 'ㄉㄠˋ',
      'cī': 'ㄘ',
      'fàn': 'ㄈㄢˋ'
    };

    return pinyin.split(' ')
      .map(syllable => bopomofMap[syllable] || 'ㄅㄆㄇ')
      .join(' ');
  }

  /**
   * Extract tone pattern from Pinyin
   */
  private static extractTones(pinyin: string): number[] {
    const toneMap: { [key: string]: number } = {
      'ā': 1, 'á': 2, 'ǎ': 3, 'à': 4,
      'ē': 1, 'é': 2, 'ě': 3, 'è': 4,
      'ī': 1, 'í': 2, 'ǐ': 3, 'ì': 4,
      'ō': 1, 'ó': 2, 'ǒ': 3, 'ò': 4,
      'ū': 1, 'ú': 2, 'ǔ': 3, 'ù': 4,
      'ǖ': 1, 'ǘ': 2, 'ǚ': 3, 'ǜ': 4
    };

    const tones: number[] = [];
    for (const char of pinyin) {
      if (toneMap[char]) {
        tones.push(toneMap[char]);
      }
    }
    
    return tones.length > 0 ? tones : [5]; // 5 for neutral tone
  }

  /**
   * Create device information for cross-device testing
   */
  static createDeviceInfo(deviceType: 'iPad' | 'iPhone' | 'desktop' = 'iPad'): DeviceInfo {
    const deviceSpecs = {
      iPad: {
        model: 'iPad Pro 12.9"',
        os: 'iPadOS',
        version: '18.6',
        screen: { width: 1024, height: 1366, dpi: 264 },
        features: ['ProMotion', 'HDR', 'P3_color', 'Metal_3']
      },
      iPhone: {
        model: 'iPhone 14 Pro',
        os: 'iOS', 
        version: '17.5',
        screen: { width: 393, height: 852, dpi: 460 },
        features: ['ProMotion', 'HDR', 'P3_color', 'Metal_3']
      },
      desktop: {
        model: 'MacBook Pro',
        os: 'macOS',
        version: '14.0',
        screen: { width: 1920, height: 1080, dpi: 220 },
        features: ['Metal_3', 'discrete_gpu']
      }
    };

    const spec = deviceSpecs[deviceType];
    
    return {
      id: faker.string.uuid(),
      user_id: faker.string.uuid(),
      device_type: deviceType,
      model: spec.model,
      os: spec.os,
      os_version: spec.version,
      app_version: '1.0.0',
      screen_resolution: spec.screen,
      capabilities: spec.features,
      microphone_available: faker.datatype.boolean({ probability: 0.9 }),
      camera_available: faker.datatype.boolean({ probability: 0.8 }),
      network_type: faker.helpers.arrayElement(['wifi', '5g', '4g', 'ethernet']),
      battery_level: faker.number.float({ min: 0.2, max: 1.0 }),
      performance_profile: faker.helpers.arrayElement(['power_saver', 'balanced', 'performance']),
      registered_at: faker.date.recent(),
      last_sync: faker.date.recent()
    };
  }
}

// Type definitions for test data structures

export interface TestStudent {
  id: string;
  email: string;
  password: string;
  role: 'student';
  subscription_tier: 'trial' | 'starter' | 'premium';
  source_languages: string[];
  adhd_preferences: {
    max_session_duration_minutes: number;
    preferred_break_interval_minutes: number;
    visual_feedback_intensity: 'low' | 'medium' | 'high';
    audio_feedback_enabled: boolean;
    gamification_level: 'minimal' | 'moderate' | 'full';
  };
  learning_preferences: {
    primary_script: 'traditional' | 'simplified';
    pronunciation_guide: 'pinyin' | 'bopomofo' | 'both';
    taiwan_accent_preferred: boolean;
    voice_speed: 'slow' | 'normal' | 'fast';
    difficulty_progression: 'gradual' | 'adaptive' | 'challenging';
  };
  created_at: Date;
}

export interface TestObserver {
  id: string;
  email: string;
  password: string;
  role: 'teacher' | 'tutor' | 'native_speaker' | 'family';
  name: string;
  languages: string[];
  specializations: string[];
  location: string;
  timezone: string;
  created_at: Date;
}

export interface TaiwanWord {
  id: string;
  traditional: string;
  simplified: string;
  mainland_pinyin: string;
  taiwan_pinyin: string;
  bopomofo: string;
  english: string;
  tone_pattern: number[];
  difficulty: number;
  frequency_rank: number;
  categories: string[];
  example_sentences: Array<{
    traditional: string;
    simplified: string;
    pinyin: string;
    english: string;
  }>;
  audio_url: string;
  created_at: Date;
}

export interface PronunciationSession {
  id: string;
  user_id: string;
  words: TaiwanWord[];
  session_type: 'practice' | 'assessment' | 'game' | 'review';
  estimated_duration_minutes: number;
  difficulty_level: number;
  focus_areas: string[];
  taiwan_accent_emphasis: boolean;
  adhd_optimizations: {
    micro_sessions_enabled: boolean;
    visual_feedback_frequency: 'low' | 'medium' | 'high';
    break_reminders_enabled: boolean;
    gamification_elements: string[];
  };
  created_at: Date;
}

export interface VoiceGameSession {
  id: string;
  user_id: string;
  game_type: 'snake' | 'pacman' | 'tower_defense';
  words: TaiwanWord[];
  difficulty_level: number;
  movement_sensitivity: number;
  accuracy_thresholds: {
    no_movement: number;
    slow_movement: number;
    normal_movement: number;
    fast_movement: number;
    boost_movement: number;
  };
  game_settings: {
    grid_size: { width: number; height: number };
    initial_speed: number;
    power_up_frequency: number;
    combo_multiplier_enabled: boolean;
  };
  performance_targets: {
    min_accuracy: number;
    target_words_per_minute: number;
    max_latency_ms: number;
  };
  created_at: Date;
}

export interface GardenVisualizationState {
  id: string;
  user_id: string;
  tree_height: number;
  tree_fullness: number;
  flowers: Array<{
    id: string;
    type: string;
    position: { x: number; y: number; z: number };
    color: string;
    size: number;
    bloom_stage: number;
    created_at: Date;
  }>;
  environment: {
    lighting: string;
    weather: string;
    season: string;
    wind_intensity: number;
  };
  particles: Array<{
    id: string;
    type: string;
    position: { x: number; y: number; z: number };
    velocity: { x: number; y: number; z: number };
    life_span_ms: number;
  }>;
  performance_stats: {
    target_fps: number;
    current_fps: number;
    frame_time_ms: number;
    memory_usage_mb: number;
    draw_calls: number;
  };
  achievements: string[];
  created_at: Date;
  last_updated: Date;
}

export interface WordContribution {
  id: string;
  observer_id: string;
  student_id: string;
  word: TaiwanWord;
  contribution_type: 'word' | 'photo' | 'audio' | 'video' | 'correction';
  context: string;
  media_urls: string[];
  pronunciation_notes: string;
  cultural_context: string;
  review_status: 'pending' | 'approved' | 'rejected' | 'needs_revision';
  quality_flags: string[];
  created_at: Date;
}

export interface DeviceInfo {
  id: string;
  user_id: string;
  device_type: 'iPad' | 'iPhone' | 'desktop';
  model: string;
  os: string;
  os_version: string;
  app_version: string;
  screen_resolution: { width: number; height: number; dpi: number };
  capabilities: string[];
  microphone_available: boolean;
  camera_available: boolean;
  network_type: string;
  battery_level: number;
  performance_profile: string;
  registered_at: Date;
  last_sync: Date;
}