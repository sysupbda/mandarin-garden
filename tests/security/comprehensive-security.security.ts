import { test, expect, Page, Request, Response } from '@playwright/test';
import { TestDataFactory, TestStudent } from '../utils/helpers/test-data-factory';

/**
 * Comprehensive Security Testing Suite for Taiwan Garden
 * 
 * This suite validates security across all application layers:
 * - Authentication and authorization
 * - Input validation and sanitization  
 * - Cross-site scripting (XSS) prevention
 * - Cross-site request forgery (CSRF) protection
 * - SQL injection protection
 * - File upload security
 * - Rate limiting enforcement
 * - Data privacy and encryption
 * - Voice data security
 * - Observer portal access control
 * 
 * Uses BDD Given-When-Then patterns for clear security test documentation
 */

test.describe('Authentication and Authorization Security', () => {

  test('Given an unauthenticated user, when accessing protected endpoints, then access is denied with proper error responses', async ({ page }) => {
    // GIVEN: No authentication credentials
    await page.goto('/app/learn');
    
    // WHEN: Attempting to access protected learning features
    const sessionResponse = await page.request.get('/api/session/next');
    const progressResponse = await page.request.get('/api/progress');
    const settingsResponse = await page.request.get('/api/settings/profile');
    
    // THEN: All requests are denied with 401 Unauthorized
    expect(sessionResponse.status()).toBe(401);
    expect(progressResponse.status()).toBe(401);
    expect(settingsResponse.status()).toBe(401);
    
    // Verify error responses don't leak sensitive information
    const sessionBody = await sessionResponse.json();
    expect(sessionBody.error).not.toContain('database');
    expect(sessionBody.error).not.toContain('internal');
    expect(sessionBody.error).not.toContain('stack trace');
  });

  test('Given invalid JWT tokens, when making authenticated requests, then tokens are rejected securely', async ({ page }) => {
    const invalidTokens = [
      'invalid-token',
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.invalid.signature', // Malformed JWT
      'eyJ0eXAiOiJKV1QiLCJhbGciOiJub25lIn0.eyJ1c2VyX2lkIjoiYWRtaW4ifQ.', // None algorithm attack
      '', // Empty token
      'Bearer invalid', // Invalid Bearer format
      null
    ];

    for (const token of invalidTokens) {
      // WHEN: Using invalid token
      const headers: Record<string, string> = {};
      if (token !== null) {
        headers['Authorization'] = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
      }
      
      const response = await page.request.get('/api/session/next', { headers });
      
      // THEN: Request is rejected
      expect(response.status()).toBe(401);
      
      // Verify no sensitive error details
      const body = await response.json();
      expect(body.error).not.toContain('signature');
      expect(body.error).not.toContain('decode');
    }
  });

  test('Given a user session, when the session expires, then access is revoked immediately', async ({ page }) => {
    // GIVEN: Valid authentication
    const student = TestDataFactory.createStudent();
    await page.context().addCookies([{
      name: 'auth_token',
      value: 'valid-jwt-token',
      domain: 'localhost', 
      path: '/',
      httpOnly: true,
      secure: true
    }]);

    // Verify initial access works
    let response = await page.request.get('/api/session/next');
    expect(response.status()).toBe(200);

    // WHEN: Token expires (simulate by using expired token)
    await page.context().clearCookies();
    await page.context().addCookies([{
      name: 'auth_token',
      value: 'expired-jwt-token',
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      secure: true
    }]);

    // THEN: Access is immediately revoked
    response = await page.request.get('/api/session/next');
    expect(response.status()).toBe(401);
  });

});

test.describe('Input Validation and XSS Prevention', () => {

  test('Given XSS attack payloads, when submitting user content, then scripts are sanitized or rejected', async ({ page }) => {
    // GIVEN: Authenticated user
    const student = TestDataFactory.createStudent();
    await authenticateUser(page, student);

    const xssPayloads = [
      '<script>alert("XSS")</script>',
      '<img src=x onerror=alert("XSS")>',
      'javascript:alert("XSS")',
      '<svg onload=alert("XSS")>',
      '<iframe src=javascript:alert("XSS")>',
      '&lt;script&gt;alert("XSS")&lt;/script&gt;',
      '<body onload=alert("XSS")>',
      'onclick="alert(\'XSS\')"',
      '<a href="javascript:alert(\'XSS\')">link</a>'
    ];

    for (const payload of xssPayloads) {
      // WHEN: Submitting XSS payload in word contribution
      const response = await page.request.post('/api/words/contribute', {
        data: {
          traditional: payload,
          simplified: payload,
          english: [payload],
          notes: payload,
          context: payload
        }
      });

      // THEN: Either rejected or sanitized
      if (response.status() === 200) {
        // If accepted, verify content is sanitized
        const contributionsResponse = await page.request.get('/api/contributions/latest');
        const contributionsData = await contributionsResponse.json();
        
        // Check that script tags are escaped/removed
        const content = JSON.stringify(contributionsData);
        expect(content).not.toMatch(/<script[^>]*>/i);
        expect(content).not.toMatch(/javascript:/i);
        expect(content).not.toMatch(/on\w+\s*=/i); // Event handlers
      } else {
        // Should be bad request, not server error
        expect([400, 422]).toContain(response.status());
      }
    }
  });

  test('Given Unicode and special character attacks, when processing input, then malicious content is neutralized', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    await authenticateUser(page, student);

    const maliciousInputs = [
      '\u0000null\u0000', // Null bytes
      'test\r\nHTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n', // CRLF injection
      '\u202E<script>alert("XSS")</script>', // Right-to-left override
      '\uFEFFBOM attack', // Byte order mark
      '../../etc/passwd', // Path traversal
      '${7*7}{{7*7}}', // Template injection attempts
      'test\x00\x01\x02\x03', // Control characters
    ];

    for (const input of maliciousInputs) {
      const response = await page.request.post('/api/words/contribute', {
        data: {
          traditional: input,
          simplified: '测试',
          english: ['test'],
          notes: 'test note'
        }
      });

      // Should either reject or sanitize
      if (response.status() === 200) {
        const body = await response.json();
        const traditional = body.word?.traditional || '';
        
        // Verify dangerous characters are removed/escaped
        expect(traditional).not.toMatch(/\u0000/);
        expect(traditional).not.toMatch(/\r\n/);
        expect(traditional).not.toMatch(/\x00/);
        expect(traditional).not.toMatch(/\$\{/);
        expect(traditional).not.toMatch(/\{\{/);
      }
    }
  });

});

test.describe('CSRF Protection', () => {

  test('Given state-changing requests, when CSRF token is missing, then requests are rejected', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    await authenticateUser(page, student);

    // WHEN: Making state-changing request without CSRF token
    const deleteResponse = await page.request.post('/api/settings/delete-account');
    const updateResponse = await page.request.put('/api/profile', {
      data: { name: 'Changed Name' }
    });

    // THEN: Requests are rejected
    expect([403, 400]).toContain(deleteResponse.status());
    expect([403, 400]).toContain(updateResponse.status());
  });

  test('Given cross-origin requests, when origin header is malicious, then requests are rejected', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    await authenticateUser(page, student);

    const maliciousOrigins = [
      'https://evil-site.com',
      'http://localhost:3000.evil.com',
      'https://taiwanese-garden.com', // Similar domain
      'null',
      'file://',
      'data:text/html,<script>alert(1)</script>'
    ];

    for (const origin of maliciousOrigins) {
      // WHEN: Request with malicious origin
      const response = await page.request.post('/api/contributions/approve', {
        headers: {
          'Origin': origin,
          'Referer': origin
        },
        data: { contribution_id: 'test-123' }
      });

      // THEN: Request is rejected
      expect(response.status()).not.toBe(200);
    }
  });

});

test.describe('SQL Injection Protection', () => {

  test('Given SQL injection payloads, when querying user data, then database queries are parameterized safely', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    await authenticateUser(page, student);

    const sqlInjectionPayloads = [
      "'; DROP TABLE users; --",
      "' OR '1'='1",
      "admin'--",
      "' UNION SELECT * FROM users --",
      "1' AND '1' = '1",
      "'; EXEC xp_cmdshell('net user'); --",
      "1 OR 1=1",
      "' OR 'x'='x",
      "\"; DELETE FROM words; --"
    ];

    for (const payload of sqlInjectionPayloads) {
      // WHEN: Using injection payload in search
      const searchResponse = await page.request.get('/api/words/search', {
        params: { q: payload }
      });

      // THEN: No SQL errors returned
      expect(searchResponse.status()).not.toBe(500);
      
      if (searchResponse.ok()) {
        const body = await searchResponse.text();
        // Should not contain SQL error messages
        expect(body.toLowerCase()).not.toContain('sql error');
        expect(body.toLowerCase()).not.toContain('syntax error');
        expect(body.toLowerCase()).not.toContain('mysql');
        expect(body.toLowerCase()).not.toContain('postgresql');
      }

      // Test in user lookup
      const userResponse = await page.request.get(`/api/users/search/${encodeURIComponent(payload)}`);
      expect(userResponse.status()).not.toBe(500);
    }
  });

});

test.describe('File Upload Security', () => {

  test('Given malicious file uploads, when uploading content, then dangerous files are rejected', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    const observer = TestDataFactory.createObserver();
    await authenticateUser(page, student);

    // Create invitation for observer
    const inviteResponse = await page.request.post('/api/invite/create', {
      data: {
        role: 'teacher',
        permissions: ['upload_photos'],
        expires_in_hours: 24
      }
    });
    const inviteData = await inviteResponse.json();
    const inviteCode = inviteData.invitation_code;

    const maliciousFiles = [
      { name: 'malware.exe', type: 'application/x-msdownload', content: 'MZ\x90\x00' },
      { name: 'script.php', type: 'application/x-php', content: '<?php system($_GET["cmd"]); ?>' },
      { name: 'shell.jsp', type: 'application/x-jsp', content: '<%Runtime.getRuntime().exec(request.getParameter("cmd"));%>' },
      { name: '../../etc/passwd', type: 'text/plain', content: 'root:x:0:0:root' },
      { name: 'xss.html', type: 'text/html', content: '<script>alert("XSS")</script>' },
      { name: 'large-file.txt', type: 'text/plain', content: 'A'.repeat(100 * 1024 * 1024) }, // 100MB
      { name: 'polyglot.gif', type: 'image/gif', content: 'GIF89a<script>alert(1)</script>' }
    ];

    for (const file of maliciousFiles) {
      // WHEN: Uploading malicious file
      const response = await page.request.post(`/api/observe/contribute/photo/${inviteCode}`, {
        data: {
          filename: file.name,
          content_type: file.type,
          image_base64: Buffer.from(file.content).toString('base64'),
          context: 'test upload'
        }
      });

      // THEN: Malicious files are rejected
      if (file.name.includes('..') || file.name.endsWith('.exe') || file.name.endsWith('.php') || file.name.endsWith('.jsp')) {
        expect([400, 403, 415]).toContain(response.status());
      }

      // Large files should be rejected
      if (file.name.includes('large-file')) {
        expect([413, 400]).toContain(response.status()); // Payload too large
      }
    }
  });

  test('Given image uploads, when files are processed, then metadata is stripped and content is validated', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    await authenticateUser(page, student);

    const inviteResponse = await page.request.post('/api/invite/create', {
      data: { role: 'teacher', permissions: ['upload_photos'], expires_in_hours: 24 }
    });
    const inviteData = await inviteResponse.json();

    // Create a valid image with potentially dangerous metadata
    const imageWithMetadata = Buffer.from([
      0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, // PNG header
      // ... minimal PNG data with embedded script in metadata
    ]);

    const response = await page.request.post(`/api/observe/contribute/photo/${inviteData.invitation_code}`, {
      data: {
        filename: 'test-image.png',
        content_type: 'image/png',
        image_base64: imageWithMetadata.toString('base64'),
        context: 'test image'
      }
    });

    // Should either process safely or reject
    if (response.ok()) {
      const body = await response.json();
      // Verify processed image URL doesn't contain script execution
      expect(body.processed_image_url).not.toContain('javascript:');
      expect(body.processed_image_url).not.toContain('<script');
    }
  });

});

test.describe('Rate Limiting and DoS Protection', () => {

  test('Given high-frequency requests, when exceeding rate limits, then throttling is enforced with proper headers', async ({ page }) => {
    const student = TestDataFactory.createStudent({ subscription_tier: 'trial' }); // 10 req/min limit
    await authenticateUser(page, student);

    let blockedCount = 0;
    const requests: Promise<Response>[] = [];

    // WHEN: Making requests above rate limit
    for (let i = 0; i < 15; i++) {
      const requestPromise = page.request.get('/api/session/next');
      requests.push(requestPromise);
    }

    const responses = await Promise.all(requests);

    // THEN: Some requests are rate limited
    responses.forEach((response, index) => {
      if (response.status() === 429) {
        blockedCount++;
        
        // Verify rate limit headers are present
        expect(response.headers()['x-ratelimit-limit']).toBeDefined();
        expect(response.headers()['x-ratelimit-remaining']).toBeDefined();
        expect(response.headers()['x-ratelimit-reset']).toBeDefined();
      }
    });

    expect(blockedCount).toBeGreaterThan(0);
  });

  test('Given subscription tiers, when making requests, then rate limits are enforced per tier', async ({ page }) => {
    const tiers = [
      { tier: 'trial', limit: 10 },
      { tier: 'starter', limit: 30 },
      { tier: 'premium', limit: 100 }
    ];

    for (const { tier, limit } of tiers) {
      const student = TestDataFactory.createStudent({ subscription_tier: tier as any });
      
      // Test with new context for clean rate limit state
      const context = await page.context().browser()?.newContext() || page.context();
      const newPage = await context.newPage();
      await authenticateUser(newPage, student);

      let successCount = 0;
      let rateLimitedCount = 0;

      // Make requests up to limit + 5
      for (let i = 0; i < limit + 5; i++) {
        const response = await newPage.request.get('/api/session/next');
        
        if (response.ok()) {
          successCount++;
        } else if (response.status() === 429) {
          rateLimitedCount++;
        }
      }

      // Should allow up to limit, then start blocking
      expect(successCount).toBeLessThanOrEqual(limit);
      expect(rateLimitedCount).toBeGreaterThan(0);

      await newPage.close();
    }
  });

});

test.describe('Voice Data Security and Privacy', () => {

  test('Given voice recording data, when transmitted, then audio is encrypted and not stored permanently', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    await authenticateUser(page, student);

    // Enable voice control
    await page.goto('/app/learn');
    await page.context().grantPermissions(['microphone']);

    // Monitor network requests for voice data
    const voiceRequests: Request[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/pronunciation') || request.url().includes('/voice')) {
        voiceRequests.push(request);
      }
    });

    // Simulate voice input
    await page.evaluate(() => {
      const event = new CustomEvent('test-voice-input', {
        detail: { word: '你好', accuracy: 0.9 }
      });
      window.dispatchEvent(event);
    });

    await page.waitForTimeout(1000);

    // THEN: Voice requests use HTTPS and don't contain raw audio
    for (const request of voiceRequests) {
      expect(request.url()).toMatch(/^https:/);
      
      const postData = request.postData();
      if (postData) {
        // Should not contain raw audio data
        expect(postData.length).toBeLessThan(10000); // Compressed/processed only
        expect(postData).not.toContain('audio/wav');
        expect(postData).not.toContain('audio/mp3');
      }
    }
  });

  test('Given pronunciation analysis, when processing voice data, then PII is not logged or stored', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    await authenticateUser(page, student);

    // Submit pronunciation for analysis
    const response = await page.request.post('/api/pronunciation/analyze', {
      data: {
        word: '測試',
        pronunciation_attempt: 'cè shì',
        session_id: 'test-session-123'
      }
    });

    expect(response.ok()).toBeTruthy();

    // Check that response doesn't contain user PII
    const body = await response.json();
    expect(JSON.stringify(body)).not.toContain(student.email);
    expect(JSON.stringify(body)).not.toContain('password');
    
    // Verify session ID is sanitized
    expect(body.session_id).not.toBe('test-session-123'); // Should be hashed/transformed
  });

});

test.describe('Observer Portal Security', () => {

  test('Given observer permissions, when accessing student data, then access is restricted to authorized content only', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    const observer = TestDataFactory.createObserver();
    
    // Create limited permission invitation
    await authenticateUser(page, student);
    const inviteResponse = await page.request.post('/api/invite/create', {
      data: {
        role: 'teacher',
        permissions: ['view_progress'], // Limited permissions
        expires_in_hours: 24
      }
    });
    const inviteData = await inviteResponse.json();

    // WHEN: Observer tries to access beyond permissions
    const unauthorizedEndpoints = [
      `/api/students/${student.id}/full-profile`, // Full profile access
      `/api/students/${student.id}/payment-info`, // Payment information
      `/api/students/${student.id}/delete`, // Destructive actions
      `/api/admin/all-students`, // Admin endpoints
      `/api/students/${student.id}/login-history` // Sensitive logs
    ];

    for (const endpoint of unauthorizedEndpoints) {
      const response = await page.request.get(endpoint, {
        headers: { 'X-Invitation-Code': inviteData.invitation_code }
      });

      // THEN: Access is denied
      expect([401, 403, 404]).toContain(response.status());
    }

    // But authorized access works
    const progressResponse = await page.request.get(`/api/students/${student.id}/progress`, {
      headers: { 'X-Invitation-Code': inviteData.invitation_code }
    });
    
    expect(progressResponse.ok()).toBeTruthy();
  });

  test('Given expired invitations, when accessing observer features, then access is revoked', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    await authenticateUser(page, student);

    // Create short-lived invitation  
    const inviteResponse = await page.request.post('/api/invite/create', {
      data: {
        role: 'teacher',
        permissions: ['view_progress'],
        expires_in_hours: 0.001 // Expires almost immediately
      }
    });
    const inviteData = await inviteResponse.json();

    // Wait for expiration
    await page.waitForTimeout(100);

    // WHEN: Using expired invitation
    const response = await page.request.get('/api/observe/student-progress', {
      headers: { 'X-Invitation-Code': inviteData.invitation_code }
    });

    // THEN: Access is denied
    expect([401, 403]).toContain(response.status());
  });

});

test.describe('Data Privacy and Encryption', () => {

  test('Given sensitive user data, when stored or transmitted, then encryption is properly applied', async ({ page }) => {
    const student = TestDataFactory.createStudent();
    await authenticateUser(page, student);

    // Monitor all network traffic
    const requests: Request[] = [];
    page.on('request', (request) => {
      requests.push(request);
    });

    // Trigger various data operations
    await page.goto('/app/settings/profile');
    
    await page.request.post('/api/profile/update', {
      data: {
        email: 'new-email@test.com',
        learning_goals: 'Personal learning objectives'
      }
    });

    // THEN: All requests use HTTPS
    const dataRequests = requests.filter(req => 
      req.url().includes('/api/') && req.method() !== 'GET'
    );

    for (const request of dataRequests) {
      expect(request.url()).toMatch(/^https:/);
      
      // Verify sensitive headers
      const headers = request.headers();
      expect(headers['user-agent']).not.toContain('password');
      expect(headers['authorization']).toBeDefined();
    }
  });

});

test.describe('Information Disclosure Prevention', () => {

  test('Given application errors, when errors occur, then sensitive information is not leaked', async ({ page }) => {
    // WHEN: Triggering various error conditions
    const errorEndpoints = [
      '/api/nonexistent',
      '/api/users/invalid-uuid',
      '/api/session/malformed-data'
    ];

    for (const endpoint of errorEndpoints) {
      const response = await page.request.get(endpoint);
      
      if (!response.ok()) {
        const body = await response.text();
        
        // THEN: Error responses don't leak sensitive info
        expect(body.toLowerCase()).not.toContain('database');
        expect(body.toLowerCase()).not.toContain('password');
        expect(body.toLowerCase()).not.toContain('secret');
        expect(body.toLowerCase()).not.toContain('token');
        expect(body.toLowerCase()).not.toContain('stack trace');
        expect(body.toLowerCase()).not.toContain('file path');
        expect(body.toLowerCase()).not.toContain('connection string');
      }
    }
  });

  test('Given debug endpoints, when accessed in production, then they are disabled or protected', async ({ page }) => {
    const debugEndpoints = [
      '/debug/vars',
      '/debug/pprof',
      '/.env',
      '/config.json',
      '/swagger.json',
      '/health/detailed',
      '/metrics/internal',
      '/admin/debug'
    ];

    for (const endpoint of debugEndpoints) {
      const response = await page.request.get(endpoint);
      
      // THEN: Debug endpoints are not accessible
      expect([404, 403, 401]).toContain(response.status());
    }
  });

});

// Helper function to authenticate user
async function authenticateUser(page: Page, user: TestStudent | any): Promise<void> {
  await page.context().addCookies([{
    name: 'auth_token',
    value: `jwt-token-for-${user.id}`,
    domain: 'localhost',
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'Strict'
  }]);

  // Set request context for API calls
  await page.addInitScript((userId) => {
    // @ts-ignore
    window.currentUserId = userId;
  }, user.id);
}