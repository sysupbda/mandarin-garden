use reqwest::{Client, StatusCode};
use serde_json::json;
use std::time::Duration;
use tokio;

const API_BASE_URL: &str = "http://localhost:8080";

#[tokio::test]
async fn test_health_check() {
    let client = Client::new();
    let response = client
        .get(format!("{}/health", API_BASE_URL))
        .send()
        .await
        .expect("Failed to send health check request");
    
    assert_eq!(response.status(), StatusCode::OK);
    
    let body: serde_json::Value = response.json().await.expect("Failed to parse response");
    assert!(body.get("redis").is_some());
}

#[tokio::test]
async fn test_trial_user_journey() {
    let client = Client::new();
    
    // 1. Start trial
    let trial_response = client
        .post(format!("{}/auth/trial/start", API_BASE_URL))
        .json(&json!({
            "device_id": "test-device-001",
            "source_languages": ["en", "fr"]
        }))
        .send()
        .await
        .expect("Failed to start trial");
    
    assert_eq!(trial_response.status(), StatusCode::OK);
    
    let trial_data: serde_json::Value = trial_response.json().await.expect("Failed to parse trial response");
    let trial_id = trial_data["trial_id"].as_str().expect("Missing trial_id");
    let access_token = trial_data["access_token"].as_str().expect("Missing access_token");
    
    // 2. Practice with trial token
    let session_response = client
        .get(format!("{}/api/session/next", API_BASE_URL))
        .bearer_auth(access_token)
        .send()
        .await
        .expect("Failed to get session");
    
    assert_eq!(session_response.status(), StatusCode::OK);
    
    // 3. Convert trial to registered user
    let convert_response = client
        .post(format!("{}/auth/trial/convert", API_BASE_URL))
        .json(&json!({
            "trial_id": trial_id,
            "email": "test@example.com",
            "password": "Test123!@#",
            "subscription_tier": "starter"
        }))
        .send()
        .await
        .expect("Failed to convert trial");
    
    assert_eq!(convert_response.status(), StatusCode::OK);
    
    let user_data: serde_json::Value = convert_response.json().await.expect("Failed to parse user data");
    assert!(user_data["user_id"].is_string());
    assert!(user_data["access_token"].is_string());
}

#[tokio::test]
async fn test_rate_limiting() {
    let client = Client::new();
    
    // Get trial token
    let trial_response = client
        .post(format!("{}/auth/trial/start", API_BASE_URL))
        .json(&json!({
            "device_id": "rate-limit-test",
            "source_languages": ["en"]
        }))
        .send()
        .await
        .expect("Failed to start trial");
    
    let trial_data: serde_json::Value = trial_response.json().await.expect("Failed to parse trial response");
    let access_token = trial_data["access_token"].as_str().expect("Missing access_token");
    
    // Make multiple requests to trigger rate limit (trial = 10 req/min)
    let mut responses = Vec::new();
    for _ in 0..15 {
        let response = client
            .get(format!("{}/api/session/next", API_BASE_URL))
            .bearer_auth(access_token)
            .send()
            .await
            .expect("Failed to send request");
        
        responses.push(response.status());
    }
    
    // Should have some rate limited responses
    let rate_limited = responses.iter().filter(|&&status| status == StatusCode::TOO_MANY_REQUESTS).count();
    assert!(rate_limited > 0, "Rate limiting not working");
}

#[tokio::test]
async fn test_cache_functionality() {
    let client = Client::new();
    
    // Login to get token
    let login_response = client
        .post(format!("{}/auth/login", API_BASE_URL))
        .json(&json!({
            "email": "test@example.com",
            "password": "Test123!@#"
        }))
        .send()
        .await;
    
    if let Ok(response) = login_response {
        if response.status() == StatusCode::OK {
            let data: serde_json::Value = response.json().await.expect("Failed to parse response");
            let token = data["access_token"].as_str().expect("Missing token");
            
            // First request (cache miss)
            let start = std::time::Instant::now();
            let _response1 = client
                .get(format!("{}/api/garden/state", API_BASE_URL))
                .bearer_auth(token)
                .send()
                .await
                .expect("Failed to send request");
            let duration1 = start.elapsed();
            
            // Second request (cache hit, should be faster)
            let start = std::time::Instant::now();
            let _response2 = client
                .get(format!("{}/api/garden/state", API_BASE_URL))
                .bearer_auth(token)
                .send()
                .await
                .expect("Failed to send request");
            let duration2 = start.elapsed();
            
            // Cache hit should be faster
            assert!(duration2 < duration1, "Cache not improving performance");
        }
    }
}

#[tokio::test]
async fn test_websocket_connection() {
    use tokio_tungstenite::{connect_async, tungstenite::Message};
    
    let url = "ws://localhost:8080/ws";
    let (ws_stream, _) = connect_async(url).await.expect("Failed to connect to WebSocket");
    
    let (mut write, mut read) = ws_stream.split();
    use futures::{SinkExt, StreamExt};
    
    // Send a test message
    write.send(Message::Text("test".to_string())).await.expect("Failed to send message");
    
    // Should receive a response or close gracefully
    if let Some(msg) = read.next().await {
        match msg {
            Ok(Message::Text(text)) => println!("Received: {}", text),
            Ok(Message::Close(_)) => println!("Connection closed"),
            _ => {}
        }
    }
}

#[tokio::test]
async fn test_service_discovery() {
    let client = Client::new();
    
    // Health check should report all services
    let response = client
        .get(format!("{}/health", API_BASE_URL))
        .send()
        .await
        .expect("Failed to send health check request");
    
    let body: serde_json::Value = response.json().await.expect("Failed to parse response");
    
    // Check that all services are reported
    assert!(body.get("auth").is_some(), "Auth service not found");
    assert!(body.get("scheduling").is_some(), "Scheduling service not found");
    assert!(body.get("progress").is_some(), "Progress service not found");
    assert!(body.get("llm").is_some(), "LLM proxy not found");
    assert!(body.get("redis").is_some(), "Redis not found");
}

#[tokio::test]
async fn test_pronunciation_analysis_flow() {
    let client = Client::new();
    
    // Get auth token (assuming user exists)
    // In real test, would create user first
    
    // Simulate audio data (base64 encoded)
    let audio_base64 = "UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA="; // Minimal WAV header
    
    let response = client
        .post(format!("{}/api/pronunciation/analyze", API_BASE_URL))
        .bearer_auth("test-token")
        .json(&json!({
            "audio_base64": audio_base64,
            "word_id": "word_001",
            "expected_pronunciation": "ni hao"
        }))
        .send()
        .await;
    
    // Should either succeed or return auth error
    if let Ok(resp) = response {
        assert!(
            resp.status() == StatusCode::OK || resp.status() == StatusCode::UNAUTHORIZED,
            "Unexpected status: {:?}", resp.status()
        );
    }
}

#[tokio::test]
async fn test_session_scheduling() {
    let client = Client::new();
    
    // This would test the spaced repetition scheduling
    // In a real scenario, would need authenticated user
    
    let response = client
        .get(format!("{}/api/session/next", API_BASE_URL))
        .bearer_auth("test-token")
        .query(&[("force_new", "true")])
        .send()
        .await;
    
    if let Ok(resp) = response {
        if resp.status() == StatusCode::OK {
            let body: serde_json::Value = resp.json().await.expect("Failed to parse response");
            assert!(body.get("session").is_some());
            assert!(body.get("daily_progress").is_some());
        }
    }
}

#[tokio::test]
async fn test_metrics_endpoint() {
    let client = Client::new();
    
    let response = client
        .get(format!("{}/metrics", API_BASE_URL))
        .send()
        .await
        .expect("Failed to get metrics");
    
    assert_eq!(response.status(), StatusCode::OK);
    
    let body = response.text().await.expect("Failed to read metrics");
    
    // Check for expected metrics
    assert!(body.contains("api_gateway_requests_total"));
    assert!(body.contains("api_gateway_request_duration_seconds"));
    assert!(body.contains("api_gateway_active_connections"));
}