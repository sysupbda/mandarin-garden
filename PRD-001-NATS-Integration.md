# PRD-001: NATS Leaf Server Container Integration

## Executive Summary
This PRD defines the architecture and implementation requirements for embedding a NATS leaf node within the Taiwan Mandarin Learning iPad application to provide offline-first data persistence with seamless cloud synchronization.

## 1. Overview

### 1.1 Purpose
Implement a containerized NATS leaf node that runs locally on the iPad, providing event-driven data persistence for learning progress, pronunciation metrics, and user-generated content while maintaining synchronization with a cloud NATS cluster when connectivity is available.

### 1.2 Scope
- Local NATS leaf node deployment within iOS app container
- Message persistence using JetStream
- Automatic reconnection and data synchronization
- Event-driven architecture for real-time updates

## 2. User Stories

### 2.1 Core User Stories
- **US-001**: As a learner, I want my progress saved locally so I can continue learning offline
- **US-002**: As a learner, I want my data synchronized across devices when I reconnect to the internet
- **US-003**: As a learner, I want instant feedback without network latency affecting my learning experience
- **US-004**: As a power user, I want to export/import my learning data for backup purposes

### 2.2 Acceptance Criteria
- Data persists locally during airplane mode
- Synchronization completes within 5 seconds of reconnection
- No data loss during network transitions
- Message delivery guarantees maintained

## 3. Functional Requirements

### 3.1 NATS Leaf Node Configuration
```yaml
leaf_node_config:
  port: 7422
  remotes:
    - url: "nats://cloud-cluster.example.com:7422"
      credentials: "path/to/creds.json"
  jetstream:
    enabled: true
    store_dir: "/app/data/nats/jetstream"
    max_memory_store: 256MB
    max_file_store: 2GB
```

### 3.2 Data Streams

#### 3.2.1 Learning Progress Stream
```json
{
  "name": "LEARNING_PROGRESS",
  "subjects": [
    "learning.word.*",
    "learning.sentence.*",
    "learning.session.*"
  ],
  "retention": {
    "max_age": "365d",
    "max_msgs": 1000000
  },
  "storage": "file",
  "replicas": 1
}
```

#### 3.2.2 Pronunciation Metrics Stream
```json
{
  "name": "PRONUNCIATION_METRICS",
  "subjects": [
    "metrics.pronunciation.*",
    "metrics.accuracy.*",
    "metrics.fluency.*"
  ],
  "retention": {
    "max_age": "90d",
    "max_bytes": 500MB
  }
}
```

#### 3.2.3 User Content Stream
```json
{
  "name": "USER_CONTENT",
  "subjects": [
    "content.journal.*",
    "content.audio.*",
    "content.images.*"
  ],
  "retention": {
    "max_age": "30d",
    "max_msgs_per_subject": 1000
  }
}
```

### 3.3 Message Schemas

#### 3.3.1 Word Learning Event
```typescript
interface WordLearningEvent {
  event_id: string;
  timestamp: number;
  user_id: string;
  word: {
    traditional: string;
    bopomofo: string;
    pinyin: string;
    meaning: string[];
    hsk_level?: number;
  };
  metrics: {
    pronunciation_score: number;
    attempts: number;
    time_spent_ms: number;
    remembered: boolean;
  };
  device_info: {
    device_id: string;
    app_version: string;
    offline: boolean;
  };
}
```

#### 3.3.2 Synchronization Event
```typescript
interface SyncEvent {
  sync_id: string;
  direction: 'upload' | 'download';
  streams: string[];
  message_count: number;
  bytes_transferred: number;
  duration_ms: number;
  status: 'started' | 'completed' | 'failed';
  error?: string;
}
```

## 4. Technical Architecture

### 4.1 iOS Container Implementation
```swift
// NATSContainerService.swift
class NATSContainerService {
    private var leafNode: NATSLeafNode?
    private let config: LeafNodeConfiguration
    
    func initialize() async throws {
        // Create app container directory
        let containerURL = FileManager.default
            .containerURL(forSecurityApplicationGroupIdentifier: "group.app.nats")
        
        // Initialize NATS with JetStream
        leafNode = try await NATSLeafNode(
            dataDir: containerURL.appendingPathComponent("nats"),
            config: config
        )
        
        // Start leaf node
        try await leafNode?.start()
        
        // Setup reconnection handler
        setupReconnectionHandler()
    }
    
    private func setupReconnectionHandler() {
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleNetworkChange),
            name: .reachabilityChanged,
            object: nil
        )
    }
}
```

### 4.2 Event Publishing
```swift
// EventPublisher.swift
protocol EventPublisher {
    func publish<T: Encodable>(
        subject: String,
        event: T,
        headers: [String: String]?
    ) async throws -> PublishAck
}

class NATSEventPublisher: EventPublisher {
    private let js: JetStream
    
    func publish<T: Encodable>(
        subject: String,
        event: T,
        headers: [String: String]? = nil
    ) async throws -> PublishAck {
        let data = try JSONEncoder().encode(event)
        
        return try await js.publish(
            subject: subject,
            data: data,
            headers: headers ?? [:]
        )
    }
}
```

### 4.3 Offline Queue Management
```swift
// OfflineQueueManager.swift
actor OfflineQueueManager {
    private var pendingEvents: [QueuedEvent] = []
    private let maxQueueSize = 10000
    
    func enqueue(_ event: QueuedEvent) async {
        if pendingEvents.count >= maxQueueSize {
            // Remove oldest events (FIFO)
            pendingEvents.removeFirst()
        }
        pendingEvents.append(event)
        await persistQueue()
    }
    
    func processQueue() async throws {
        for event in pendingEvents {
            try await publishEvent(event)
            pendingEvents.removeFirst()
        }
    }
}
```

## 5. Performance Requirements

### 5.1 Latency
- Local publish: < 1ms
- Local subscribe: < 2ms
- Sync on reconnection: < 5 seconds for 1000 messages

### 5.2 Resource Constraints
- Memory usage: < 50MB for NATS process
- Storage: 2GB maximum for JetStream data
- CPU: < 5% during idle, < 20% during sync

### 5.3 Reliability
- 99.99% message delivery guarantee (at-least-once)
- Automatic retry with exponential backoff
- Circuit breaker for cloud connection failures

## 6. Security Requirements

### 6.1 Authentication
- JWT-based authentication for cloud connection
- Credentials stored in iOS Keychain
- Token refresh before expiration

### 6.2 Encryption
- TLS 1.3 for cloud connections
- Local data encrypted using iOS Data Protection API
- Message payload encryption for sensitive data

## 7. Monitoring & Observability

### 7.1 Metrics to Track
```typescript
interface NATSMetrics {
  messages_published: number;
  messages_received: number;
  sync_operations: number;
  sync_failures: number;
  queue_depth: number;
  storage_used_bytes: number;
  connection_state: 'connected' | 'disconnected' | 'reconnecting';
  last_sync_timestamp: number;
}
```

### 7.2 Health Checks
- Periodic ping to leaf node (every 30 seconds)
- JetStream stream health verification
- Storage capacity monitoring

## 8. Testing Requirements

### 8.1 Unit Tests
- Message serialization/deserialization
- Queue management logic
- Reconnection handling

### 8.2 Integration Tests
- Offline/online transitions
- Data synchronization accuracy
- Message ordering guarantees

### 8.3 Performance Tests
- 10,000 messages published locally
- 1GB data synchronization
- Network interruption recovery

## 9. Dependencies

### 9.1 External Libraries
- NATS.swift client library
- Swift-JWT for authentication
- Reachability.swift for network monitoring

### 9.2 Cloud Infrastructure
- NATS cluster with JetStream enabled
- Load balancer for NATS connections
- Monitoring stack (Prometheus/Grafana)

## 10. Risks & Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| iOS app sandbox limitations | High | Use app groups for shared container |
| Battery drain from background sync | Medium | Implement adaptive sync intervals |
| Storage exhaustion | Medium | Automatic cleanup of old data |
| Network costs on cellular | Low | User preference for WiFi-only sync |

## 11. Success Metrics

- **Sync Success Rate**: > 99.5%
- **Data Loss Rate**: < 0.01%
- **Average Sync Time**: < 3 seconds
- **User Reported Sync Issues**: < 1%
- **App Crash Rate**: < 0.1% related to NATS

## 12. Future Enhancements

- P2P sync between user's devices
- Selective stream synchronization
- Compression for large payloads
- Real-time collaboration features

## 13. AWS Device Farm Testing Strategy

### 13.1 Test Objectives
Validate NATS leaf node integration functionality across multiple iPad models, ensuring reliable data persistence, synchronization, and performance under various network conditions.

### 13.2 Test Suites

#### 13.2.1 Functional Tests
```yaml
NATS_Functional_Tests:
  - test_local_persistence:
      description: "Verify data persists locally during airplane mode"
      steps:
        - Enable airplane mode
        - Publish 100 learning events
        - Verify events stored in JetStream
        - Restart app
        - Verify events still accessible
      expected_result: "All events persist across app restarts"
      
  - test_sync_on_reconnection:
      description: "Validate automatic sync when network restored"
      steps:
        - Create events in offline mode
        - Re-enable network connection
        - Monitor sync process
      expected_result: "Sync completes within 5 seconds"
      
  - test_message_ordering:
      description: "Ensure message order preservation"
      steps:
        - Publish sequence of ordered events
        - Disconnect and reconnect
        - Verify order maintained post-sync
      expected_result: "Message order preserved"
```

#### 13.2.2 Performance Tests
```javascript
// performance.test.js
describe('NATS Performance Tests', () => {
  it('should publish locally in < 1ms', async () => {
    const startTime = performance.now();
    await natsClient.publish('test.subject', testData);
    const latency = performance.now() - startTime;
    expect(latency).toBeLessThan(1);
  });
  
  it('should handle 10,000 messages without degradation', async () => {
    const latencies = [];
    for (let i = 0; i < 10000; i++) {
      const start = performance.now();
      await natsClient.publish(`test.${i}`, generateTestData());
      latencies.push(performance.now() - start);
    }
    const avgLatency = latencies.reduce((a, b) => a + b) / latencies.length;
    expect(avgLatency).toBeLessThan(2);
  });
  
  it('should sync 1000 messages in < 5 seconds', async () => {
    await createOfflineMessages(1000);
    const syncStart = Date.now();
    await enableNetwork();
    await waitForSync();
    const syncDuration = Date.now() - syncStart;
    expect(syncDuration).toBeLessThan(5000);
  });
});
```

#### 13.2.3 Reliability Tests
```yaml
NATS_Reliability_Tests:
  - test_network_interruption_recovery:
      description: "Test recovery from network interruptions"
      iterations: 10
      steps:
        - Start continuous publishing
        - Randomly interrupt network (5-30 seconds)
        - Restore network
        - Verify no message loss
      expected_result: "99.99% message delivery"
      
  - test_app_backgrounding:
      description: "Validate behavior during app backgrounding"
      steps:
        - Publish events
        - Background app for 5 minutes
        - Foreground app
        - Verify sync completion
      expected_result: "All events synced on foreground"
      
  - test_storage_pressure:
      description: "Test behavior under storage constraints"
      steps:
        - Fill JetStream to 90% capacity
        - Continue publishing events
        - Verify cleanup policies work
      expected_result: "Old events pruned, new events stored"
```

### 13.3 Device Pool Configuration
```json
{
  "name": "NATS_Test_Pool",
  "description": "iPad devices for NATS integration testing",
  "rules": [
    {
      "attribute": "MODEL",
      "operator": "IN",
      "value": [
        "iPad Pro 12.9 (6th generation)",
        "iPad Pro 12.9 (5th generation)",
        "iPad Pro 11 (4th generation)",
        "iPad Pro 11 (3rd generation)"
      ]
    },
    {
      "attribute": "OS_VERSION",
      "operator": "GREATER_THAN_OR_EQUALS",
      "value": "18.0"
    }
  ]
}
```

### 13.4 Test Scenarios

#### 13.4.1 Network Condition Tests
```python
# network_tests.py
class NetworkConditionTests(unittest.TestCase):
    def test_3g_network_sync(self):
        """Test sync performance on 3G network"""
        self.device.set_network_profile('3G')
        sync_time = self.measure_sync_time(message_count=100)
        self.assertLess(sync_time, 10000)  # 10 seconds for 3G
    
    def test_intermittent_connectivity(self):
        """Test with intermittent network drops"""
        for i in range(5):
            self.device.enable_network()
            time.sleep(random.randint(5, 15))
            self.device.disable_network()
            time.sleep(random.randint(2, 8))
        
        self.device.enable_network()
        self.verify_eventual_consistency()
    
    def test_bandwidth_throttling(self):
        """Test sync under bandwidth constraints"""
        self.device.set_bandwidth_limit('100kbps')
        self.verify_sync_completion(timeout=30)
```

#### 13.4.2 Cross-Device Sync Tests
```javascript
// cross-device.test.js
describe('Cross-Device NATS Sync', () => {
  let device1, device2;
  
  beforeAll(async () => {
    device1 = await DeviceFarm.getDevice('iPad Pro 12.9');
    device2 = await DeviceFarm.getDevice('iPad Pro 11');
  });
  
  it('should sync between devices within 2 seconds', async () => {
    // Publish on device 1
    await device1.publishEvent('test.sync', { data: 'test' });
    
    // Wait for sync to device 2
    const received = await device2.waitForEvent('test.sync', {
      timeout: 2000
    });
    
    expect(received).toBeDefined();
    expect(received.data).toBe('test');
  });
});
```

### 13.5 Test Automation Script
```yaml
# devicefarm-nats-tests.yml
version: 0.1
phases:
  install:
    commands:
      - echo "Installing test dependencies"
      - npm install -g jest appium
      
  pre_test:
    commands:
      - echo "Starting NATS monitoring"
      - ./scripts/start-nats-monitor.sh &
      
  test:
    commands:
      - echo "Running NATS integration tests"
      - jest tests/nats/*.test.js --json --outputFile=$DEVICEFARM_LOG_DIR/nats-results.json
      - echo "Running performance benchmarks"
      - npm run test:nats:performance
      - echo "Running reliability suite"
      - npm run test:nats:reliability
      
  post_test:
    commands:
      - echo "Collecting NATS metrics"
      - ./scripts/collect-nats-metrics.sh > $DEVICEFARM_LOG_DIR/nats-metrics.json
      - echo "Analyzing message delivery rate"
      - ./scripts/analyze-delivery.sh > $DEVICEFARM_LOG_DIR/delivery-analysis.txt

artifacts:
  - $DEVICEFARM_LOG_DIR
```

### 13.6 Success Criteria
| Metric | Target | Critical |
|--------|--------|----------|
| Local Publish Latency | < 1ms | < 5ms |
| Sync Completion Time (1000 msgs) | < 5s | < 10s |
| Message Delivery Rate | > 99.99% | > 99.9% |
| Memory Usage | < 50MB | < 100MB |
| CPU Usage (idle) | < 5% | < 10% |
| CPU Usage (sync) | < 20% | < 30% |
| Crash Rate | 0% | < 0.1% |
| Sync Success Rate | > 99.5% | > 99% |

### 13.7 Test Data Generation
```typescript
// test-data-generator.ts
export class NATSTestDataGenerator {
  static generateLearningEvent(count: number = 1): WordLearningEvent[] {
    return Array.from({ length: count }, (_, i) => ({
      event_id: `test-${Date.now()}-${i}`,
      timestamp: Date.now(),
      user_id: 'test-user',
      word: {
        traditional: '測試',
        bopomofo: 'ㄘㄜˋ ㄕˋ',
        pinyin: 'cè shì',
        meaning: ['test'],
        hsk_level: 3
      },
      metrics: {
        pronunciation_score: Math.random() * 100,
        attempts: Math.floor(Math.random() * 5) + 1,
        time_spent_ms: Math.floor(Math.random() * 10000),
        remembered: Math.random() > 0.5
      },
      device_info: {
        device_id: 'test-device',
        app_version: '1.0.0',
        offline: Math.random() > 0.5
      }
    }));
  }
  
  static generateStressTestData(): Uint8Array {
    // Generate 1MB of random data for stress testing
    return new Uint8Array(1024 * 1024).map(() => Math.random() * 256);
  }
}
```

### 13.8 Monitoring & Reporting
```javascript
// nats-test-reporter.js
class NATSTestReporter {
  generateReport(results) {
    return {
      summary: {
        total_tests: results.length,
        passed: results.filter(r => r.status === 'passed').length,
        failed: results.filter(r => r.status === 'failed').length,
        skipped: results.filter(r => r.status === 'skipped').length
      },
      performance_metrics: {
        avg_publish_latency: this.calculateAvgLatency(results, 'publish'),
        avg_sync_time: this.calculateAvgSyncTime(results),
        message_delivery_rate: this.calculateDeliveryRate(results),
        peak_memory_usage: this.getPeakMemory(results),
        peak_cpu_usage: this.getPeakCPU(results)
      },
      device_specific_results: this.groupByDevice(results),
      recommendations: this.generateRecommendations(results)
    };
  }
}
```

### 13.9 Continuous Testing Integration
```yaml
# GitHub Actions integration
name: NATS Device Farm Tests
on:
  push:
    paths:
      - 'src/services/nats/**'
      - 'tests/nats/**'
  schedule:
    - cron: '0 2 * * *'  # Daily at 2 AM

jobs:
  device-farm-tests:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger Device Farm NATS Suite
        run: |
          aws devicefarm schedule-run \
            --project-arn ${{ secrets.DEVICE_FARM_PROJECT_ARN }} \
            --device-pool-arn ${{ secrets.NATS_DEVICE_POOL_ARN }} \
            --test-package-arn ${{ secrets.NATS_TEST_PACKAGE_ARN }} \
            --app-arn ${{ steps.upload.outputs.app_arn }} \
            --name "NATS Integration Test - Build ${{ github.run_number }}"
```