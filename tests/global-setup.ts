import { FullConfig } from '@playwright/test';
import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Global Setup for Taiwan Garden E2E Tests
 * 
 * This setup runs once before all tests and prepares:
 * - Test databases and DynamoDB tables
 * - Mock services for LLM and audio processing
 * - Test user accounts and authentication tokens
 * - Audio files for pronunciation testing
 * - 3D visualization test assets
 */

async function globalSetup(config: FullConfig) {
  console.log('\n🌱 Setting up Taiwan Garden E2E Test Environment...\n');

  // Create test directories
  const testDirs = [
    'tests/storage-states',
    'tests/test-data/audio',
    'tests/test-data/images', 
    'tests/test-data/videos',
    'tests/screenshots',
    'test-results'
  ];

  testDirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`✅ Created directory: ${dir}`);
    }
  });

  // Setup environment variables
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgresql://test_user:test_pass@localhost:5432/taiwan_garden_test';
  process.env.REDIS_URL = process.env.TEST_REDIS_URL || 'redis://localhost:6379/1';
  process.env.AWS_ENDPOINT = process.env.TEST_AWS_ENDPOINT || 'http://localhost:4566'; // LocalStack
  process.env.LLM_API_BASE_URL = process.env.TEST_LLM_API_URL || 'http://localhost:8090/mock-llm';

  try {
    // Setup test database
    console.log('🗄️ Setting up test database...');
    execSync('npm run setup-test-database', { stdio: 'inherit' });

    // Setup DynamoDB tables (via LocalStack)
    console.log('🏗️ Setting up DynamoDB tables...');
    await setupDynamoDBTables();

    // Setup mock LLM service
    console.log('🤖 Starting mock LLM service...');
    await setupMockLLMService();

    // Generate test audio files
    console.log('🎵 Generating test audio files...');
    await generateTestAudioFiles();

    // Create test user accounts
    console.log('👤 Creating test user accounts...');
    await createTestUsers();

    // Setup device storage states
    console.log('📱 Setting up device storage states...');
    await setupDeviceStates();

    console.log('\n✅ Global setup completed successfully!\n');

  } catch (error) {
    console.error('\n❌ Global setup failed:', error);
    process.exit(1);
  }
}

async function setupDynamoDBTables() {
  const { DynamoDBClient, CreateTableCommand, ListTablesCommand } = require('@aws-sdk/client-dynamodb');
  
  const dynamodb = new DynamoDBClient({
    region: 'us-east-1',
    endpoint: process.env.AWS_ENDPOINT
  });

  const tables = [
    {
      TableName: 'taiwan-garden-users-test',
      KeySchema: [{ AttributeName: 'user_id', KeyType: 'HASH' }],
      AttributeDefinitions: [{ AttributeName: 'user_id', AttributeType: 'S' }],
      BillingMode: 'PAY_PER_REQUEST'
    },
    {
      TableName: 'taiwan-garden-sessions-test',
      KeySchema: [{ AttributeName: 'session_id', KeyType: 'HASH' }],
      AttributeDefinitions: [{ AttributeName: 'session_id', AttributeType: 'S' }],
      BillingMode: 'PAY_PER_REQUEST'
    },
    {
      TableName: 'taiwan-garden-words-test',
      KeySchema: [{ AttributeName: 'word_id', KeyType: 'HASH' }],
      AttributeDefinitions: [{ AttributeName: 'word_id', AttributeType: 'S' }],
      BillingMode: 'PAY_PER_REQUEST'
    }
  ];

  for (const table of tables) {
    try {
      await dynamodb.send(new CreateTableCommand(table));
      console.log(`✅ Created DynamoDB table: ${table.TableName}`);
    } catch (error: any) {
      if (error.name === 'ResourceInUseException') {
        console.log(`✅ DynamoDB table already exists: ${table.TableName}`);
      } else {
        throw error;
      }
    }
  }
}

async function setupMockLLMService() {
  // Create mock LLM service for TTS and content generation
  const mockResponses = {
    '/tts/generate': {
      audio_url: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=',
      phonetic: 'ní hǎo',
      duration_ms: 1500
    },
    '/content/analyze': {
      words: [
        { traditional: '你好', simplified: '你好', pinyin: 'nǐ hǎo', english: 'hello' },
        { traditional: '謝謝', simplified: '谢谢', pinyin: 'xiè xiè', english: 'thank you' }
      ],
      confidence: 0.95
    },
    '/pronunciation/score': {
      accuracy: 0.87,
      tone_accuracy: 0.92,
      phoneme_scores: [0.9, 0.85, 0.88],
      feedback: 'Good pronunciation! Try to emphasize the third tone more.'
    }
  };

  // Write mock service configuration
  fs.writeFileSync(
    'tests/mocks/llm-responses.json',
    JSON.stringify(mockResponses, null, 2)
  );
}

async function generateTestAudioFiles() {
  // Generate test audio files for pronunciation testing
  const testWords = [
    { word: '你好', pinyin: 'nǐ hǎo' },
    { word: '謝謝', pinyin: 'xiè xiè' },
    { word: '早安', pinyin: 'zǎo ān' },
    { word: '再見', pinyin: 'zài jiàn' },
    { word: '是', pinyin: 'shì' }, // Taiwan: 'sì'
    { word: '知道', pinyin: 'zhī dào' }, // Taiwan: 'zī dào'
    { word: '吃飯', pinyin: 'chī fàn' } // Taiwan: 'cī fàn'
  ];

  for (const { word, pinyin } of testWords) {
    // Create silent WAV file as placeholder
    const wavHeader = Buffer.from([
      0x52, 0x49, 0x46, 0x46, // "RIFF"
      0x24, 0x00, 0x00, 0x00, // File size
      0x57, 0x41, 0x56, 0x45, // "WAVE"
      0x66, 0x6D, 0x74, 0x20, // "fmt "
      0x10, 0x00, 0x00, 0x00, // Chunk size
      0x01, 0x00, 0x01, 0x00, // Audio format, channels
      0x44, 0xAC, 0x00, 0x00, // Sample rate (44100)
      0x88, 0x58, 0x01, 0x00, // Byte rate
      0x02, 0x00, 0x10, 0x00, // Block align, bits per sample
      0x64, 0x61, 0x74, 0x61, // "data"
      0x00, 0x00, 0x00, 0x00  // Data size
    ]);

    const audioPath = path.join('tests/test-data/audio', `${word}-${pinyin.replace(/\s/g, '_')}.wav`);
    fs.writeFileSync(audioPath, wavHeader);
  }

  console.log('✅ Generated test audio files');
}

async function createTestUsers() {
  const testUsers = [
    {
      id: 'test-student-001',
      email: 'student1@taiwangarden.test',
      role: 'student',
      subscription_tier: 'premium',
      source_languages: ['en', 'fr'],
      storage_state: 'tests/storage-states/student-premium.json'
    },
    {
      id: 'test-student-002', 
      email: 'student2@taiwangarden.test',
      role: 'student',
      subscription_tier: 'starter',
      source_languages: ['en'],
      storage_state: 'tests/storage-states/student-starter.json'
    },
    {
      id: 'test-teacher-001',
      email: 'teacher1@taiwangarden.test',
      role: 'teacher',
      subscription_tier: 'premium',
      source_languages: ['zh-TW'],
      storage_state: 'tests/storage-states/teacher.json'
    },
    {
      id: 'test-observer-001',
      email: 'observer1@taiwangarden.test', 
      role: 'observer',
      subscription_tier: 'basic',
      source_languages: ['zh-TW', 'en'],
      storage_state: 'tests/storage-states/observer.json'
    }
  ];

  // Write test user data
  fs.writeFileSync(
    'tests/test-data/users.json',
    JSON.stringify(testUsers, null, 2)
  );

  console.log('✅ Created test user accounts');
}

async function setupDeviceStates() {
  // Create storage states for different devices/users
  const storageStates = {
    'device-1.json': {
      cookies: [],
      origins: [{
        origin: 'http://localhost:3000',
        localStorage: [{
          name: 'device_id',
          value: 'test-device-001'
        }]
      }]
    },
    'device-2.json': {
      cookies: [],
      origins: [{
        origin: 'http://localhost:3000', 
        localStorage: [{
          name: 'device_id',
          value: 'test-device-002'
        }]
      }]
    }
  };

  Object.entries(storageStates).forEach(([filename, state]) => {
    fs.writeFileSync(
      path.join('tests/storage-states', filename),
      JSON.stringify(state, null, 2)
    );
  });

  console.log('✅ Setup device storage states');
}

export default globalSetup;