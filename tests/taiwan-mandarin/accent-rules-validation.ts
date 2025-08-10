import { test, expect, Page } from '@playwright/test';
import { TestDataFactory, TaiwanWord } from '../utils/helpers/test-data-factory';
import { VoiceTestingFramework } from '../utils/helpers/voice-testing-framework';

/**
 * Taiwan Mandarin Accent Rules Validation Tests
 * 
 * This suite validates Taiwan-specific pronunciation features:
 * - zh/sh/ch → z/s/c pronunciation shifts
 * - Erhua (兒化音) reduction patterns
 * - Bopomofo (注音符號) input and display
 * - Taiwan vs Mainland pronunciation acceptance
 * - Regional vocabulary preferences (計程車 vs 出租車)
 * - Tone pattern variations
 * - Cultural context integration
 * - Native speaker validation workflows
 * 
 * Tests ensure learners get authentic Taiwan Mandarin education
 */

interface TaiwanAccentRule {
  rule_name: string;
  mainland_pattern: string;
  taiwan_pattern: string;
  examples: Array<{
    word: string;
    mainland_pronunciation: string;
    taiwan_pronunciation: string;
    bopomofo: string;
  }>;
  acceptance_tolerance: number;
}

class TaiwanMandarinTestFramework {
  private page: Page;
  private voiceFramework: VoiceTestingFramework;

  constructor(page: Page) {
    this.page = page;
    this.voiceFramework = new VoiceTestingFramework(page, {
      accent: 'taiwan',
      tolerance: 0.15,
      latency_target_ms: 100,
      accuracy_thresholds: {
        no_movement: 0.6,
        slow_movement: 0.7,
        normal_movement: 0.8,
        fast_movement: 0.9,
        boost_movement: 0.95
      }
    });
  }

  async initializeTaiwanMandarinTesting(): Promise<void> {
    console.log('🇹🇼 Initializing Taiwan Mandarin Testing Framework...');

    await this.voiceFramework.initialize();

    // Inject Taiwan-specific testing utilities
    await this.page.addInitScript(() => {
      // @ts-ignore
      window.taiwanMandarinTest = {
        accentRules: {
          'zh_to_z': { mainland: 'zh', taiwan: 'z', examples: ['知道', '中文', '這裡'] },
          'sh_to_s': { mainland: 'sh', taiwan: 's', examples: ['是', '什麼', '上海'] },
          'ch_to_c': { mainland: 'ch', taiwan: 'c', examples: ['吃飯', '出去', '車站'] },
          'erhua_reduction': { mainland: 'er', taiwan: '', examples: ['這兒', '那兒', '兒子'] }
        },
        
        pronunciationValidation: {
          currentRule: null,
          testResults: [],
          
          validateAccentRule(word: string, mainland: string, taiwan: string, actual: string): boolean {
            // Simplified validation logic for testing
            const taiwanScore = this.calculateSimilarity(actual, taiwan);
            const mainlandScore = this.calculateSimilarity(actual, mainland);
            
            return taiwanScore >= mainlandScore;
          },
          
          calculateSimilarity(pronunciation1: string, pronunciation2: string): number {
            // Simplified phonetic similarity calculation
            if (pronunciation1 === pronunciation2) return 1.0;
            
            // Check for Taiwan accent patterns
            const p1Normalized = this.normalizeTaiwanPronunciation(pronunciation1);
            const p2Normalized = this.normalizeTaiwanPronunciation(pronunciation2);
            
            return p1Normalized === p2Normalized ? 0.9 : 0.7;
          },
          
          normalizeTaiwanPronunciation(pronunciation: string): string {
            return pronunciation
              .replace(/zh/g, 'z')
              .replace(/sh/g, 's') 
              .replace(/ch/g, 'c')
              .replace(/er(?!.*[aeiou])/g, ''); // Remove erhua
          }
        },
        
        bopomofTest: {
          validateBopomofoInput(input: string): boolean {
            // Check if input contains valid Bopomofo characters
            const bopomofRegex = /^[ㄅ-ㄭˊˇˋ˙\s]+$/;
            return bopomofRegex.test(input);
          },
          
          convertPinyinToBopomofo(pinyin: string): string {
            // Simplified conversion for testing
            const conversionMap: { [key: string]: string } = {
              'ni': 'ㄋㄧ',
              'hao': 'ㄏㄠ',
              'xie': 'ㄒㄧㄝ',
              'shi': 'ㄕ',
              'si': 'ㄙ', // Taiwan pronunciation
              'zhi': 'ㄓ',
              'zi': 'ㄗ', // Taiwan pronunciation
              'chi': 'ㄔ',
              'ci': 'ㄘ'  // Taiwan pronunciation
            };
            
            return conversionMap[pinyin.toLowerCase()] || pinyin;
          }
        }
      };
    });

    console.log('✅ Taiwan Mandarin testing framework initialized');
  }

  getTaiwanAccentRules(): TaiwanAccentRule[] {
    return [
      {
        rule_name: 'Retroflex to Alveolar (zh → z)',
        mainland_pattern: 'zh',
        taiwan_pattern: 'z',
        examples: [
          {
            word: '知道',
            mainland_pronunciation: 'zhī dào',
            taiwan_pronunciation: 'zī dào',
            bopomofo: 'ㄗ ㄉㄠˋ'
          },
          {
            word: '中文',
            mainland_pronunciation: 'zhōng wén',
            taiwan_pronunciation: 'zōng wén',
            bopomofo: 'ㄗㄨㄥ ㄨㄣˊ'
          },
          {
            word: '這裡',
            mainland_pronunciation: 'zhè lǐ',
            taiwan_pronunciation: 'zè lǐ',
            bopomofo: 'ㄗㄜˋ ㄌㄧˇ'
          }
        ],
        acceptance_tolerance: 0.85
      },
      {
        rule_name: 'Fricative Simplification (sh → s)',
        mainland_pattern: 'sh',
        taiwan_pattern: 's',
        examples: [
          {
            word: '是',
            mainland_pronunciation: 'shì',
            taiwan_pronunciation: 'sì',
            bopomofo: 'ㄙˋ'
          },
          {
            word: '什麼',
            mainland_pronunciation: 'shén me',
            taiwan_pronunciation: 'sén me',
            bopomofo: 'ㄙㄣˊ ㄇㄜ˙'
          },
          {
            word: '上海',
            mainland_pronunciation: 'shàng hǎi',
            taiwan_pronunciation: 'sàng hǎi',
            bopomofo: 'ㄙㄤˋ ㄏㄞˇ'
          }
        ],
        acceptance_tolerance: 0.85
      },
      {
        rule_name: 'Affricate Simplification (ch → c)',
        mainland_pattern: 'ch',
        taiwan_pattern: 'c',
        examples: [
          {
            word: '吃飯',
            mainland_pronunciation: 'chī fàn',
            taiwan_pronunciation: 'cī fàn',
            bopomofo: 'ㄘ ㄈㄢˋ'
          },
          {
            word: '出去',
            mainland_pronunciation: 'chū qù',
            taiwan_pronunciation: 'cū qù',
            bopomofo: 'ㄘㄨ ㄑㄩˋ'
          },
          {
            word: '車站',
            mainland_pronunciation: 'chē zhàn',
            taiwan_pronunciation: 'cē zàn',
            bopomofo: 'ㄘㄜ ㄗㄢˋ'
          }
        ],
        acceptance_tolerance: 0.85
      },
      {
        rule_name: 'Erhua Reduction (兒化音)',
        mainland_pattern: 'r',
        taiwan_pattern: '',
        examples: [
          {
            word: '這兒',
            mainland_pronunciation: 'zhèr',
            taiwan_pronunciation: 'zè',
            bopomofo: 'ㄗㄜˋ'
          },
          {
            word: '那兒',
            mainland_pronunciation: 'nàr',
            taiwan_pronunciation: 'nà',
            bopomofo: 'ㄋㄚˋ'
          },
          {
            word: '兒子',
            mainland_pronunciation: 'ér zi',
            taiwan_pronunciation: 'é zi',
            bopomofo: 'ㄜˊ ㄗ˙'
          }
        ],
        acceptance_tolerance: 0.80
      }
    ];
  }
}

test.describe('Taiwan Mandarin Accent Rules Validation', () => {

  test('Given Taiwan accent preference, when learning pronunciation, then zh/sh/ch sounds are correctly transformed to z/s/c', async ({ page }) => {
    // GIVEN: Taiwan accent preference enabled
    const framework = new TaiwanMandarinTestFramework(page);
    await framework.initializeTaiwanMandarinTesting();

    await page.goto('/app/learn');
    
    // Enable Taiwan accent preference
    await page.locator('[data-testid="accent-selector"]').selectOption('taiwan');
    await page.locator('[data-testid="pronunciation-guide"]').selectOption('bopomofo');

    const accentRules = framework.getTaiwanAccentRules();

    for (const rule of accentRules.slice(0, 3)) { // Test first 3 rules (not erhua)
      console.log(`🇹🇼 Testing rule: ${rule.rule_name}`);

      for (const example of rule.examples) {
        // WHEN: Student practices pronunciation
        await page.locator('[data-testid="practice-word"]').fill(example.word);
        
        // Test Taiwan pronunciation
        const taiwanInput = framework.voiceFramework.createTaiwanVoiceInput(
          example.word, 
          0.90
        );
        const taiwanResult = await framework.voiceFramework.simulateVoiceInput(taiwanInput);

        // Test Mainland pronunciation for comparison
        const mainlandInput = {
          word: example.word,
          pronunciation: example.mainland_pronunciation,
          accuracy: 0.85,
          confidence: 0.88,
          duration_ms: 1200,
          taiwan_specific: false
        };
        const mainlandResult = await framework.voiceFramework.simulateVoiceInput(mainlandInput);

        // THEN: Taiwan pronunciation scores higher than Mainland
        expect(taiwanResult.calculated_accuracy).toBeGreaterThan(mainlandResult.calculated_accuracy);
        expect(taiwanResult.calculated_accuracy).toBeGreaterThanOrEqual(rule.acceptance_tolerance);

        // Verify Bopomofo display
        const bopomofDisplay = await page.locator('[data-testid="bopomofo-display"]').textContent();
        expect(bopomofDisplay).toContain(example.bopomofo);

        console.log(`   ✅ ${example.word}: Taiwan ${taiwanResult.calculated_accuracy.toFixed(2)} > Mainland ${mainlandResult.calculated_accuracy.toFixed(2)}`);
      }
    }
  });

  test('Given erhua reduction rule, when encountering 兒化音, then Taiwan pronunciation omits the r-sound', async ({ page }) => {
    const framework = new TaiwanMandarinTestFramework(page);
    await framework.initializeTaiwanMandarinTesting();

    await page.goto('/app/learn');
    await page.locator('[data-testid="accent-selector"]').selectOption('taiwan');

    const erhuaRule = framework.getTaiwanAccentRules().find(rule => rule.rule_name.includes('Erhua'));
    expect(erhuaRule).toBeDefined();

    for (const example of erhuaRule!.examples) {
      console.log(`🗣️ Testing erhua reduction: ${example.word}`);

      // Test Taiwan pronunciation (without erhua)
      const taiwanInput = framework.voiceFramework.createTaiwanVoiceInput(example.word, 0.88);
      const taiwanResult = await framework.voiceFramework.simulateVoiceInput(taiwanInput);

      // Test Mainland pronunciation (with erhua)
      const mainlandInput = {
        word: example.word,
        pronunciation: example.mainland_pronunciation,
        accuracy: 0.85,
        confidence: 0.87,
        duration_ms: 1300,
        taiwan_specific: false
      };
      const mainlandResult = await framework.voiceFramework.simulateVoiceInput(mainlandInput);

      // Taiwan (no erhua) should score higher
      expect(taiwanResult.calculated_accuracy).toBeGreaterThan(mainlandResult.calculated_accuracy);

      // Verify pronunciation guide shows Taiwan form
      const pronunciationGuide = await page.locator('[data-testid="taiwan-pronunciation"]').textContent();
      expect(pronunciationGuide).toContain(example.taiwan_pronunciation);
      expect(pronunciationGuide).not.toContain('r'); // No r-sound in Taiwan version

      console.log(`   ✅ ${example.word}: ${example.mainland_pronunciation} → ${example.taiwan_pronunciation}`);
    }
  });

});

test.describe('Bopomofo (注音符號) Input and Display', () => {

  test('Given Bopomofo preference, when inputting and displaying words, then 注音符號 is used correctly', async ({ page }) => {
    const framework = new TaiwanMandarinTestFramework(page);
    await framework.initializeTaiwanMandarinTesting();

    await page.goto('/app/learn');
    
    // GIVEN: Bopomofo preference selected
    await page.locator('[data-testid="pronunciation-guide"]').selectOption('bopomofo');
    
    const taiwanWords = TestDataFactory.createTaiwanWords(5);

    for (const word of taiwanWords) {
      // WHEN: Displaying word pronunciation
      await page.locator('[data-testid="practice-word"]').fill(word.traditional);
      
      // THEN: Bopomofo is displayed correctly
      await expect(page.locator('[data-testid="bopomofo-display"]')).toBeVisible();
      
      const bopomofText = await page.locator('[data-testid="bopomofo-display"]').textContent();
      
      // Validate Bopomofo characters
      const isValidBopomofo = await page.evaluate((bopomofo) => {
        // @ts-ignore
        return window.taiwanMandarinTest.bopomofTest.validateBopomofoInput(bopomofo);
      }, bopomofText || '');
      
      expect(isValidBopomofo).toBeTruthy();
      
      // Verify it contains actual Bopomofo characters, not just pinyin
      expect(bopomofText).toMatch(/[ㄅ-ㄭ]/);
      
      console.log(`📝 ${word.traditional}: ${bopomofText}`);
    }
  });

  test('Given Bopomofo input method, when typing pronunciation, then system accepts 注音符號 input', async ({ page }) => {
    const framework = new TaiwanMandarinTestFramework(page);
    await framework.initializeTaiwanMandarinTesting();

    await page.goto('/app/contribute');
    await page.locator('[data-testid="pronunciation-guide"]').selectOption('bopomofo');

    // Test Bopomofo input in contribution form
    const bopomofExamples = [
      { pinyin: 'ni hao', bopomofo: 'ㄋㄧˇ ㄏㄠˇ', word: '你好' },
      { pinyin: 'xie xie', bopomofo: 'ㄒㄧㄝˋ ㄒㄧㄝˋ', word: '謝謝' },
      { pinyin: 'si', bopomofo: 'ㄙˋ', word: '是' } // Taiwan pronunciation
    ];

    for (const example of bopomofExamples) {
      await page.locator('[data-testid="word-input"]').fill(example.word);
      await page.locator('[data-testid="pronunciation-input"]').fill(example.bopomofo);

      // Verify input is accepted
      const inputValue = await page.locator('[data-testid="pronunciation-input"]').inputValue();
      expect(inputValue).toBe(example.bopomofo);

      // Submit and verify processing
      await page.locator('[data-testid="validate-pronunciation"]').click();
      await page.waitForSelector('[data-testid="pronunciation-feedback"]');

      const feedback = await page.locator('[data-testid="pronunciation-feedback"]').textContent();
      expect(feedback).toContain('Bopomofo accepted');

      console.log(`✅ Bopomofo input accepted: ${example.word} → ${example.bopomofo}`);
    }
  });

});

test.describe('Taiwan Regional Vocabulary', () => {

  test('Given Taiwan regional preferences, when learning vocabulary, then Taiwan-specific terms are prioritized', async ({ page }) => {
    const framework = new TaiwanMandarinTestFramework(page);
    await framework.initializeTaiwanMandarinTesting();

    await page.goto('/app/learn');
    await page.locator('[data-testid="regional-preference"]').selectOption('taiwan');

    // Taiwan vs Mainland vocabulary differences
    const regionalPairs = [
      { concept: 'taxi', taiwan: '計程車', mainland: '出租車', taiwan_pinyin: 'jì chéng chē' },
      { concept: 'software', taiwan: '軟體', mainland: '軟件', taiwan_pinyin: 'ruǎn tǐ' },
      { concept: 'motorcycle', taiwan: '機車', mainland: '摩托車', taiwan_pinyin: 'jī chē' },
      { concept: 'garbage', taiwan: '垃圾', mainland: '垃圾', taiwan_pinyin: 'lè sè' }, // Different pronunciation
      { concept: 'pineapple', taiwan: '鳳梨', mainland: '菠蘿', taiwan_pinyin: 'fèng lí' }
    ];

    for (const pair of regionalPairs) {
      // Search for vocabulary by concept
      await page.locator('[data-testid="vocabulary-search"]').fill(pair.concept);
      await page.locator('[data-testid="search-button"]').click();
      
      await page.waitForSelector('[data-testid="vocabulary-results"]');
      
      // THEN: Taiwan term appears first/prominently
      const results = await page.locator('[data-testid="vocabulary-item"]').all();
      expect(results.length).toBeGreaterThan(0);

      const firstResult = await results[0].locator('[data-testid="word-traditional"]').textContent();
      expect(firstResult).toBe(pair.taiwan);

      // Verify Taiwan pronunciation is shown
      const pronunciation = await results[0].locator('[data-testid="word-pronunciation"]').textContent();
      expect(pronunciation).toContain(pair.taiwan_pinyin);

      // Check if mainland alternative is shown as secondary
      const hasMainlandAlternative = await results[0].locator('[data-testid="mainland-alternative"]').isVisible();
      if (pair.taiwan !== pair.mainland) {
        expect(hasMainlandAlternative).toBeTruthy();
      }

      console.log(`🇹🇼 ${pair.concept}: ${pair.taiwan} (primary) vs ${pair.mainland} (secondary)`);
    }
  });

  test('Given cultural context, when displaying words, then Taiwan-specific cultural information is provided', async ({ page }) => {
    const framework = new TaiwanMandarinTestFramework(page);
    await framework.initializeTaiwanMandarinTesting();

    await page.goto('/app/learn');

    // Taiwan-specific cultural terms
    const culturalWords = [
      { word: '夜市', context: 'Taiwan night markets are famous worldwide' },
      { word: '便當', context: 'Taiwan-style lunch boxes' },
      { word: '珍珠奶茶', context: 'Bubble tea originated in Taiwan' },
      { word: '小吃', context: 'Taiwan street food culture' },
      { word: '颱風', context: 'Typhoons affect Taiwan seasonally' }
    ];

    for (const item of culturalWords) {
      await page.locator('[data-testid="practice-word"]').fill(item.word);
      
      // Check for cultural context display
      await expect(page.locator('[data-testid="cultural-context"]')).toBeVisible();
      
      const contextText = await page.locator('[data-testid="cultural-context"]').textContent();
      expect(contextText).toContain('Taiwan');
      
      // Verify it's not just generic Chinese context
      expect(contextText.toLowerCase()).not.toContain('mainland');
      expect(contextText.toLowerCase()).not.toContain('beijing');
      expect(contextText.toLowerCase()).not.toContain('china');

      console.log(`🏮 ${item.word}: Cultural context includes Taiwan-specific information`);
    }
  });

});

test.describe('Taiwan Pronunciation Tolerance and Feedback', () => {

  test('Given pronunciation attempts, when analyzing Taiwan Mandarin, then appropriate tolerance is applied', async ({ page }) => {
    const framework = new TaiwanMandarinTestFramework(page);
    await framework.initializeTaiwanMandarinTesting();

    await page.goto('/app/learn');
    await page.locator('[data-testid="accent-selector"]').selectOption('taiwan');

    // Test pronunciation tolerance for different accuracy levels
    const testCases = [
      { word: '是', target_accuracy: 0.95, expected_feedback: 'excellent' },
      { word: '知道', target_accuracy: 0.85, expected_feedback: 'good' },
      { word: '吃飯', target_accuracy: 0.75, expected_feedback: 'needs practice' },
      { word: '什麼', target_accuracy: 0.60, expected_feedback: 'try again' }
    ];

    for (const testCase of testCases) {
      const voiceInput = framework.voiceFramework.createTaiwanVoiceInput(
        testCase.word, 
        testCase.target_accuracy
      );
      
      const result = await framework.voiceFramework.simulateVoiceInput(voiceInput);
      
      // Verify appropriate feedback based on accuracy
      expect(result.feedback.visual).toBeTruthy();
      
      const feedbackText = result.feedback.text_content.toLowerCase();
      
      if (testCase.target_accuracy >= 0.9) {
        expect(feedbackText).toMatch(/excellent|perfect|great/);
      } else if (testCase.target_accuracy >= 0.8) {
        expect(feedbackText).toMatch(/good|well done|nice/);
      } else if (testCase.target_accuracy >= 0.7) {
        expect(feedbackText).toMatch(/practice|improve|close/);
      } else {
        expect(feedbackText).toMatch(/try again|repeat|listen/);
      }

      console.log(`📊 ${testCase.word}: ${(testCase.target_accuracy * 100).toFixed(0)}% → "${result.feedback.text_content}"`);
    }
  });

});

test.describe('Native Speaker Validation Integration', () => {

  test('Given native speaker contributions, when Taiwan native speakers provide content, then their pronunciation is treated as authoritative', async ({ page }) => {
    const framework = new TaiwanMandarinTestFramework(page);
    await framework.initializeTaiwanMandarinTesting();

    // Create Taiwan native speaker observer
    const nativeSpeaker = TestDataFactory.createObserver({
      role: 'native_speaker',
      languages: ['zh-TW'],
      specializations: ['pronunciation', 'taiwan_accent'],
      location: 'Taipei, Taiwan'
    });

    await page.goto('/app/observer');
    
    // Simulate native speaker contribution
    const contribution = TestDataFactory.createContribution('native-speaker-001', 'student-001');
    
    await page.evaluate((contrib) => {
      // @ts-ignore
      window.testAPI?.submitNativeSpeakerContribution(contrib);
    }, contribution);

    // WHEN: Native speaker provides Taiwan pronunciation
    await page.locator('[data-testid="contribute-word"]').click();
    await page.locator('[data-testid="traditional-input"]').fill('這裡');
    await page.locator('[data-testid="pronunciation-input"]').fill('zè lǐ'); // Taiwan pronunciation
    await page.locator('[data-testid="speaker-role"]').selectOption('native_taiwan');
    
    await page.locator('[data-testid="submit-contribution"]').click();

    // THEN: Contribution is marked as authoritative
    await expect(page.locator('[data-testid="contribution-status"]')).toHaveText('Authoritative Taiwan Pronunciation');
    
    // Verify it gets high priority in learning system
    const contributionData = await page.evaluate(() => {
      // @ts-ignore
      return window.testAPI?.getLatestContribution();
    });

    expect(contributionData.quality_flags).toContain('verified_native_speaker');
    expect(contributionData.quality_flags).toContain('taiwan_specific');
    expect(contributionData.review_status).toBe('approved'); // Auto-approved for native speakers
  });

});