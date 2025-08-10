import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';
import { randomString, randomItem } from 'https://jslib.k6.io/k6-utils/1.2.0/index.js';

// Custom metrics
const errorRate = new Rate('errors');
const pronunciationAccuracy = new Rate('pronunciation_accuracy');
const gameResponseTime = new Rate('game_response_time');

// Test configuration
export const options = {
  scenarios: {
    // Scenario 1: Normal learning load
    normal_learning: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 50 },   // Ramp up to 50 users
        { duration: '5m', target: 50 },   // Stay at 50 users
        { duration: '2m', target: 100 },  // Ramp up to 100 users
        { duration: '5m', target: 100 },  // Stay at 100 users
        { duration: '2m', target: 0 },    // Ramp down to 0
      ],
      gracefulRampDown: '30s',
    },
    // Scenario 2: Peak hour simulation (after school)
    peak_hour: {
      executor: 'ramping-arrival-rate',
      startRate: 10,
      timeUnit: '1s',
      preAllocatedVUs: 200,
      maxVUs: 500,
      stages: [
        { duration: '1m', target: 50 },   // Sudden increase
        { duration: '3m', target: 200 },  // Peak load
        { duration: '2m', target: 50 },   // Decrease
      ],
      startTime: '5m',
    },
    // Scenario 3: Voice game stress test
    voice_game_stress: {
      executor: 'constant-vus',
      vus: 50,
      duration: '3m',
      startTime: '10m',
    },
    // Scenario 4: Observer contribution burst
    observer_burst: {
      executor: 'per-vu-iterations',
      vus: 30,
      iterations: 10,
      maxDuration: '2m',
      startTime: '15m',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1000'],  // 95% of requests under 500ms
    http_req_failed: ['rate<0.05'],                   // Error rate under 5%
    errors: ['rate<0.1'],                              // Custom error rate under 10%
    pronunciation_accuracy: ['rate>0.7'],              // 70% accuracy threshold
    game_response_time: ['p(95)<100'],                 // Game response under 100ms
  },
};

const BASE_URL = __ENV.API_URL || 'http://localhost:8080';

// Helper functions
function generateStudent() {
  const email = `student_${randomString(8)}@test.com`;
  const languages = ['en', 'fr', 'de', 'fa'];
  return {
    email,
    password: 'TestPass123!',
    source_languages: [randomItem(languages), randomItem(languages)],
    subscription_tier: randomItem(['trial', 'starter', 'premium']),
  };
}

function generateWord() {
  const words = [
    { traditional: '你好', simplified: '你好', english: ['hello'] },
    { traditional: '謝謝', simplified: '谢谢', english: ['thank you'] },
    { traditional: '早安', simplified: '早安', english: ['good morning'] },
    { traditional: '晚安', simplified: '晚安', english: ['good night'] },
    { traditional: '再見', simplified: '再见', english: ['goodbye'] },
  ];
  return randomItem(words);
}

// Setup function - runs once per VU
export function setup() {
  // Create test students and get tokens
  const students = [];
  for (let i = 0; i < 10; i++) {
    const student = generateStudent();
    const response = http.post(
      `${BASE_URL}/auth/register`,
      JSON.stringify(student),
      { headers: { 'Content-Type': 'application/json' } }
    );
    
    if (response.status === 200) {
      const data = JSON.parse(response.body);
      students.push({
        token: data.access_token,
        user_id: data.user_id,
        email: student.email,
      });
    }
  }
  
  return { students };
}

// Main test scenarios
export function normal_learning(data) {
  const student = randomItem(data.students);
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${student.token}`,
  };

  // 1. Get learning session
  const sessionRes = http.get(`${BASE_URL}/api/session/next`, { headers });
  check(sessionRes, {
    'session retrieved': (r) => r.status === 200,
    'session has words': (r) => JSON.parse(r.body).session.words.length > 0,
  });
  errorRate.add(sessionRes.status !== 200);

  if (sessionRes.status === 200) {
    const session = JSON.parse(sessionRes.body).session;
    
    // 2. Practice pronunciation for each word
    session.words.forEach((word) => {
      sleep(randomItem([1, 2, 3])); // Simulate thinking time
      
      const accuracy = Math.random() * 0.5 + 0.5; // 50-100% accuracy
      const pronunciationRes = http.post(
        `${BASE_URL}/api/pronunciation/submit`,
        JSON.stringify({
          word_id: word.id,
          accuracy: accuracy,
          duration_ms: Math.floor(Math.random() * 2000 + 1000),
        }),
        { headers }
      );
      
      check(pronunciationRes, {
        'pronunciation submitted': (r) => r.status === 200,
      });
      pronunciationAccuracy.add(accuracy > 0.7);
    });
  }

  // 3. Check progress
  const progressRes = http.get(`${BASE_URL}/api/progress`, { headers });
  check(progressRes, {
    'progress retrieved': (r) => r.status === 200,
  });

  // 4. Get garden state (3D visualization)
  const gardenRes = http.get(`${BASE_URL}/api/garden/state`, { headers });
  check(gardenRes, {
    'garden state retrieved': (r) => r.status === 200,
    'garden response time OK': (r) => r.timings.duration < 200,
  });

  sleep(randomItem([2, 3, 5])); // Wait before next iteration
}

export function peak_hour(data) {
  const student = randomItem(data.students);
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${student.token}`,
  };

  // Simulate rapid session requests during peak hours
  const responses = http.batch([
    ['GET', `${BASE_URL}/api/session/next`, null, { headers }],
    ['GET', `${BASE_URL}/api/progress`, null, { headers }],
    ['GET', `${BASE_URL}/api/achievements`, null, { headers }],
    ['GET', `${BASE_URL}/api/garden/state`, null, { headers }],
  ]);

  responses.forEach((res) => {
    check(res, {
      'peak hour response OK': (r) => r.status === 200,
      'peak hour latency OK': (r) => r.timings.duration < 500,
    });
    errorRate.add(res.status !== 200);
  });

  sleep(0.5); // Rapid fire requests
}

export function voice_game_stress(data) {
  const student = randomItem(data.students);
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${student.token}`,
  };

  // 1. Start game session
  const gameStartRes = http.post(
    `${BASE_URL}/api/game/start`,
    JSON.stringify({ game_type: randomItem(['snake', 'pacman', 'tower_defense']) }),
    { headers }
  );

  if (gameStartRes.status === 200) {
    const game = JSON.parse(gameStartRes.body);
    
    // 2. Rapid voice commands (simulating continuous speech)
    for (let i = 0; i < 20; i++) {
      const startTime = Date.now();
      
      const voiceRes = http.post(
        `${BASE_URL}/api/game/voice`,
        JSON.stringify({
          session_id: game.session_id,
          word: randomItem(['上', '下', '左', '右']),
          accuracy: Math.random() * 0.5 + 0.5,
        }),
        { headers }
      );
      
      const responseTime = Date.now() - startTime;
      gameResponseTime.add(responseTime < 100);
      
      check(voiceRes, {
        'voice command processed': (r) => r.status === 200,
        'voice latency < 100ms': (r) => r.timings.duration < 100,
      });
      
      sleep(0.1); // 100ms between commands (10 commands/sec)
    }
    
    // 3. End game
    http.post(
      `${BASE_URL}/api/game/end`,
      JSON.stringify({ session_id: game.session_id }),
      { headers }
    );
  }
}

export function observer_burst(data) {
  const student = randomItem(data.students);
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${student.token}`,
  };

  // 1. Create invitation
  const inviteRes = http.post(
    `${BASE_URL}/api/invite/create`,
    JSON.stringify({
      role: randomItem(['teacher', 'tutor', 'parent', 'friend']),
      permissions: ['contribute_words', 'upload_photos'],
      expires_in_hours: 24,
    }),
    { headers }
  );

  if (inviteRes.status === 200) {
    const invitation = JSON.parse(inviteRes.body);
    
    // 2. Simulate multiple observers contributing simultaneously
    const contributions = [];
    for (let i = 0; i < 5; i++) {
      const word = generateWord();
      contributions.push([
        'POST',
        `${BASE_URL}/api/observe/contribute/word/${invitation.invitation_code}`,
        JSON.stringify(word),
        { headers: { 'Content-Type': 'application/json' } },
      ]);
    }
    
    const contribResponses = http.batch(contributions);
    contribResponses.forEach((res) => {
      check(res, {
        'contribution accepted': (r) => r.status === 200,
      });
    });
    
    // 3. Student reviews contributions
    sleep(1);
    const pendingRes = http.get(`${BASE_URL}/api/contributions/pending`, { headers });
    if (pendingRes.status === 200) {
      const pending = JSON.parse(pendingRes.body);
      pending.forEach((contrib) => {
        const approveRes = http.post(
          `${BASE_URL}/api/contributions/${contrib.id}/approve`,
          null,
          { headers }
        );
        check(approveRes, {
          'contribution approved': (r) => r.status === 200,
        });
      });
    }
  }
}

// WebSocket test for real-time features
export function websocket_test() {
  const url = `ws://localhost:8080/ws`;
  const params = { tags: { name: 'WebSocket' } };
  
  const res = ws.connect(url, params, function (socket) {
    socket.on('open', () => {
      console.log('WebSocket connected');
      
      // Send test messages
      socket.send(JSON.stringify({
        type: 'subscribe',
        channel: 'progress_updates',
      }));
      
      socket.setInterval(() => {
        socket.send(JSON.stringify({
          type: 'ping',
          timestamp: Date.now(),
        }));
      }, 1000);
    });
    
    socket.on('message', (data) => {
      const message = JSON.parse(data);
      check(message, {
        'valid message format': (m) => m.type !== undefined,
      });
    });
    
    socket.on('close', () => {
      console.log('WebSocket disconnected');
    });
    
    socket.on('error', (e) => {
      console.error('WebSocket error:', e);
      errorRate.add(1);
    });
    
    socket.setTimeout(() => {
      socket.close();
    }, 30000); // Keep connection for 30 seconds
  });
  
  check(res, { 'WebSocket connection established': (r) => r && r.status === 101 });
}

// Teardown function - runs once after all iterations
export function teardown(data) {
  // Clean up test data if needed
  console.log('Test completed. Cleaning up...');
  
  // Generate summary report
  console.log(`
    Performance Test Summary:
    - Total students tested: ${data.students.length}
    - Test duration: ${__ENV.TEST_DURATION || '20m'}
    - Target RPS: ${__ENV.TARGET_RPS || '200'}
  `);
}