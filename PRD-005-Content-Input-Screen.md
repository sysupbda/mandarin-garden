# PRD-005: Content Input & Learning Material Screen

## Executive Summary
This PRD defines the content input screen that enables learners to add new learning materials through multiple modalities: journaling daily experiences, transcribing street audio, and capturing traditional Chinese text from signs and menus using LLM-powered OCR and transcription services.

## 1. Overview

### 1.1 Purpose
Create an intuitive, multi-modal content input interface that transforms real-world Taiwan Mandarin encounters into structured learning materials, leveraging LLM APIs for intelligent text processing, transcription, and OCR capabilities.

### 1.2 Scope
- Journal-to-vocabulary conversion with LLM parsing
- Audio transcription from street recordings
- LLM-based OCR for traditional Chinese signs
- Intelligent content categorization and tagging
- Bulk import/export functionality

## 2. User Stories

### 2.1 Core User Stories
- **US-001**: As a learner, I want to journal my day and automatically extract vocabulary I need to learn
- **US-002**: As a learner, I want to record street conversations and learn the vocabulary used
- **US-003**: As a learner, I want to photograph menus and signs to learn practical vocabulary
- **US-004**: As a learner, I want the app to understand context and suggest related vocabulary
- **US-005**: As a learner, I want to organize content by source and situation
- **US-006**: As an advanced user, I want to import/export learning materials

### 2.2 Acceptance Criteria
- Journal parsing extracts relevant vocabulary within 2 seconds
- Audio transcription accuracy > 85% for clear recordings
- OCR accuracy > 90% for traditional Chinese characters
- Automatic tagging and categorization
- Support for batch processing multiple inputs

## 3. Functional Requirements

### 3.1 Journal Input System

#### 3.1.1 Smart Journal Interface
```typescript
interface JournalEntry {
  id: string;
  timestamp: Date;
  
  // User input
  input: {
    text: string;           // What user wants to express
    language: 'en' | 'fr' | 'de' ; // User's native language
    context: string;        // Where/when this happened
    mood?: string;          // Emotional context
  };
  
  // LLM processing results
  processed: {
    taiwanMandarin: string; // How to say it in Taiwan Mandarin
    vocabulary: ExtractedVocabulary[];
    grammar: GrammarPoint[];
    culturalNotes: string[];
    alternatives: AlternativeExpression[];
  };
  
  // Learning materials generated
  materials: {
    sentences: LearningSentence[];
    words: LearningWord[];
    phrases: CommonPhrase[];
    priority: 'immediate' | 'high' | 'medium' | 'low';
  };
}

class JournalProcessor {
  private llmService: LLMService;
  
  async processJournalEntry(
    entry: string,
    sourceLanguage: string
  ): Promise<ProcessedJournal> {
    // Send to LLM for analysis
    const prompt = this.buildJournalPrompt(entry, sourceLanguage);
    const llmResponse = await this.llmService.analyze(prompt);
    
    // Extract vocabulary and expressions
    const vocabulary = this.extractVocabulary(llmResponse);
    const sentences = this.extractSentences(llmResponse);
    
    // Generate learning materials
    const materials = await this.generateLearningMaterials(
      vocabulary,
      sentences
    );
    
    // Add cultural context
    const culturalContext = await this.addCulturalContext(
      materials,
      entry
    );
    
    return {
      originalEntry: entry,
      materials,
      culturalContext,
      suggestedPractice: this.suggestPracticeExercises(materials)
    };
  }
  
  private buildJournalPrompt(
    entry: string,
    sourceLanguage: string
  ): string {
    return `
      Convert this ${sourceLanguage} journal entry to Taiwan Mandarin:
      "${entry}"
      
      Please provide:
      1. Natural Taiwan Mandarin translation (using Taiwan-specific terms)
      2. Key vocabulary with:
         - Traditional characters
         - Bopomofo (ㄅㄆㄇㄈ)
         - Taiwan pronunciation (zh→z, sh→s, ch→c)
         - Meaning and usage
      3. Common phrases Taiwanese people would use in this situation
      4. Grammar patterns needed
      5. Cultural notes about expressing this in Taiwan
      
      Format as JSON with structure:
      {
        translation: string,
        vocabulary: [...],
        phrases: [...],
        grammar: [...],
        cultural_notes: [...]
      }
    `;
  }
}
```

#### 3.1.2 Contextual Vocabulary Extraction
```typescript
interface VocabularyExtractor {
  extract(
    text: string,
    context: LearningContext
  ): ExtractedVocabulary[];
  
  prioritize(
    vocabulary: ExtractedVocabulary[],
    userProfile: UserProfile
  ): PrioritizedVocabulary[];
  
  findRelated(
    word: string,
    limit: number
  ): RelatedVocabulary[];
}

class SmartVocabularyExtractor implements VocabularyExtractor {
  async extract(
    text: string,
    context: LearningContext
  ): Promise<ExtractedVocabulary[]> {
    // Use LLM to understand context and extract relevant vocabulary
    const llmAnalysis = await this.analyzeSituation(text, context);
    
    const vocabulary: ExtractedVocabulary[] = [];
    
    for (const word of llmAnalysis.vocabulary) {
      vocabulary.push({
        traditional: word.traditional,
        simplified: word.simplified,
        bopomofo: word.bopomofo,
        pinyin: word.pinyin,
        meaning: word.meaning,
        
        // Context-specific information
        context: {
          situation: context.situation, // restaurant, street, etc.
          formality: word.formality,    // formal, casual, slang
          frequency: word.frequency,     // how often used in Taiwan
          alternatives: word.alternatives
        },
        
        // Learning metadata
        difficulty: this.assessDifficulty(word),
        mnemonicSuggestion: await this.generateMnemonic(word),
        exampleSentences: await this.findExamples(word, context)
      });
    }
    
    return vocabulary;
  }
  
  private async analyzeSituation(
    text: string,
    context: LearningContext
  ): Promise<LLMAnalysis> {
    const prompt = `
      Analyze this situation and extract vocabulary:
      Text: "${text}"
      Context: ${JSON.stringify(context)}
      
      Extract vocabulary that would be useful for similar situations.
      Focus on practical, everyday Taiwan Mandarin usage.
      Include formal and casual variations where appropriate.
    `;
    
    return await this.llmService.analyze(prompt);
  }
}
```

### 3.2 Audio Transcription System

#### 3.2.1 Street Audio Processor
```typescript
interface AudioTranscriber {
  transcribe(
    audio: AudioBuffer,
    options: TranscriptionOptions
  ): Promise<TranscriptionResult>;
  
  extractVocabulary(
    transcription: TranscriptionResult
  ): VocabularyList;
  
  identifySpeakers(
    audio: AudioBuffer
  ): Speaker[];
}

class StreetAudioProcessor implements AudioTranscriber {
  private whisperAPI: WhisperAPI;
  private llmService: LLMService;
  
  async transcribe(
    audio: AudioBuffer,
    options: TranscriptionOptions
  ): Promise<TranscriptionResult> {
    // Pre-process audio for better transcription
    const processed = await this.preprocessAudio(audio);
    
    // Send to Whisper API for transcription
    const transcription = await this.whisperAPI.transcribe(processed, {
      language: 'zh',
      task: 'transcribe',
      ...options
    });
    
    // Post-process for Taiwan Mandarin specifics
    const taiwanized = await this.applyTaiwanCorrections(
      transcription
    );
    
    // Extract learning materials
    const materials = await this.extractLearningMaterials(
      taiwanized
    );
    
    return {
      text: taiwanized.text,
      segments: taiwanized.segments,
      vocabulary: materials.vocabulary,
      phrases: materials.phrases,
      confidence: transcription.confidence,
      warnings: this.detectTranscriptionIssues(transcription)
    };
  }
  
  private async preprocessAudio(
    audio: AudioBuffer
  ): Promise<AudioBuffer> {
    // Noise reduction
    const denoised = await this.reduceNoise(audio);
    
    // Normalize volume
    const normalized = await this.normalizeVolume(denoised);
    
    // Enhance speech frequencies
    const enhanced = await this.enhanceSpeech(normalized);
    
    return enhanced;
  }
  
  private async applyTaiwanCorrections(
    transcription: WhisperResult
  ): Promise<CorrectedTranscription> {
    // Use LLM to correct mainland Chinese to Taiwan usage
    const prompt = `
      This transcription is from Taiwan street conversation.
      Please correct any mainland Chinese terms to Taiwan usage:
      "${transcription.text}"
      
      Common corrections:
      - 計程車 (not 出租車)
      - 捷運 (not 地鐵)
      - 便當 (not 盒飯)
      
      Also ensure traditional characters are used.
    `;
    
    const corrected = await this.llmService.correct(prompt);
    
    return {
      text: corrected.text,
      segments: this.alignSegments(
        transcription.segments,
        corrected.text
      ),
      corrections: corrected.corrections
    };
  }
}
```

#### 3.2.2 Conversation Analysis
```typescript
interface ConversationAnalyzer {
  analyzeDialogue(
    transcription: TranscriptionResult
  ): DialogueAnalysis;
  
  extractPatterns(
    dialogue: DialogueAnalysis
  ): ConversationPatterns;
}

class TaiwanConversationAnalyzer implements ConversationAnalyzer {
  analyzeDialogue(
    transcription: TranscriptionResult
  ): DialogueAnalysis {
    return {
      speakers: this.identifySpeakers(transcription),
      turns: this.extractTurns(transcription),
      
      // Taiwan-specific elements
      politeness: this.analyzePoliteness(transcription),
      particles: this.extractParticles(transcription), // 啦, 喔, 嘛, etc.
      fillers: this.extractFillers(transcription),     // 那個, 就是
      
      // Practical phrases
      greetings: this.extractGreetings(transcription),
      responses: this.extractCommonResponses(transcription),
      questions: this.extractQuestionPatterns(transcription),
      
      // Learning suggestions
      keyPhrases: this.identifyKeyPhrases(transcription),
      culturalNotes: this.extractCulturalContext(transcription)
    };
  }
  
  private extractParticles(
    transcription: TranscriptionResult
  ): Particle[] {
    const taiwanParticles = [
      { char: '啦', usage: 'softening', example: '好啦' },
      { char: '喔', usage: 'acknowledgment', example: '是喔' },
      { char: '嘛', usage: 'emphasis', example: '對嘛' },
      { char: '欸', usage: 'attention', example: '欸，你看' },
      { char: '齁', usage: 'confirmation', example: '對齁' }
    ];
    
    const found: Particle[] = [];
    
    taiwanParticles.forEach(particle => {
      const occurrences = this.findOccurrences(
        transcription.text,
        particle.char
      );
      
      if (occurrences.length > 0) {
        found.push({
          ...particle,
          occurrences,
          frequency: occurrences.length,
          contexts: this.extractContexts(
            transcription.text,
            occurrences
          )
        });
      }
    });
    
    return found;
  }
}
```

### 3.3 Image OCR System

#### 3.3.1 Sign & Menu OCR
```typescript
interface ImageOCRProcessor {
  extractText(
    image: ImageData,
    options: OCROptions
  ): Promise<OCRResult>;
  
  enhanceImage(
    image: ImageData
  ): Promise<ImageData>;
  
  validateTraditionalChinese(
    text: string
  ): ValidationResult;
}

class TraditionalChineseOCR implements ImageOCRProcessor {
  private claudeVision: ClaudeVisionAPI;
  private gpt4Vision: GPT4VisionAPI;
  
  async extractText(
    image: ImageData,
    options: OCROptions
  ): Promise<OCRResult> {
    // Pre-process image for better OCR
    const enhanced = await this.enhanceImage(image);
    
    // Try multiple OCR engines for best results
    const results = await Promise.allSettled([
      this.claudeVision.analyze(enhanced, this.buildOCRPrompt()),
      this.gpt4Vision.analyze(enhanced, this.buildOCRPrompt())
    ]);
    
    // Combine and validate results
    const combined = this.combineOCRResults(results);
    const validated = await this.validateAndCorrect(combined);
    
    // Extract learning materials
    const materials = await this.extractLearningMaterials(validated);
    
    return {
      text: validated.text,
      confidence: validated.confidence,
      
      // Structured data
      items: materials.items,        // Menu items, sign text
      prices: materials.prices,       // If menu
      descriptions: materials.descriptions,
      
      // Learning content
      vocabulary: materials.vocabulary,
      phrases: materials.phrases,
      culturalContext: materials.context,
      
      // Visual elements
      layout: this.analyzeLayout(image),
      fonts: this.identifyFontStyles(image)
    };
  }
  
  private buildOCRPrompt(): string {
    return `
      Extract all traditional Chinese text from this image.
      This is likely a menu, sign, or notice from Taiwan.
      
      Please:
      1. Extract all visible traditional Chinese characters
      2. Preserve the layout and structure
      3. Include any prices or numbers
      4. Note any English or other languages present
      5. Identify the type of content (menu, sign, advertisement, etc.)
      
      For menus, structure as:
      - Category
      - Item name
      - Description (if any)
      - Price
      
      Output as structured JSON.
    `;
  }
  
  private async validateAndCorrect(
    ocrResult: RawOCRResult
  ): Promise<ValidatedOCR> {
    // Use LLM to validate and correct OCR errors
    const prompt = `
      Validate this OCR result from a Taiwan sign/menu.
      Correct any obvious character recognition errors.
      Ensure all characters are traditional Chinese.
      
      OCR Result: ${JSON.stringify(ocrResult)}
      
      Common OCR errors to check:
      - 巳 vs 已 vs 己
      - 貝 vs 見
      - 大 vs 太
      - 子 vs 了
      
      Return corrected text with confidence score.
    `;
    
    return await this.llmService.validateOCR(prompt);
  }
}
```

#### 3.3.2 Visual Context Analysis
```typescript
class VisualContextAnalyzer {
  analyzeImageContext(
    image: ImageData,
    ocrResult: OCRResult
  ): VisualContext {
    return {
      // Scene understanding
      sceneType: this.identifyScene(image), // restaurant, street, store
      businessType: this.identifyBusiness(ocrResult), // 小吃店, 便利商店
      
      // Cultural elements
      traditional: this.identifyTraditionalElements(image),
      modern: this.identifyModernElements(image),
      
      // Learning relevance
      practicalValue: this.assessPracticalValue(ocrResult),
      difficulty: this.assessDifficulty(ocrResult),
      
      // Suggestions
      relatedVocabulary: this.suggestRelatedVocabulary(
        ocrResult,
        this.identifyScene(image)
      ),
      situationalPhrases: this.suggestPhrases(
        this.identifyBusiness(ocrResult)
      )
    };
  }
  
  private identifyBusiness(ocrResult: OCRResult): BusinessType {
    const indicators = {
      '小吃': 'street_food',
      '麵': 'noodle_shop',
      '飯': 'rice_shop',
      '茶': 'tea_shop',
      '咖啡': 'coffee_shop',
      '便當': 'bento_shop',
      '滷味': 'braised_food',
      '飲料': 'beverage_shop'
    };
    
    for (const [key, type] of Object.entries(indicators)) {
      if (ocrResult.text.includes(key)) {
        return type as BusinessType;
      }
    }
    
    return 'unknown';
  }
}
```

### 3.4 Content Organization

#### 3.4.1 Smart Categorization
```typescript
interface ContentOrganizer {
  categorize(
    content: LearningContent
  ): Category[];
  
  tag(
    content: LearningContent
  ): Tag[];
  
  suggestRelated(
    content: LearningContent
  ): RelatedContent[];
}

class IntelligentOrganizer implements ContentOrganizer {
  async categorize(
    content: LearningContent
  ): Promise<Category[]> {
    const categories: Category[] = [];
    
    // Source-based category
    categories.push(this.getSourceCategory(content.source));
    
    // Situation-based category
    categories.push(await this.getSituationCategory(content));
    
    // Difficulty-based category
    categories.push(this.getDifficultyCategory(content));
    
    // Topic-based categories (can be multiple)
    const topics = await this.identifyTopics(content);
    categories.push(...topics);
    
    return categories;
  }
  
  async tag(content: LearningContent): Promise<Tag[]> {
    // Auto-generate tags using LLM
    const prompt = `
      Generate relevant tags for this Taiwan Mandarin learning content:
      ${JSON.stringify(content)}
      
      Consider:
      - HSK level
      - Practical situations (shopping, eating, transport)
      - Grammar patterns
      - Cultural relevance
      - Difficulty
    `;
    
    const llmTags = await this.llmService.generateTags(prompt);
    
    return [
      ...llmTags,
      ...this.generateSystemTags(content),
      ...this.generateContextTags(content)
    ];
  }
}
```

### 3.5 Import/Export System

#### 3.5.1 Bulk Import
```typescript
interface ImportSystem {
  importCSV(file: File): Promise<ImportResult>;
  importAnki(file: File): Promise<ImportResult>;
  importPleco(file: File): Promise<ImportResult>;
  validateImport(data: any): ValidationResult;
}

class BulkImportManager implements ImportSystem {
  async importCSV(file: File): Promise<ImportResult> {
    const text = await file.text();
    const parsed = this.parseCSV(text);
    
    // Validate and transform data
    const validated = await this.validateCSVData(parsed);
    
    // Convert to learning materials
    const materials = await this.convertToLearningMaterials(
      validated
    );
    
    // Check for duplicates
    const deduped = await this.removeDuplicates(materials);
    
    // Add to learning system
    const added = await this.addToSystem(deduped);
    
    return {
      total: parsed.length,
      imported: added.length,
      skipped: parsed.length - added.length,
      errors: validated.errors,
      warnings: validated.warnings
    };
  }
  
  private async validateCSVData(
    data: ParsedCSV
  ): Promise<ValidatedData> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    const valid: ValidRow[] = [];
    
    for (const row of data.rows) {
      // Check required fields
      if (!row.traditional || !row.meaning) {
        errors.push({
          row: row.index,
          field: 'required',
          message: 'Missing traditional characters or meaning'
        });
        continue;
      }
      
      // Validate traditional Chinese
      if (!this.isTraditionalChinese(row.traditional)) {
        warnings.push({
          row: row.index,
          field: 'traditional',
          message: 'May contain simplified characters'
        });
      }
      
      // Add Bopomofo if missing
      if (!row.bopomofo) {
        row.bopomofo = await this.generateBopomofo(row.traditional);
      }
      
      valid.push(row);
    }
    
    return { valid, errors, warnings };
  }
}
```

## 4. UI/UX Design

### 4.1 Screen Layout
```typescript
interface ContentInputScreen {
  header: {
    title: string;
    backButton: boolean;
    helpButton: boolean;
  };
  
  tabs: {
    journal: JournalTab;
    audio: AudioTab;
    camera: CameraTab;
    import: ImportTab;
  };
  
  commonElements: {
    progressIndicator: boolean;
    saveDraft: boolean;
    preview: boolean;
  };
}
```

### 4.2 ADHD-Friendly Features
```typescript
interface ADHDFeatures {
  // Visual feedback
  instantFeedback: {
    successAnimation: boolean;
    progressBar: boolean;
    colorCoding: boolean;
  };
  
  // Reduced cognitive load
  simplifiedUI: {
    minimalButtons: boolean;
    clearLabels: boolean;
    visualHints: boolean;
  };
  
  // Engagement
  gamification: {
    pointsForInput: number;
    streakTracking: boolean;
    achievements: Achievement[];
  };
}
```

## 5. Performance Requirements

### 5.1 Processing Speed
- Journal parsing: < 2 seconds for 500 words
- Audio transcription: Real-time + 5 seconds
- Image OCR: < 3 seconds per image
- Bulk import: 1000 items/minute

### 5.2 Accuracy Targets
- OCR accuracy: > 90% for clear images
- Transcription accuracy: > 85% for clear audio
- LLM parsing accuracy: > 95% for structured content

## 6. Testing Requirements

### 6.1 Content Processing Tests
- Various journal entry styles and languages
- Audio with different noise levels
- Images with various lighting conditions
- Large bulk imports (10,000+ items)

### 6.2 LLM Integration Tests
- API availability and fallbacks
- Response time under load
- Accuracy validation
- Cost monitoring

## 7. Success Metrics

- **Content Addition Rate**: > 50 items/week per active user
- **Processing Success Rate**: > 95%
- **User Satisfaction**: > 4.5/5 for ease of input
- **Variety of Sources**: Users use 3+ input methods

## 8. Risks & Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| LLM API costs | High | Implement caching, batch processing |
| Poor OCR quality | Medium | Multiple OCR engines, manual correction |
| Audio noise issues | Medium | Pre-processing, user guidance |
| Data loss during import | High | Validation, preview, rollback capability |

## 9. Future Enhancements

- Video subtitle extraction
- Handwriting recognition
- Social media content import
- Collaborative content sharing
- AI-suggested daily content
- Automatic content generation based on learning goals

## 11. AWS Device Farm Testing Strategy

### 11.1 Test Objectives
Validate multi-modal content input capabilities across iPad models, ensuring accurate OCR, transcription, and LLM processing for Taiwan Mandarin content extraction from journals, audio, and images.

### 11.2 Test Suites

#### 11.2.1 OCR Accuracy Tests
```yaml
OCR_Accuracy_Tests:
  - test_traditional_chinese_ocr:
      description: "Test OCR accuracy for traditional Chinese"
      test_cases:
        - handwritten_journal: "Personal diary entries"
        - printed_menu: "Restaurant menus with prices"
        - street_signs: "Taiwan street signage"
        - mixed_content: "Text with English and Chinese"
      fonts:
        - "標楷體 (Standard Kai)"
        - "黑體 (Heiti)"
        - "Handwritten styles"
      expected_accuracy: "> 90% for printed, > 85% for handwritten"
      
  - test_bopomofo_recognition:
      description: "Verify Bopomofo annotation detection"
      input_types:
        - Children's books with ruby text
        - Learning materials with phonetic guides
      expected: "Correctly associate Bopomofo with characters"
      
  - test_layout_analysis:
      description: "Test complex layout understanding"
      layouts:
        - Multi-column text
        - Text with images
        - Vertical Chinese text
        - Mixed horizontal/vertical
      metric: "Correct reading order in 95% cases"
```

#### 11.2.2 Audio Transcription Tests
```javascript
// transcription.test.js
describe('Audio Transcription Accuracy', () => {
  it('should transcribe street conversations', async () => {
    const audio = await loadTestAudio('taiwan_street_conversation.wav');
    const transcript = await transcriptionService.transcribe(audio);
    
    expect(transcript.accuracy).toBeGreaterThan(0.85);
    expect(transcript.language).toBe('zh-TW');
    expect(transcript.words).toContain('不錯');
  });
  
  it('should handle background noise', async () => {
    const noiseLevels = [30, 40, 50, 60]; // dB
    const results = [];
    
    for (const noise of noiseLevels) {
      const audio = addNoise(baseAudio, noise);
      const transcript = await transcriptionService.transcribe(audio);
      results.push(transcript.accuracy);
    }
    
    expect(results[0]).toBeGreaterThan(0.90); // 30dB
    expect(results[2]).toBeGreaterThan(0.75); // 50dB
  });
  
  it('should identify Taiwan-specific vocabulary', async () => {
    const audio = await loadTestAudio('taiwan_specific.wav');
    const transcript = await transcriptionService.transcribe(audio);
    
    // Taiwan-specific terms
    expect(transcript.words).toContain('計程車'); // taxi (TW)
    expect(transcript.words).not.toContain('出租車'); // taxi (CN)
  });
});
```

#### 11.2.3 LLM Processing Tests
```python
# llm_extraction_tests.py
class LLMExtractionTests(unittest.TestCase):
    def test_journal_entry_parsing(self):
        """Test vocabulary extraction from journal entries"""
        journal_text = "今天去了夜市，吃了珍珠奶茶和臭豆腐。"
        result = self.llm_service.extract_vocabulary(journal_text)
        
        self.assertIn('夜市', result['vocabulary'])
        self.assertIn('珍珠奶茶', result['vocabulary'])
        self.assertIn('臭豆腐', result['vocabulary'])
        self.assertEqual(result['difficulty'], 'HSK3')
    
    def test_context_generation(self):
        """Test context and example generation"""
        word = '便當'
        context = self.llm_service.generate_context(word)
        
        self.assertTrue(len(context['example_sentences']) >= 3)
        self.assertIn('7-11', context['cultural_notes'])
        self.assertEqual(context['taiwan_specific'], True)
    
    def test_image_caption_extraction(self):
        """Test learning content from image captions"""
        image_path = 'test_images/night_market.jpg'
        result = self.llm_service.analyze_image(image_path)
        
        self.assertTrue(len(result['identified_items']) > 5)
        self.assertIn('小吃', result['categories'])
```

### 11.3 Performance Tests

#### 11.3.1 Processing Speed Tests
```yaml
Processing_Speed_Tests:
  - test_ocr_speed:
      description: "OCR processing time for various inputs"
      test_cases:
        - single_page: "< 2 seconds"
        - menu_photo: "< 1 second"
        - handwritten_note: "< 3 seconds"
      batch_processing:
        - 10_images: "< 15 seconds total"
        
  - test_transcription_realtime:
      description: "Real-time transcription capability"
      audio_length: 60 # seconds
      max_delay: 2 # seconds behind real-time
      
  - test_llm_response_time:
      description: "LLM processing latency"
      operations:
        - vocabulary_extraction: "< 1 second"
        - context_generation: "< 2 seconds"
        - translation: "< 1 second"
```

### 11.4 Device-Specific Tests

#### 11.4.1 Camera Quality Tests
```javascript
// camera-tests.js
describe('iPad Camera OCR Performance', () => {
  const devices = [
    { model: 'iPad Pro 12.9 M2', camera: '12MP Wide' },
    { model: 'iPad Pro 11 M2', camera: '12MP Wide' },
    { model: 'iPad Air', camera: '12MP Wide' }
  ];
  
  devices.forEach(device => {
    it(`should achieve OCR accuracy on ${device.model}`, async () => {
      const image = await captureImage(device);
      const ocrResult = await processOCR(image);
      
      expect(ocrResult.accuracy).toBeGreaterThan(0.90);
      expect(ocrResult.processingTime).toBeLessThan(2000);
    });
  });
  
  it('should handle various lighting conditions', async () => {
    const conditions = ['bright', 'normal', 'dim', 'backlit'];
    
    for (const condition of conditions) {
      const image = await captureWithLighting(condition);
      const result = await processOCR(image);
      expect(result.accuracy).toBeGreaterThan(0.80);
    }
  });
});
```

#### 11.4.2 Storage Management Tests
```python
def test_content_storage_efficiency():
    """Test efficient storage of extracted content"""
    # Process 100 journal entries
    for i in range(100):
        journal = generate_test_journal(500)  # 500 words
        process_and_store(journal)
    
    storage_used = measure_storage_usage()
    assert storage_used < 50_000_000, "Storage < 50MB for 100 entries"
    
    # Test compression
    compression_ratio = calculate_compression_ratio()
    assert compression_ratio > 0.6, "60% compression achieved"
```

### 11.5 Test Data Sets

#### 11.5.1 Content Test Corpus
```typescript
// content-test-data.ts
export const ContentTestData = {
  journalEntries: [
    {
      text: "今天學了新的成語：一石二鳥",
      expectedWords: ['成語', '一石二鳥'],
      difficulty: 'HSK4'
    },
    {
      text: "去士林夜市吃了好多美食",
      expectedWords: ['士林夜市', '美食'],
      difficulty: 'HSK3'
    }
  ],
  
  menuImages: [
    'taiwanese_breakfast_menu.jpg',
    'bubble_tea_menu.jpg',
    'night_market_stall.jpg'
  ],
  
  audioSamples: [
    { file: 'mrt_announcement.wav', expectedPhrases: ['下一站', '請小心'] },
    { file: 'store_conversation.wav', expectedPhrases: ['多少錢', '謝謝'] }
  ]
};
```

### 11.6 Device Farm Configuration
```json
{
  "name": "Content_Input_Test_Pool",
  "description": "iPads for content input testing",
  "rules": [
    {
      "attribute": "MODEL",
      "operator": "IN",
      "value": [
        "iPad Pro 12.9 (6th generation)",
        "iPad Pro 11 (4th generation)",
        "iPad Air (5th generation)",
        "iPad mini (6th generation)"
      ]
    },
    {
      "attribute": "CAPABILITY",
      "operator": "CONTAINS",
      "value": "camera"
    }
  ]
}
```

### 11.7 Test Automation Script
```yaml
# devicefarm-content-tests.yml
version: 0.1
phases:
  install:
    commands:
      - pip install pytesseract pillow openai whisper
      - npm install @google-cloud/vision azure-cognitiveservices-vision
      
  pre_test:
    commands:
      - echo "Loading test images and audio"
      - aws s3 sync s3://test-content/images ./test_images
      - aws s3 sync s3://test-content/audio ./test_audio
      
  test:
    commands:
      - echo "Running OCR accuracy tests"
      - pytest tests/content/ocr_tests.py -v
      - echo "Running transcription tests"
      - npm test tests/content/transcription.test.js
      - echo "Running LLM extraction tests"
      - python tests/content/llm_extraction.py
      
  post_test:
    commands:
      - python scripts/generate_accuracy_report.py > $DEVICEFARM_LOG_DIR/accuracy.json
      - cp processed_content/*.json $DEVICEFARM_LOG_DIR/

artifacts:
  - $DEVICEFARM_LOG_DIR
```

### 11.8 Success Criteria
| Metric | Target | Critical |
|--------|--------|----------|
| OCR Accuracy (Printed) | > 95% | > 90% |
| OCR Accuracy (Handwritten) | > 85% | > 75% |
| Transcription Accuracy | > 85% | > 75% |
| OCR Processing Time | < 2s | < 5s |
| Transcription Real-time Factor | < 0.3 | < 0.5 |
| LLM Extraction Accuracy | > 90% | > 80% |
| Storage Efficiency | < 1KB/word | < 2KB/word |
| Battery Usage (30 min) | < 10% | < 15% |

### 11.9 Integration Tests
```javascript
// content-integration.test.js
describe('Content Processing Pipeline', () => {
  it('should process journal photo end-to-end', async () => {
    const photo = await captureJournalPhoto();
    const ocr = await extractText(photo);
    const vocabulary = await extractVocabulary(ocr.text);
    const cards = await generateFlashcards(vocabulary);
    
    expect(cards.length).toBeGreaterThan(5);
    expect(cards[0]).toHaveProperty('traditional');
    expect(cards[0]).toHaveProperty('bopomofo');
    expect(cards[0]).toHaveProperty('meaning');
  });
  
  it('should handle multi-modal input', async () => {
    const results = await Promise.all([
      processPhoto('menu.jpg'),
      processAudio('conversation.wav'),
      processText('今天的日記')
    ]);
    
    const combined = mergeVocabulary(results);
    expect(combined.uniqueWords).toBeGreaterThan(20);
  });
});
```

### 11.10 Continuous Integration
```yaml
name: Content Input Tests
on:
  push:
    paths:
      - 'src/services/content/**'
      - 'src/services/ocr/**'
      - 'src/services/transcription/**'

jobs:
  content-device-tests:
    runs-on: ubuntu-latest
    steps:
      - name: Schedule Content Test Suite
        run: |
          aws devicefarm schedule-run \
            --project-arn ${{ secrets.PROJECT_ARN }} \
            --device-pool-arn ${{ secrets.CONTENT_POOL_ARN }} \
            --test-package-arn ${{ secrets.CONTENT_TEST_ARN }} \
            --name "Content Input - ${{ github.sha }}"
```