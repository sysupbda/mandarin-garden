import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const errorRate = new Rate('errors');

export const options = {
    stages: [
        { duration: '2m', target: 100 },   // Below normal load
        { duration: '5m', target: 100 },   // Normal load
        { duration: '2m', target: 200 },   // Around breaking point
        { duration: '5m', target: 200 },   // At breaking point
        { duration: '2m', target: 300 },   // Beyond breaking point
        { duration: '5m', target: 300 },   // Beyond breaking point
        { duration: '10m', target: 0 },    // Recovery
    ],
    thresholds: {
        http_req_duration: ['p(99)<2000'], // 99% of requests must complete below 2s
        errors: ['rate<0.5'],               // Error rate must be below 50%
    },
};

const BASE_URL = 'http://localhost:8080';

export default function () {
    // Stress test with mixed operations
    const operations = [
        () => {
            // Health check
            const response = http.get(`${BASE_URL}/health`);
            check(response, {
                'health check ok': (r) => r.status === 200,
            });
            errorRate.add(response.status !== 200);
        },
        () => {
            // Trial creation
            const payload = JSON.stringify({
                device_id: `stress-${__VU}-${__ITER}`,
                source_languages: ['en'],
            });
            const params = {
                headers: { 'Content-Type': 'application/json' },
                timeout: '10s',
            };
            const response = http.post(`${BASE_URL}/auth/trial/start`, payload, params);
            check(response, {
                'trial created or rate limited': (r) => r.status === 200 || r.status === 429,
            });
            errorRate.add(response.status >= 500);
        },
        () => {
            // Metrics endpoint
            const response = http.get(`${BASE_URL}/metrics`);
            check(response, {
                'metrics available': (r) => r.status === 200,
            });
            errorRate.add(response.status !== 200);
        },
    ];
    
    // Execute random operation
    const operation = operations[Math.floor(Math.random() * operations.length)];
    operation();
    
    sleep(Math.random() * 3); // Random sleep between 0-3 seconds
}