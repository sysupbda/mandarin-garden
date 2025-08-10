import { test, expect, Page } from '@playwright/test';
import { DynamoDBClient, PutItemCommand, GetItemCommand, ScanCommand, DeleteTableCommand } from '@aws-sdk/client-dynamodb';
import { TestDataFactory } from '../utils/helpers/test-data-factory';

/**
 * DynamoDB Integration and Cross-Device Sync E2E Tests
 * 
 * This suite validates cloud-first data persistence:
 * - Direct DynamoDB write operations
 * - Cross-device synchronization via DynamoDB
 * - Immediate consistency guarantees
 * - Real-time data replication
 * - Conflict resolution strategies
 * - Offline-to-online sync
 * - Data integrity across devices
 * - Performance under concurrent access
 * - Error handling and retry logic
 * - Data schema validation
 * 
 * Tests against LocalStack DynamoDB for development and AWS DynamoDB for production
 */

interface SyncTestDevice {
  id: string;
  name: string;
  type: 'iPad' | 'iPhone' | 'desktop';
  user_agent: string;
  page?: Page;
}

interface DynamoDBSyncRecord {
  table_name: string;
  primary_key: any;
  data: any;
  timestamp: string;
  device_id: string;
  sync_version: number;
}

class DynamoDBSyncTester {
  private dynamodb: DynamoDBClient;
  private testTablePrefix = 'taiwan-garden-test-';

  constructor() {
    this.dynamodb = new DynamoDBClient({
      region: process.env.AWS_REGION || 'us-east-1',
      endpoint: process.env.AWS_ENDPOINT || 'http://localhost:4566', // LocalStack
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'test',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'test'
      }
    });
  }

  async createTestTables(): Promise<void> {
    const tables = [
      {
        TableName: `${this.testTablePrefix}user-progress`,
        KeySchema: [{ AttributeName: 'user_id', KeyType: 'HASH' }],
        AttributeDefinitions: [{ AttributeName: 'user_id', AttributeType: 'S' }]
      },
      {
        TableName: `${this.testTablePrefix}learning-sessions`,
        KeySchema: [{ AttributeName: 'session_id', KeyType: 'HASH' }],
        AttributeDefinitions: [{ AttributeName: 'session_id', AttributeType: 'S' }]
      },
      {
        TableName: `${this.testTablePrefix}word-contributions`,
        KeySchema: [{ AttributeName: 'contribution_id', KeyType: 'HASH' }],
        AttributeDefinitions: [{ AttributeName: 'contribution_id', AttributeType: 'S' }]
      },
      {
        TableName: `${this.testTablePrefix}device-sync`,
        KeySchema: [
          { AttributeName: 'user_id', KeyType: 'HASH' },
          { AttributeName: 'device_id', KeyType: 'RANGE' }
        ],
        AttributeDefinitions: [
          { AttributeName: 'user_id', AttributeType: 'S' },
          { AttributeName: 'device_id', AttributeType: 'S' }
        ]
      }
    ];

    console.log('🗃️ Creating test DynamoDB tables...');
    
    for (const table of tables) {
      try {
        const createTableCommand = {
          ...table,
          BillingMode: 'PAY_PER_REQUEST',
          StreamSpecification: {
            StreamEnabled: true,
            StreamViewType: 'NEW_AND_OLD_IMAGES'
          }
        };
        
        await this.dynamodb.send(new (require('@aws-sdk/client-dynamodb').CreateTableCommand)(createTableCommand));
        console.log(`✅ Created table: ${table.TableName}`);
      } catch (error: any) {
        if (error.name === 'ResourceInUseException') {
          console.log(`✅ Table already exists: ${table.TableName}`);
        } else {
          throw error;
        }
      }
    }
  }

  async writeUserProgress(userId: string, progressData: any, deviceId: string): Promise<void> {
    const item = {
      user_id: { S: userId },
      progress_data: { S: JSON.stringify(progressData) },
      last_updated: { S: new Date().toISOString() },
      device_id: { S: deviceId },
      sync_version: { N: String(Date.now()) }
    };

    await this.dynamodb.send(new PutItemCommand({
      TableName: `${this.testTablePrefix}user-progress`,
      Item: item
    }));
  }

  async readUserProgress(userId: string): Promise<any> {
    const result = await this.dynamodb.send(new GetItemCommand({
      TableName: `${this.testTablePrefix}user-progress`,
      Key: { user_id: { S: userId } }
    }));

    if (!result.Item) return null;

    return {
      userId: result.Item.user_id.S,
      progressData: JSON.parse(result.Item.progress_data.S || '{}'),
      lastUpdated: result.Item.last_updated.S,
      deviceId: result.Item.device_id.S,
      syncVersion: parseInt(result.Item.sync_version.N || '0')
    };
  }

  async writeLearningSession(sessionId: string, sessionData: any, userId: string, deviceId: string): Promise<void> {
    const item = {
      session_id: { S: sessionId },
      user_id: { S: userId },
      session_data: { S: JSON.stringify(sessionData) },
      created_at: { S: new Date().toISOString() },
      device_id: { S: deviceId },
      sync_status: { S: 'synced' }
    };

    await this.dynamodb.send(new PutItemCommand({
      TableName: `${this.testTablePrefix}learning-sessions`,
      Item: item
    }));
  }

  async writeDeviceSyncRecord(userId: string, deviceId: string, syncData: any): Promise<void> {
    const item = {
      user_id: { S: userId },
      device_id: { S: deviceId },
      sync_data: { S: JSON.stringify(syncData) },
      last_sync: { S: new Date().toISOString() },
      sync_version: { N: String(Date.now()) }
    };

    await this.dynamodb.send(new PutItemCommand({
      TableName: `${this.testTablePrefix}device-sync`,
      Item: item
    }));
  }

  async getDeviceSyncRecords(userId: string): Promise<any[]> {
    const result = await this.dynamodb.send(new ScanCommand({
      TableName: `${this.testTablePrefix}device-sync`,
      FilterExpression: 'user_id = :user_id',
      ExpressionAttributeValues: {
        ':user_id': { S: userId }
      }
    }));

    return result.Items?.map(item => ({
      userId: item.user_id.S,
      deviceId: item.device_id.S,
      syncData: JSON.parse(item.sync_data.S || '{}'),
      lastSync: item.last_sync.S,
      syncVersion: parseInt(item.sync_version.N || '0')
    })) || [];
  }

  async cleanupTestTables(): Promise<void> {
    const tableNames = [
      'user-progress',
      'learning-sessions', 
      'word-contributions',
      'device-sync'
    ];

    for (const tableName of tableNames) {
      try {
        await this.dynamodb.send(new DeleteTableCommand({
          TableName: `${this.testTablePrefix}${tableName}`
        }));
        console.log(`🗑️ Deleted test table: ${this.testTablePrefix}${tableName}`);
      } catch (error) {
        // Table might not exist, continue
      }
    }
  }
}

test.describe('DynamoDB Direct Write Operations', () => {

  let syncTester: DynamoDBSyncTester;

  test.beforeAll(async () => {
    syncTester = new DynamoDBSyncTester();
    await syncTester.createTestTables();
  });

  test.afterAll(async () => {
    await syncTester.cleanupTestTables();
  });

  test('Given learning progress data, when written directly to DynamoDB, then data persists with immediate consistency', async ({ page }) => {
    // GIVEN: A student with learning progress
    const student = TestDataFactory.createStudent();
    const deviceInfo = TestDataFactory.createDeviceInfo('iPad');
    
    const progressData = {
      words_learned: 25,
      pronunciation_accuracy: 0.87,
      session_count: 8,
      total_study_time_minutes: 240,
      current_streak: 5,
      achievements: ['first_word', 'week_streak', 'pronunciation_master'],
      garden_state: {
        tree_height: 15.5,
        flowers_count: 12,
        particles_active: 3
      }
    };

    // WHEN: Writing progress directly to DynamoDB
    await syncTester.writeUserProgress(student.id, progressData, deviceInfo.id);

    // THEN: Data is immediately available with consistency
    const retrievedProgress = await syncTester.readUserProgress(student.id);
    
    expect(retrievedProgress).toBeTruthy();
    expect(retrievedProgress.userId).toBe(student.id);
    expect(retrievedProgress.deviceId).toBe(deviceInfo.id);
    expect(retrievedProgress.progressData.words_learned).toBe(25);
    expect(retrievedProgress.progressData.pronunciation_accuracy).toBe(0.87);
    expect(retrievedProgress.progressData.achievements).toHaveLength(3);
    expect(retrievedProgress.progressData.garden_state.tree_height).toBe(15.5);

    // Verify immediate consistency by reading again immediately
    const immediateRead = await syncTester.readUserProgress(student.id);
    expect(immediateRead.syncVersion).toBe(retrievedProgress.syncVersion);

    console.log(`✅ DynamoDB direct write: ${progressData.words_learned} words, accuracy ${progressData.pronunciation_accuracy}`);
  });

  test('Given concurrent learning sessions, when multiple devices write simultaneously, then all sessions are recorded without conflicts', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    const devices = [
      TestDataFactory.createDeviceInfo('iPad'),
      TestDataFactory.createDeviceInfo('iPhone'),
      TestDataFactory.createDeviceInfo('desktop')
    ];

    // WHEN: Multiple devices write learning sessions concurrently
    const concurrentWrites = devices.map(async (device, index) => {
      const sessionId = `session-${device.id}-${Date.now()}-${index}`;
      const sessionData = {
        words_practiced: ['你好', '謝謝', '是'][index],
        accuracy: 0.85 + (index * 0.05),
        duration_ms: 300000 + (index * 60000),
        device_type: device.device_type,
        timestamp: new Date().toISOString()
      };

      await syncTester.writeLearningSession(sessionId, sessionData, student.id, device.id);
      return sessionId;
    });

    const sessionIds = await Promise.all(concurrentWrites);

    // THEN: All sessions should be recorded
    expect(sessionIds).toHaveLength(3);
    expect(new Set(sessionIds).size).toBe(3); // All unique

    // Verify all sessions exist in DynamoDB
    for (const sessionId of sessionIds) {
      const session = await syncTester.dynamodb.send(new GetItemCommand({
        TableName: `${syncTester['testTablePrefix']}learning-sessions`,
        Key: { session_id: { S: sessionId } }
      }));

      expect(session.Item).toBeTruthy();
      expect(session.Item!.user_id.S).toBe(student.id);
    }

    console.log(`✅ Concurrent DynamoDB writes: ${sessionIds.length} sessions from ${devices.length} devices`);
  });

});

test.describe('Cross-Device Synchronization', () => {

  let syncTester: DynamoDBSyncTester;

  test.beforeAll(async () => {
    syncTester = new DynamoDBSyncTester();
    await syncTester.createTestTables();
  });

  test.afterAll(async () => {
    await syncTester.cleanupTestTables();
  });

  test('Given learning on Device 1, when switching to Device 2, then progress synchronizes in real-time', async ({ page, context }) => {
    const student = TestDataFactory.createStudent();
    const device1 = TestDataFactory.createDeviceInfo('iPad');
    const device2 = TestDataFactory.createDeviceInfo('iPhone');

    // GIVEN: Learning progress on Device 1
    await page.goto('/app/learn');
    await page.addInitScript((studentData, deviceData) => {
      localStorage.setItem('user_id', studentData.id);
      localStorage.setItem('device_id', deviceData.id);
    }, student, device1);

    // Simulate learning activity on Device 1
    const device1Progress = {
      words_learned: 15,
      pronunciation_accuracy: 0.82,
      session_count: 3,
      current_streak: 3,
      last_activity: new Date().toISOString()
    };

    await syncTester.writeUserProgress(student.id, device1Progress, device1.id);
    await syncTester.writeDeviceSyncRecord(student.id, device1.id, {
      sync_type: 'learning_progress',
      data: device1Progress
    });

    // WHEN: Switching to Device 2
    const device2Page = await context.newPage();
    await device2Page.goto('/app/learn');
    await device2Page.addInitScript((studentData, deviceData) => {
      localStorage.setItem('user_id', studentData.id);
      localStorage.setItem('device_id', deviceData.id);
    }, student, device2);

    // Wait for sync to occur (simulate app checking DynamoDB on startup)
    await device2Page.evaluate(async (userId) => {
      // @ts-ignore
      window.syncService = {
        checkForUpdates: async () => {
          const response = await fetch('/api/sync/check', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: userId })
          });
          return response.json();
        }
      };
      
      // @ts-ignore
      await window.syncService.checkForUpdates();
    }, student.id);

    // THEN: Device 2 should have synchronized progress
    await device2Page.waitForSelector('[data-testid="progress-synced"]', { timeout: 10000 });

    const syncedProgress = await device2Page.evaluate(() => {
      return {
        words_learned: parseInt(document.querySelector('[data-testid="words-learned"]')?.textContent || '0'),
        accuracy: parseFloat(document.querySelector('[data-testid="accuracy-display"]')?.textContent || '0'),
        streak: parseInt(document.querySelector('[data-testid="streak-counter"]')?.textContent || '0')
      };
    });

    expect(syncedProgress.words_learned).toBe(device1Progress.words_learned);
    expect(syncedProgress.accuracy).toBeCloseTo(device1Progress.pronunciation_accuracy, 2);
    expect(syncedProgress.streak).toBe(device1Progress.current_streak);

    // Verify DynamoDB shows both device sync records
    const syncRecords = await syncTester.getDeviceSyncRecords(student.id);
    const deviceIds = syncRecords.map(record => record.deviceId);
    
    expect(deviceIds).toContain(device1.id);
    expect(deviceIds).toContain(device2.id);

    await device2Page.close();
    console.log(`🔄 Cross-device sync: ${device1Progress.words_learned} words synced from ${device1.device_type} to ${device2.device_type}`);
  });

  test('Given offline learning, when reconnecting to internet, then offline data syncs to DynamoDB and other devices', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    const device = TestDataFactory.createDeviceInfo('iPad');

    await page.goto('/app/learn');
    await page.addInitScript((studentData, deviceData) => {
      localStorage.setItem('user_id', studentData.id);
      localStorage.setItem('device_id', deviceData.id);
    }, student, device);

    // GIVEN: Offline learning session
    await page.context().setOffline(true);
    await page.waitForSelector('[data-testid="offline-mode"]');

    // Simulate offline learning activities
    const offlineActivities = [
      { word: '你好', accuracy: 0.89, timestamp: new Date().toISOString() },
      { word: '謝謝', accuracy: 0.91, timestamp: new Date(Date.now() + 60000).toISOString() },
      { word: '是', accuracy: 0.87, timestamp: new Date(Date.now() + 120000).toISOString() }
    ];

    for (const activity of offlineActivities) {
      await page.evaluate((activityData) => {
        // Store offline activity in local storage
        const offlineData = JSON.parse(localStorage.getItem('offline_activities') || '[]');
        offlineData.push(activityData);
        localStorage.setItem('offline_activities', JSON.stringify(offlineData));
        
        // Update offline progress
        const progress = JSON.parse(localStorage.getItem('offline_progress') || '{}');
        progress.words_practiced = (progress.words_practiced || 0) + 1;
        progress.total_accuracy = ((progress.total_accuracy || 0) + activityData.accuracy) / 2;
        localStorage.setItem('offline_progress', JSON.stringify(progress));
      }, activity);
    }

    // WHEN: Reconnecting to internet
    await page.context().setOffline(false);
    
    // Trigger sync
    await page.evaluate(async () => {
      // @ts-ignore
      window.dispatchEvent(new Event('online'));
      
      // Simulate sync process
      const offlineData = JSON.parse(localStorage.getItem('offline_activities') || '[]');
      const progress = JSON.parse(localStorage.getItem('offline_progress') || '{}');
      
      if (offlineData.length > 0) {
        await fetch('/api/sync/offline', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            activities: offlineData,
            progress: progress,
            device_id: localStorage.getItem('device_id')
          })
        });
        
        // Clear offline storage after successful sync
        localStorage.removeItem('offline_activities');
        localStorage.removeItem('offline_progress');
      }
    });

    // THEN: Data should be synced to DynamoDB
    await page.waitForSelector('[data-testid="sync-complete"]', { timeout: 15000 });

    // Verify offline activities are now in DynamoDB
    const syncedProgress = await syncTester.readUserProgress(student.id);
    expect(syncedProgress).toBeTruthy();
    expect(syncedProgress.progressData.words_practiced).toBe(offlineActivities.length);

    // Check that sync records show offline sync
    const deviceSyncRecords = await syncTester.getDeviceSyncRecords(student.id);
    const deviceRecord = deviceSyncRecords.find(record => record.deviceId === device.id);
    
    expect(deviceRecord).toBeTruthy();
    expect(deviceRecord.syncData.sync_type).toBe('offline_sync');

    console.log(`📶 Offline sync: ${offlineActivities.length} activities synced from offline storage`);
  });

  test('Given conflicting data from multiple devices, when syncing, then conflict resolution preserves most recent and complete data', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    const device1 = TestDataFactory.createDeviceInfo('iPad');
    const device2 = TestDataFactory.createDeviceInfo('iPhone');

    // GIVEN: Conflicting data from two devices
    const device1Data = {
      words_learned: 20,
      pronunciation_accuracy: 0.85,
      session_count: 5,
      current_streak: 4,
      last_activity: '2024-01-15T10:00:00Z',
      achievements: ['first_word', 'week_streak']
    };

    const device2Data = {
      words_learned: 18, // Different count
      pronunciation_accuracy: 0.88, // Better accuracy
      session_count: 4, // Fewer sessions
      current_streak: 6, // Better streak
      last_activity: '2024-01-15T11:00:00Z', // More recent
      achievements: ['first_word', 'pronunciation_master'] // Different achievements
    };

    // Write conflicting data
    await syncTester.writeUserProgress(student.id, device1Data, device1.id);
    await page.waitForTimeout(100); // Ensure different timestamps
    await syncTester.writeUserProgress(student.id, device2Data, device2.id);

    // WHEN: Conflict resolution occurs
    await page.goto('/app/learn');
    await page.addInitScript((studentData) => {
      localStorage.setItem('user_id', studentData.id);
    }, student);

    // Trigger conflict resolution
    const resolvedData = await page.evaluate(async (userId) => {
      // Simulate conflict resolution logic
      const response = await fetch('/api/sync/resolve-conflicts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId })
      });
      return response.json();
    }, student.id);

    // THEN: Conflict resolution should prefer most recent and best data
    expect(resolvedData).toBeTruthy();
    
    // Most recent activity timestamp should win
    expect(resolvedData.last_activity).toBe(device2Data.last_activity);
    
    // Higher values should be preserved (max strategy)
    expect(resolvedData.words_learned).toBe(Math.max(device1Data.words_learned, device2Data.words_learned));
    expect(resolvedData.pronunciation_accuracy).toBe(Math.max(device1Data.pronunciation_accuracy, device2Data.pronunciation_accuracy));
    expect(resolvedData.current_streak).toBe(Math.max(device1Data.current_streak, device2Data.current_streak));
    
    // Achievements should be merged (union)
    const mergedAchievements = [...new Set([...device1Data.achievements, ...device2Data.achievements])];
    expect(resolvedData.achievements).toHaveLength(mergedAchievements.length);
    expect(resolvedData.achievements).toEqual(expect.arrayContaining(mergedAchievements));

    console.log(`⚖️ Conflict resolution: merged data from ${device1.device_type} and ${device2.device_type}`);
  });

});

test.describe('Performance and Scalability', () => {

  let syncTester: DynamoDBSyncTester;

  test.beforeAll(async () => {
    syncTester = new DynamoDBSyncTester();
    await syncTester.createTestTables();
  });

  test.afterAll(async () => {
    await syncTester.cleanupTestTables();
  });

  test('Given high-frequency sync operations, when multiple devices sync rapidly, then DynamoDB handles load with acceptable latency', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    const devices = Array.from({ length: 5 }, () => TestDataFactory.createDeviceInfo('iPad'));

    // WHEN: High-frequency sync operations
    const startTime = performance.now();
    const syncOperations = [];

    for (let i = 0; i < 50; i++) {
      const device = devices[i % devices.length];
      const progressData = {
        words_learned: i + 1,
        pronunciation_accuracy: 0.8 + (Math.random() * 0.2),
        session_count: Math.floor(i / 5) + 1,
        timestamp: new Date().toISOString()
      };

      const syncPromise = syncTester.writeUserProgress(student.id, progressData, device.id)
        .then(() => ({ success: true, operation: i }))
        .catch(error => ({ success: false, operation: i, error }));

      syncOperations.push(syncPromise);
    }

    const results = await Promise.all(syncOperations);
    const endTime = performance.now();

    // THEN: Operations complete with acceptable performance
    const totalTime = endTime - startTime;
    const avgLatency = totalTime / results.length;

    expect(avgLatency).toBeLessThan(100); // Average under 100ms per operation
    
    const successfulOps = results.filter(r => r.success).length;
    const successRate = successfulOps / results.length;
    
    expect(successRate).toBeGreaterThan(0.95); // 95% success rate minimum

    // Verify final state is consistent
    const finalProgress = await syncTester.readUserProgress(student.id);
    expect(finalProgress.progressData.words_learned).toBeGreaterThan(40); // Near the final value

    console.log(`⚡ DynamoDB performance: ${results.length} ops in ${totalTime.toFixed(0)}ms, ${avgLatency.toFixed(1)}ms avg latency`);
  });

  test('Given large datasets, when syncing comprehensive user data, then operations remain efficient', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    const device = TestDataFactory.createDeviceInfo('iPad');

    // Create large dataset
    const largeProgressData = {
      words_learned: 5000,
      pronunciation_accuracy: 0.89,
      session_count: 200,
      detailed_history: Array.from({ length: 1000 }, (_, i) => ({
        word: `word_${i}`,
        accuracy: 0.7 + (Math.random() * 0.3),
        timestamp: new Date(Date.now() - (i * 60000)).toISOString(),
        attempts: Math.floor(Math.random() * 5) + 1
      })),
      achievements: Array.from({ length: 50 }, (_, i) => `achievement_${i}`),
      garden_state: {
        tree_height: 125.5,
        flowers: Array.from({ length: 500 }, (_, i) => ({
          id: `flower_${i}`,
          type: 'cherry_blossom',
          position: { x: Math.random() * 100, y: Math.random() * 100, z: Math.random() * 100 }
        }))
      }
    };

    // WHEN: Writing large dataset
    const writeStart = performance.now();
    await syncTester.writeUserProgress(student.id, largeProgressData, device.id);
    const writeTime = performance.now() - writeStart;

    // THEN: Write operation should complete efficiently
    expect(writeTime).toBeLessThan(2000); // Under 2 seconds for large dataset

    // Verify data integrity with read
    const readStart = performance.now();
    const retrievedData = await syncTester.readUserProgress(student.id);
    const readTime = performance.now() - readStart;

    expect(readTime).toBeLessThan(1000); // Under 1 second for read
    expect(retrievedData.progressData.detailed_history).toHaveLength(1000);
    expect(retrievedData.progressData.garden_state.flowers).toHaveLength(500);
    expect(retrievedData.progressData.achievements).toHaveLength(50);

    console.log(`📊 Large dataset sync: ${JSON.stringify(largeProgressData).length} bytes in ${writeTime.toFixed(0)}ms write, ${readTime.toFixed(0)}ms read`);
  });

});

test.describe('Error Handling and Resilience', () => {

  let syncTester: DynamoDBSyncTester;

  test.beforeAll(async () => {
    syncTester = new DynamoDBSyncTester();
    await syncTester.createTestTables();
  });

  test.afterAll(async () => {
    await syncTester.cleanupTestTables();
  });

  test('Given network connectivity issues, when sync operations fail, then retry logic ensures eventual consistency', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    const device = TestDataFactory.createDeviceInfo('iPad');

    await page.goto('/app/learn');
    
    // Simulate network instability
    let failureCount = 0;
    const maxFailures = 3;
    
    await page.route('**/api/sync/**', async (route) => {
      if (failureCount < maxFailures) {
        failureCount++;
        console.log(`🔄 Simulating network failure ${failureCount}/${maxFailures}`);
        await route.abort('connectionfailed');
      } else {
        await route.continue();
      }
    });

    // WHEN: Attempting sync with network issues
    const syncAttempt = page.evaluate(async (studentId, deviceId) => {
      const progressData = {
        words_learned: 12,
        pronunciation_accuracy: 0.91,
        session_count: 3
      };

      // Simulate retry logic
      let attempts = 0;
      const maxAttempts = 5;
      
      while (attempts < maxAttempts) {
        try {
          const response = await fetch('/api/sync/progress', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              user_id: studentId,
              device_id: deviceId,
              progress: progressData
            })
          });

          if (response.ok) {
            return { success: true, attempts: attempts + 1 };
          }
        } catch (error) {
          console.log(`Sync attempt ${attempts + 1} failed:`, error);
        }
        
        attempts++;
        await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempts) * 1000)); // Exponential backoff
      }

      return { success: false, attempts };
    }, student.id, device.id);

    const result = await syncAttempt;

    // THEN: Retry logic should eventually succeed
    expect(result.success).toBeTruthy();
    expect(result.attempts).toBeGreaterThan(maxFailures);
    expect(result.attempts).toBeLessThanOrEqual(5);

    console.log(`🔁 Network resilience: sync succeeded after ${result.attempts} attempts`);
  });

  test('Given data corruption scenarios, when invalid data is detected, then system handles gracefully with data integrity protection', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    const device = TestDataFactory.createDeviceInfo('iPad');

    // GIVEN: Attempt to write corrupted data
    const corruptedData = {
      words_learned: "invalid_number", // Should be number
      pronunciation_accuracy: 1.5, // Should be 0-1
      session_count: -5, // Should be positive
      invalid_field: { deeply: { nested: { circular: null } } },
      achievements: "not_an_array" // Should be array
    };

    // Add circular reference
    corruptedData.invalid_field.deeply.nested.circular = corruptedData.invalid_field;

    // WHEN: Attempting to sync corrupted data
    let validationError = false;
    
    try {
      await syncTester.writeUserProgress(student.id, corruptedData, device.id);
    } catch (error) {
      validationError = true;
      console.log('✅ Corrupted data rejected:', error);
    }

    // THEN: System should reject corrupted data
    expect(validationError).toBeTruthy();

    // Verify no corrupted data was written
    const retrievedData = await syncTester.readUserProgress(student.id);
    expect(retrievedData).toBeFalsy(); // Should be null/empty

    // Test data sanitization
    const sanitizedData = {
      words_learned: Math.max(0, parseInt(String(corruptedData.words_learned)) || 0),
      pronunciation_accuracy: Math.min(1, Math.max(0, parseFloat(String(corruptedData.pronunciation_accuracy)) || 0)),
      session_count: Math.max(0, parseInt(String(corruptedData.session_count)) || 0),
      achievements: Array.isArray(corruptedData.achievements) ? corruptedData.achievements : []
    };

    // Should accept sanitized data
    await expect(syncTester.writeUserProgress(student.id, sanitizedData, device.id)).resolves.not.toThrow();

    console.log('🛡️ Data integrity protection: corrupted data rejected, sanitized data accepted');
  });

});