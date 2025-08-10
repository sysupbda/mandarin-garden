import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');
const successRate = new Rate('success');

// Test configuration
export const options = {
    stages: [
        { duration: '30s', target: 10 },  // Ramp up to 10 users
        { duration: '1m', target: 50 },   // Ramp up to 50 users
        { duration: '2m', target: 100 },  // Stay at 100 users
        { duration: '1m', target: 50 },   // Ramp down to 50 users
        { duration: '30s', target: 0 },   // Ramp down to 0 users
    ],
    thresholds: {
        http_req_duration: ['p(95)<500'], // 95% of requests must complete below 500ms
        errors: ['rate<0.1'],              // Error rate must be below 10%
        success: ['rate>0.9'],             // Success rate must be above 90%
    },
};

const BASE_URL = 'http://localhost:8080';

// Helper function to create trial user
function createTrialUser() {
    const deviceId = `device-${__VU}-${__ITER}`;
    const payload = JSON.stringify({
        device_id: deviceId,
        source_languages: ['en', 'fr'],
    });
    
    const params = {
        headers: { 'Content-Type': 'application/json' },
    };
    
    const response = http.post(`${BASE_URL}/auth/trial/start`, payload, params);
    
    check(response, {
        'trial created': (r) => r.status === 200,
        'has trial_id': (r) => JSON.parse(r.body).trial_id !== undefined,
        'has access_token': (r) => JSON.parse(r.body).access_token !== undefined,
    });
    
    if (response.status === 200) {
        successRate.add(1);
        return JSON.parse(response.body);
    } else {
        errorRate.add(1);
        return null;
    }
}

// Helper function to get learning session
function getLearningSession(token) {
    const params = {
        headers: {
            'Authorization': `Bearer ${token}`,
        },
    };
    
    const response = http.get(`${BASE_URL}/api/session/next`, params);
    
    check(response, {
        'session retrieved': (r) => r.status === 200 || r.status === 429, // Allow rate limiting
    });
    
    if (response.status === 200) {
        successRate.add(1);
    } else if (response.status !== 429) {
        errorRate.add(1);
    }
    
    return response;
}

// Helper function to analyze pronunciation
function analyzePronunciation(token, wordId) {
    const payload = JSON.stringify({
        audio_base64: 'UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=',
        word_id: wordId,
        expected_pronunciation: 'test',
    });
    
    const params = {
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
    };
    
    const response = http.post(`${BASE_URL}/api/pronunciation/analyze`, payload, params);
    
    check(response, {
        'pronunciation analyzed': (r) => r.status === 200 || r.status === 429,
    });
    
    if (response.status === 200) {
        successRate.add(1);
    } else if (response.status !== 429) {
        errorRate.add(1);
    }
    
    return response;
}

// Main test scenario
export default function () {
    // Scenario 1: Trial user journey
    const trial = createTrialUser();
    if (trial) {
        sleep(1);
        
        // Get learning session
        getLearningSession(trial.access_token);
        sleep(2);
        
        // Simulate pronunciation practice
        for (let i = 0; i < 3; i++) {
            analyzePronunciation(trial.access_token, `word_${i}`);
            sleep(1);
        }
    }
    
    // Scenario 2: Health check
    const healthResponse = http.get(`${BASE_URL}/health`);
    check(healthResponse, {
        'health check ok': (r) => r.status === 200,
    });
    
    sleep(1);
}

// Teardown function
export function teardown(data) {
    console.log('Load test completed');
}