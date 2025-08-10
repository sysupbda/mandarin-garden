use reqwest::{Client, StatusCode};
use serde_json::json;
use std::time::Duration;
use tokio;
use uuid::Uuid;

const API_BASE_URL: &str = "http://localhost:8080";

// ========================================
// Security Testing Suite
// ========================================

#[tokio::test]
async fn test_sql_injection_protection() {
    let client = Client::new();
    
    // SQL injection attempts
    let injection_payloads = vec![
        "' OR '1'='1",
        "'; DROP TABLE users; --",
        "admin'--",
        "' UNION SELECT * FROM users --",
        "1' AND '1' = '1",
        "' OR 1=1 --",
        "'; EXEC xp_cmdshell('net user'); --",
    ];
    
    for payload in injection_payloads {
        // Try injection in login
        let response = client
            .post(format!("{}/auth/login", API_BASE_URL))
            .json(&json!({
                "email": payload,
                "password": payload
            }))
            .send()
            .await
            .expect("Failed to send request");
        
        // Should return 400 or 401, not 500 (which might indicate SQL error)
        assert!(
            response.status() == StatusCode::BAD_REQUEST || 
            response.status() == StatusCode::UNAUTHORIZED,
            "Potential SQL injection vulnerability with payload: {}", payload
        );
        
        // Try injection in search
        let search_response = client
            .get(format!("{}/api/search", API_BASE_URL))
            .query(&[("q", payload)])
            .send()
            .await
            .expect("Failed to send request");
        
        assert_ne!(
            search_response.status(),
            StatusCode::INTERNAL_SERVER_ERROR,
            "Potential SQL injection in search with payload: {}", payload
        );
    }
}

#[tokio::test]
async fn test_xss_protection() {
    let client = Client::new();
    let student = create_test_student(&client).await;
    
    // XSS payloads
    let xss_payloads = vec![
        "<script>alert('XSS')</script>",
        "<img src=x onerror=alert('XSS')>",
        "javascript:alert('XSS')",
        "<svg onload=alert('XSS')>",
        "<iframe src=javascript:alert('XSS')>",
        "';alert('XSS');//",
        "<body onload=alert('XSS')>",
    ];
    
    for payload in xss_payloads {
        // Try to contribute word with XSS
        let response = client
            .post(format!("{}/api/words/contribute", API_BASE_URL))
            .bearer_auth(&student.token)
            .json(&json!({
                "traditional": payload,
                "simplified": payload,
                "english": [payload],
                "notes": payload
            }))
            .send()
            .await
            .expect("Failed to send request");
        
        if response.status() == StatusCode::OK {
            // Retrieve the word to check if it's properly escaped
            let word_response = client
                .get(format!("{}/api/words/latest", API_BASE_URL))
                .bearer_auth(&student.token)
                .send()
                .await
                .expect("Failed to get word");
            
            let body = word_response.text().await.unwrap();
            
            // Check that script tags are escaped
            assert!(
                !body.contains("<script>") && !body.contains("</script>"),
                "XSS payload not properly escaped: {}", payload
            );
            assert!(
                !body.contains("javascript:"),
                "JavaScript protocol not filtered: {}", payload
            );
        }
    }
}

#[tokio::test]
async fn test_authentication_bypass_attempts() {
    let client = Client::new();
    
    // Try to access protected endpoints without auth
    let protected_endpoints = vec![
        "/api/session/next",
        "/api/progress",
        "/api/garden/state",
        "/api/contributions/pending",
        "/api/settings/profile",
    ];
    
    for endpoint in protected_endpoints {
        let response = client
            .get(format!("{}{}", API_BASE_URL, endpoint))
            .send()
            .await
            .expect("Failed to send request");
        
        assert_eq!(
            response.status(),
            StatusCode::UNAUTHORIZED,
            "Endpoint {} accessible without authentication", endpoint
        );
    }
    
    // Try with invalid tokens
    let invalid_tokens = vec![
        "invalid-token",
        "Bearer invalid",
        "",
        "null",
        "undefined",
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.invalid.signature",
    ];
    
    for token in invalid_tokens {
        let response = client
            .get(format!("{}/api/session/next", API_BASE_URL))
            .header("Authorization", format!("Bearer {}", token))
            .send()
            .await
            .expect("Failed to send request");
        
        assert_eq!(
            response.status(),
            StatusCode::UNAUTHORIZED,
            "Invalid token accepted: {}", token
        );
    }
}

#[tokio::test]
async fn test_jwt_token_security() {
    let client = Client::new();
    let student = create_test_student(&client).await;
    
    // Decode JWT to check claims (in real test would verify signature)
    let token_parts: Vec<&str> = student.token.split('.').collect();
    assert_eq!(token_parts.len(), 3, "Invalid JWT format");
    
    // Try to use expired token (mock)
    let expired_token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyMTIzIiwiZXhwIjoxMDAwMDAwMDAwfQ.signature";
    
    let response = client
        .get(format!("{}/api/session/next", API_BASE_URL))
        .bearer_auth(expired_token)
        .send()
        .await
        .expect("Failed to send request");
    
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    
    // Try token manipulation (change user ID in payload)
    // This would require actual JWT manipulation in a real test
}

#[tokio::test]
async fn test_rate_limiting_enforcement() {
    let client = Client::new();
    
    // Test trial user rate limit (10 req/min)
    let trial = start_trial(&client).await;
    
    let mut blocked_count = 0;
    for i in 0..15 {
        let response = client
            .get(format!("{}/api/session/next", API_BASE_URL))
            .bearer_auth(&trial.token)
            .send()
            .await
            .expect("Failed to send request");
        
        if response.status() == StatusCode::TOO_MANY_REQUESTS {
            blocked_count += 1;
            
            // Check rate limit headers
            assert!(response.headers().contains_key("X-RateLimit-Limit"));
            assert!(response.headers().contains_key("X-RateLimit-Remaining"));
            assert!(response.headers().contains_key("X-RateLimit-Reset"));
        }
    }
    
    assert!(blocked_count > 0, "Rate limiting not enforced for trial users");
}

#[tokio::test]
async fn test_password_security_requirements() {
    let client = Client::new();
    
    // Weak passwords that should be rejected
    let weak_passwords = vec![
        "123456",
        "password",
        "12345678",
        "qwerty",
        "abc123",
        "Password",  // No special char
        "Pass123",   // Too short
        "password123!", // Common password
    ];
    
    for password in weak_passwords {
        let response = client
            .post(format!("{}/auth/register", API_BASE_URL))
            .json(&json!({
                "email": format!("test_{}@example.com", Uuid::new_v4()),
                "password": password,
                "source_languages": ["en"],
                "subscription_tier": "starter"
            }))
            .send()
            .await
            .expect("Failed to send request");
        
        assert_eq!(
            response.status(),
            StatusCode::BAD_REQUEST,
            "Weak password accepted: {}", password
        );
        
        let body: serde_json::Value = response.json().await.unwrap();
        assert!(
            body["error"].as_str().unwrap_or("").contains("password"),
            "No password strength error for: {}", password
        );
    }
}

#[tokio::test]
async fn test_file_upload_security() {
    let client = Client::new();
    let student = create_test_student(&client).await;
    let invitation = create_invitation(&client, &student.token).await;
    
    // Malicious file upload attempts
    let malicious_files = vec![
        ("../../etc/passwd", "text/plain"),
        ("malware.exe", "application/x-msdownload"),
        ("script.php", "application/x-php"),
        ("shell.jsp", "application/x-jsp"),
        ("xss.html", "text/html"),
        ("xxe.xml", "application/xml"),
    ];
    
    for (filename, content_type) in malicious_files {
        let response = client
            .post(format!("{}/api/observe/contribute/photo/{}", API_BASE_URL, invitation.code))
            .header("Content-Type", content_type)
            .json(&json!({
                "filename": filename,
                "image_base64": "bWFsaWNpb3VzIGNvbnRlbnQ=",
                "context": "test"
            }))
            .send()
            .await
            .expect("Failed to send request");
        
        assert!(
            response.status() == StatusCode::BAD_REQUEST || 
            response.status() == StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "Potentially dangerous file accepted: {}", filename
        );
    }
    
    // Test file size limits
    let large_file = "A".repeat(50 * 1024 * 1024); // 50MB
    let response = client
        .post(format!("{}/api/observe/contribute/photo/{}", API_BASE_URL, invitation.code))
        .json(&json!({
            "image_base64": base64::encode(&large_file),
            "context": "large file test"
        }))
        .send()
        .await
        .expect("Failed to send request");
    
    assert_eq!(
        response.status(),
        StatusCode::PAYLOAD_TOO_LARGE,
        "Large file upload not rejected"
    );
}

#[tokio::test]
async fn test_csrf_protection() {
    let client = Client::new();
    let student = create_test_student(&client).await;
    
    // Try to make state-changing request without CSRF token
    let response = client
        .post(format!("{}/api/settings/delete-account", API_BASE_URL))
        .bearer_auth(&student.token)
        .send()
        .await
        .expect("Failed to send request");
    
    // Should require CSRF token for destructive operations
    if response.status() == StatusCode::FORBIDDEN {
        let body: serde_json::Value = response.json().await.unwrap();
        assert!(
            body["error"].as_str().unwrap_or("").contains("CSRF") ||
            body["error"].as_str().unwrap_or("").contains("token"),
            "CSRF protection not properly implemented"
        );
    }
    
    // Test with wrong origin header
    let response = client
        .post(format!("{}/api/contributions/approve", API_BASE_URL))
        .bearer_auth(&student.token)
        .header("Origin", "https://evil-site.com")
        .json(&json!({ "contribution_id": "test-123" }))
        .send()
        .await
        .expect("Failed to send request");
    
    assert_ne!(
        response.status(),
        StatusCode::OK,
        "Cross-origin request incorrectly allowed"
    );
}

#[tokio::test]
async fn test_privilege_escalation_prevention() {
    let client = Client::new();
    
    // Create regular user
    let student = create_test_student(&client).await;
    
    // Try to access admin endpoints
    let admin_endpoints = vec![
        ("/admin/users", "GET"),
        ("/admin/settings", "POST"),
        ("/admin/analytics", "GET"),
        ("/admin/system/restart", "POST"),
    ];
    
    for (endpoint, method) in admin_endpoints {
        let request = match method {
            "GET" => client.get(format!("{}{}", API_BASE_URL, endpoint)),
            "POST" => client.post(format!("{}{}", API_BASE_URL, endpoint)),
            _ => continue,
        };
        
        let response = request
            .bearer_auth(&student.token)
            .send()
            .await
            .expect("Failed to send request");
        
        assert!(
            response.status() == StatusCode::FORBIDDEN || 
            response.status() == StatusCode::NOT_FOUND,
            "Admin endpoint {} accessible to regular user", endpoint
        );
    }
    
    // Try to modify another user's data
    let other_student = create_test_student(&client).await;
    
    let response = client
        .put(format!("{}/api/users/{}/settings", API_BASE_URL, other_student.id))
        .bearer_auth(&student.token)
        .json(&json!({ "email": "hacked@example.com" }))
        .send()
        .await
        .expect("Failed to send request");
    
    assert_eq!(
        response.status(),
        StatusCode::FORBIDDEN,
        "User able to modify another user's data"
    );
}

#[tokio::test]
async fn test_api_versioning_security() {
    let client = Client::new();
    
    // Try to access deprecated/old API versions
    let old_versions = vec![
        "/v0/api/session",
        "/api/v0.1/login",
        "/legacy/api/auth",
        "/old/api/data",
    ];
    
    for endpoint in old_versions {
        let response = client
            .get(format!("{}{}", API_BASE_URL, endpoint))
            .send()
            .await
            .expect("Failed to send request");
        
        assert!(
            response.status() == StatusCode::NOT_FOUND ||
            response.status() == StatusCode::GONE,
            "Old API version still accessible: {}", endpoint
        );
    }
}

#[tokio::test]
async fn test_information_disclosure_prevention() {
    let client = Client::new();
    
    // Test error messages don't leak sensitive info
    let response = client
        .post(format!("{}/auth/login", API_BASE_URL))
        .json(&json!({
            "email": "nonexistent@example.com",
            "password": "wrongpassword"
        }))
        .send()
        .await
        .expect("Failed to send request");
    
    let body: serde_json::Value = response.json().await.unwrap();
    let error_msg = body["error"].as_str().unwrap_or("");
    
    // Should not reveal whether email exists
    assert!(
        !error_msg.contains("email not found") && 
        !error_msg.contains("user does not exist"),
        "Error message reveals user existence"
    );
    
    // Test debug endpoints are disabled
    let debug_endpoints = vec![
        "/debug/vars",
        "/debug/pprof",
        "/.env",
        "/config.json",
        "/swagger.json",
    ];
    
    for endpoint in debug_endpoints {
        let response = client
            .get(format!("{}{}", API_BASE_URL, endpoint))
            .send()
            .await
            .expect("Failed to send request");
        
        assert!(
            response.status() == StatusCode::NOT_FOUND ||
            response.status() == StatusCode::FORBIDDEN,
            "Debug endpoint exposed: {}", endpoint
        );
    }
}

#[tokio::test]
async fn test_input_validation_boundaries() {
    let client = Client::new();
    let student = create_test_student(&client).await;
    
    // Test various boundary conditions
    
    // Very long strings
    let long_string = "A".repeat(10000);
    let response = client
        .post(format!("{}/api/words/contribute", API_BASE_URL))
        .bearer_auth(&student.token)
        .json(&json!({
            "traditional": &long_string,
            "simplified": "测试",
            "english": ["test"],
        }))
        .send()
        .await
        .expect("Failed to send request");
    
    assert_eq!(
        response.status(),
        StatusCode::BAD_REQUEST,
        "Very long input not rejected"
    );
    
    // Unicode and special characters
    let unicode_tests = vec![
        "\u{0000}null\u{0000}",  // Null bytes
        "test\r\ninjection",      // CRLF injection
        "\u{202E}reversed",       // Right-to-left override
        "test\t\t\ttabs",         // Tab characters
        "emoji🔥test💀",          // Emojis
    ];
    
    for test_input in unicode_tests {
        let response = client
            .post(format!("{}/api/words/contribute", API_BASE_URL))
            .bearer_auth(&student.token)
            .json(&json!({
                "traditional": test_input,
                "simplified": "测试",
                "english": ["test"],
            }))
            .send()
            .await
            .expect("Failed to send request");
        
        // Should either sanitize or reject
        if response.status() == StatusCode::OK {
            // Check that dangerous characters are sanitized
            let body: serde_json::Value = response.json().await.unwrap();
            let saved_text = body["traditional"].as_str().unwrap_or("");
            assert!(!saved_text.contains('\u{0000}'), "Null bytes not sanitized");
            assert!(!saved_text.contains('\r'), "CRLF not sanitized");
        }
    }
}

#[tokio::test]
async fn test_dos_protection() {
    let client = Client::new();
    let student = create_test_student(&client).await;
    
    // Test recursive/nested payload
    let mut nested = json!({ "data": "test" });
    for _ in 0..1000 {
        nested = json!({ "nested": nested });
    }
    
    let response = client
        .post(format!("{}/api/test", API_BASE_URL))
        .bearer_auth(&student.token)
        .json(&nested)
        .timeout(Duration::from_secs(5))
        .send()
        .await;
    
    // Should reject or timeout, not crash
    assert!(
        response.is_err() || 
        response.unwrap().status() == StatusCode::BAD_REQUEST,
        "Deep nested JSON not handled properly"
    );
    
    // Test large array
    let large_array = vec!["test"; 100000];
    let response = client
        .post(format!("{}/api/words/batch", API_BASE_URL))
        .bearer_auth(&student.token)
        .json(&json!({ "words": large_array }))
        .timeout(Duration::from_secs(5))
        .send()
        .await;
    
    assert!(
        response.is_err() || 
        response.unwrap().status() == StatusCode::PAYLOAD_TOO_LARGE,
        "Large array not rejected"
    );
}

#[tokio::test]
async fn test_timing_attack_resistance() {
    let client = Client::new();
    
    // Test login timing doesn't reveal user existence
    let mut valid_user_times = vec![];
    let mut invalid_user_times = vec![];
    
    // Create a valid user
    let valid_email = format!("valid_{}@example.com", Uuid::new_v4());
    client
        .post(format!("{}/auth/register", API_BASE_URL))
        .json(&json!({
            "email": &valid_email,
            "password": "ValidPass123!",
            "source_languages": ["en"],
            "subscription_tier": "starter"
        }))
        .send()
        .await
        .expect("Failed to register");
    
    // Measure login times for valid user (wrong password)
    for _ in 0..10 {
        let start = std::time::Instant::now();
        client
            .post(format!("{}/auth/login", API_BASE_URL))
            .json(&json!({
                "email": &valid_email,
                "password": "WrongPass123!"
            }))
            .send()
            .await
            .expect("Failed to send request");
        valid_user_times.push(start.elapsed().as_millis());
    }
    
    // Measure login times for invalid user
    for i in 0..10 {
        let start = std::time::Instant::now();
        client
            .post(format!("{}/auth/login", API_BASE_URL))
            .json(&json!({
                "email": format!("invalid_{}@example.com", i),
                "password": "WrongPass123!"
            }))
            .send()
            .await
            .expect("Failed to send request");
        invalid_user_times.push(start.elapsed().as_millis());
    }
    
    // Calculate average times
    let valid_avg: u128 = valid_user_times.iter().sum::<u128>() / valid_user_times.len() as u128;
    let invalid_avg: u128 = invalid_user_times.iter().sum::<u128>() / invalid_user_times.len() as u128;
    
    // Times should be similar (within 50ms) to prevent timing attacks
    assert!(
        (valid_avg as i128 - invalid_avg as i128).abs() < 50,
        "Timing difference reveals user existence: valid={:?}ms, invalid={:?}ms", 
        valid_avg, invalid_avg
    );
}

// ========================================
// Helper Functions
// ========================================

async fn create_test_student(client: &Client) -> TestStudent {
    let email = format!("student_{}@test.com", Uuid::new_v4());
    let response = client
        .post(format!("{}/auth/register", API_BASE_URL))
        .json(&json!({
            "email": email,
            "password": "SecurePass123!@#",
            "source_languages": ["en"],
            "subscription_tier": "starter"
        }))
        .send()
        .await
        .expect("Failed to create student");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    TestStudent {
        id: data["user_id"].as_str().unwrap().to_string(),
        email,
        token: data["access_token"].as_str().unwrap().to_string(),
    }
}

async fn start_trial(client: &Client) -> TestTrial {
    let device_id = format!("device_{}", Uuid::new_v4());
    let response = client
        .post(format!("{}/auth/trial/start", API_BASE_URL))
        .json(&json!({
            "device_id": device_id,
            "source_languages": ["en"]
        }))
        .send()
        .await
        .expect("Failed to start trial");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    TestTrial {
        trial_id: data["trial_id"].as_str().unwrap().to_string(),
        token: data["access_token"].as_str().unwrap().to_string(),
    }
}

async fn create_invitation(client: &Client, token: &str) -> TestInvitation {
    let response = client
        .post(format!("{}/api/invite/create", API_BASE_URL))
        .bearer_auth(token)
        .json(&json!({
            "role": "teacher",
            "permissions": ["upload_photos"],
            "expires_in_hours": 24
        }))
        .send()
        .await
        .expect("Failed to create invitation");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    TestInvitation {
        code: data["invitation_code"].as_str().unwrap().to_string(),
    }
}

#[derive(Debug)]
struct TestStudent {
    id: String,
    email: String,
    token: String,
}

#[derive(Debug)]
struct TestTrial {
    trial_id: String,
    token: String,
}

#[derive(Debug)]
struct TestInvitation {
    code: String,
}