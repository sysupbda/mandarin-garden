use reqwest::{Client, StatusCode};
use serde_json::json;
use std::time::Duration;
use tokio;
use uuid::Uuid;

const API_BASE_URL: &str = "http://localhost:8080";

// ========================================
// Complete User Journey E2E Tests
// ========================================

#[tokio::test]
async fn test_new_student_complete_journey() {
    let client = Client::new();
    
    // Journey: Trial → Learn → Register → Invite Teacher → Review Contributions
    
    // Step 1: Start as trial user
    let device_id = format!("device_{}", Uuid::new_v4());
    let trial_response = client
        .post(format!("{}/auth/trial/start", API_BASE_URL))
        .json(&json!({
            "device_id": device_id,
            "source_languages": ["en", "fr"]
        }))
        .send()
        .await
        .expect("Failed to start trial");
    
    assert_eq!(trial_response.status(), StatusCode::OK);
    let trial_data: serde_json::Value = trial_response.json().await.unwrap();
    let trial_token = trial_data["access_token"].as_str().unwrap();
    
    // Step 2: Complete first learning session
    let session = get_learning_session(&client, trial_token).await;
    assert!(session.words.len() > 0);
    
    // Practice pronunciation
    for word in &session.words[..2] {
        submit_pronunciation(&client, trial_token, &word.id, 0.85).await;
    }
    
    // Step 3: Convert to registered user
    let email = format!("student_{}@test.com", Uuid::new_v4());
    let conversion = convert_trial(&client, &trial_data["trial_id"].as_str().unwrap(), &email).await;
    let student_token = conversion.token;
    
    // Step 4: Create teacher invitation
    let invitation = create_invitation(
        &client,
        &student_token,
        "teacher",
        vec!["view_progress", "contribute_words", "upload_photos"],
    ).await;
    
    // Step 5: Teacher contributes words
    let contributions = vec![
        contribute_word(&client, &invitation.code, "早安", "good morning").await,
        contribute_word(&client, &invitation.code, "謝謝", "thank you").await,
    ];
    
    // Step 6: Student reviews and approves
    let pending = get_pending_contributions(&client, &student_token).await;
    assert_eq!(pending.len(), 2);
    
    for contrib in pending {
        approve_contribution(&client, &student_token, &contrib.id).await;
    }
    
    // Step 7: Verify learning progress updated
    let progress = get_learning_progress(&client, &student_token).await;
    assert!(progress.total_words >= 2);
    
    // Step 8: Check 3D visualization data
    let garden = get_garden_state(&client, &student_token).await;
    assert!(garden.tree_height > 0.0);
}

#[tokio::test]
async fn test_adhd_optimized_learning_flow() {
    let client = Client::new();
    let student = create_test_student(&client).await;
    
    // Test ADHD-optimized features
    
    // 1. Short sessions (5-15 minutes)
    let session = get_learning_session(&client, &student.token).await;
    assert!(session.estimated_duration_minutes <= 15);
    assert!(session.estimated_duration_minutes >= 5);
    
    // 2. Frequent breaks
    for i in 0..3 {
        let session = get_learning_session(&client, &student.token).await;
        
        // Complete session
        for word in &session.words {
            submit_pronunciation(&client, &student.token, &word.id, 0.75 + (i as f32 * 0.05)).await;
        }
        
        // Check for break recommendation
        let next_session = get_learning_session(&client, &student.token).await;
        if i == 2 {
            assert!(next_session.recommended_break_minutes.is_some());
        }
    }
    
    // 3. Gamification rewards
    let achievements = get_achievements(&client, &student.token).await;
    assert!(achievements.len() > 0);
    
    // 4. Visual progress (3D tree)
    let garden = get_garden_state(&client, &student.token).await;
    assert!(garden.tree_height > 0.0);
    assert!(garden.flowers.len() > 0);
}

#[tokio::test]
async fn test_voice_controlled_game_journey() {
    let client = Client::new();
    let student = create_test_student(&client).await;
    
    // Test voice-controlled game flow
    
    // 1. Start Voice Snake game
    let game = start_voice_game(&client, &student.token, "snake").await;
    assert_eq!(game.game_type, "snake");
    assert!(game.session_id.len() > 0);
    
    // 2. Submit voice commands
    let movements = vec![
        ("上", 0.92, "up"),
        ("右", 0.88, "right"),
        ("下", 0.95, "down"),
        ("左", 0.79, "left"),
    ];
    
    for (word, accuracy, direction) in movements {
        let result = submit_voice_command(
            &client,
            &student.token,
            &game.session_id,
            word,
            accuracy,
        ).await;
        
        // Verify movement based on accuracy
        // 0-60%: no move, 60-80%: slow, 80-95%: normal, 95%+: boost
        match accuracy {
            a if a < 0.6 => assert_eq!(result.movement_speed, 0.0),
            a if a < 0.8 => assert!(result.movement_speed > 0.0 && result.movement_speed < 1.0),
            a if a < 0.95 => assert_eq!(result.movement_speed, 1.0),
            _ => assert!(result.movement_speed > 1.0),
        }
        
        assert_eq!(result.direction, direction);
    }
    
    // 3. End game and check score
    let score = end_voice_game(&client, &student.token, &game.session_id).await;
    assert!(score.words_practiced > 0);
    assert!(score.accuracy_average > 0.0);
    
    // 4. Verify progress integration
    let progress = get_learning_progress(&client, &student.token).await;
    assert!(progress.game_words_learned > 0);
}

#[tokio::test]
async fn test_multi_language_learning_path() {
    let client = Client::new();
    
    // Create student with multiple source languages
    let student = create_student_with_languages(
        &client,
        vec!["en", "fr", "de", "fa"],
    ).await;
    
    // 1. Get personalized content
    let session = get_learning_session(&client, &student.token).await;
    
    // Verify multi-language support
    for word in &session.words {
        assert!(word.translations.contains_key("en"));
        assert!(word.translations.contains_key("fr"));
        // German and Persian may not always be available
    }
    
    // 2. Test language preference switching
    set_primary_language(&client, &student.token, "fr").await;
    let french_session = get_learning_session(&client, &student.token).await;
    assert_eq!(french_session.primary_language, "fr");
    
    // 3. Test cross-language mnemonics
    let mnemonics = get_mnemonics(&client, &student.token, "你好").await;
    assert!(mnemonics.len() > 0);
    assert!(mnemonics.iter().any(|m| m.language == "en"));
    assert!(mnemonics.iter().any(|m| m.language == "fr"));
}

#[tokio::test]
async fn test_offline_to_online_sync() {
    let client = Client::new();
    let student = create_test_student(&client).await;
    
    // 1. Simulate offline actions (stored locally)
    let offline_actions = vec![
        json!({
            "type": "pronunciation_practice",
            "word_id": "word_001",
            "accuracy": 0.87,
            "timestamp": "2024-01-15T10:30:00Z"
        }),
        json!({
            "type": "game_session",
            "game_type": "voice_snake",
            "score": 150,
            "duration_seconds": 300,
            "timestamp": "2024-01-15T10:35:00Z"
        }),
    ];
    
    // 2. Sync offline actions
    let sync_response = client
        .post(format!("{}/api/sync/offline", API_BASE_URL))
        .bearer_auth(&student.token)
        .json(&json!({
            "actions": offline_actions,
            "device_id": "test-device-001"
        }))
        .send()
        .await
        .expect("Failed to sync");
    
    assert_eq!(sync_response.status(), StatusCode::OK);
    
    // 3. Verify data persisted
    let progress = get_learning_progress(&client, &student.token).await;
    assert!(progress.total_practice_time > 0);
}

#[tokio::test]
async fn test_contribution_quality_control() {
    let client = Client::new();
    let student = create_test_student(&client).await;
    
    // Create multiple contributors with different roles
    let teacher_invite = create_invitation(&client, &student.token, "teacher", vec!["contribute_words"]).await;
    let friend_invite = create_invitation(&client, &student.token, "friend", vec!["contribute_words"]).await;
    let tutor_invite = create_invitation(&client, &student.token, "tutor", vec!["contribute_words"]).await;
    
    // Submit contributions with varying quality
    let good_contribution = contribute_word(&client, &teacher_invite.code, "漂亮", "beautiful").await;
    let duplicate_contribution = contribute_word(&client, &friend_invite.code, "漂亮", "pretty").await;
    let poor_contribution = contribute_word(&client, &tutor_invite.code, "xyz", "gibberish").await;
    
    // Student reviews
    approve_contribution(&client, &student.token, &good_contribution.id).await;
    
    // Duplicate should be auto-flagged
    let pending = get_pending_contributions(&client, &student.token).await;
    let duplicate = pending.iter().find(|c| c.id == duplicate_contribution.id).unwrap();
    assert!(duplicate.flags.contains(&"possible_duplicate".to_string()));
    
    // Reject poor quality
    reject_contribution(&client, &student.token, &poor_contribution.id, "Not a real word").await;
    
    // Verify only good contribution in learning queue
    let session = get_learning_session(&client, &student.token).await;
    assert!(session.words.iter().any(|w| w.traditional == "漂亮"));
    assert!(!session.words.iter().any(|w| w.traditional == "xyz"));
}

#[tokio::test]
async fn test_progress_visualization_updates() {
    let client = Client::new();
    let student = create_test_student(&client).await;
    
    // Initial garden state
    let initial_garden = get_garden_state(&client, &student.token).await;
    let initial_height = initial_garden.tree_height;
    let initial_flowers = initial_garden.flowers.len();
    
    // Complete learning activities
    for _ in 0..5 {
        let session = get_learning_session(&client, &student.token).await;
        for word in &session.words[..2] {
            submit_pronunciation(&client, &student.token, &word.id, 0.90).await;
        }
    }
    
    // Check garden growth
    let updated_garden = get_garden_state(&client, &student.token).await;
    assert!(updated_garden.tree_height > initial_height);
    assert!(updated_garden.flowers.len() > initial_flowers);
    
    // Verify particle effects for achievements
    let particles = get_active_particles(&client, &student.token).await;
    assert!(particles.len() > 0);
    
    // Check milestone celebrations
    let milestones = get_milestones(&client, &student.token).await;
    assert!(milestones.iter().any(|m| m.completed));
}

#[tokio::test]
async fn test_taiwan_pronunciation_specifics() {
    let client = Client::new();
    let student = create_test_student(&client).await;
    
    // Test Taiwan-specific pronunciation rules
    let test_words = vec![
        ("知道", "zhī dào", "zī dào"),  // zh → z
        ("是", "shì", "sì"),           // sh → s
        ("吃飯", "chī fàn", "cī fàn"),  // ch → c
        ("兒子", "ér zi", "é zi"),      // erhua reduction
    ];
    
    for (traditional, mainland, taiwan) in test_words {
        // Get pronunciation guide
        let guide = get_pronunciation_guide(&client, &student.token, traditional).await;
        
        // Verify Taiwan accent is primary
        assert_eq!(guide.primary_pronunciation, taiwan);
        assert!(guide.alternative_pronunciations.contains(&mainland.to_string()));
        
        // Submit Taiwan pronunciation (should be accepted)
        let result = submit_pronunciation_with_audio(
            &client,
            &student.token,
            traditional,
            taiwan,
        ).await;
        assert!(result.accuracy > 0.8);
        
        // Mainland pronunciation should also be accepted but noted
        let mainland_result = submit_pronunciation_with_audio(
            &client,
            &student.token,
            traditional,
            mainland,
        ).await;
        assert!(mainland_result.accepted);
        assert!(mainland_result.notes.contains(&"Mainland variant detected".to_string()));
    }
}

#[tokio::test]
async fn test_rate_limiting_per_tier() {
    let client = Client::new();
    
    // Test different subscription tiers
    let tiers = vec![
        ("trial", 10),     // 10 req/min
        ("starter", 30),   // 30 req/min
        ("premium", 100),  // 100 req/min
    ];
    
    for (tier, limit) in tiers {
        let student = create_student_with_tier(&client, tier).await;
        
        let mut success_count = 0;
        let mut rate_limited_count = 0;
        
        // Make requests up to limit + 5
        for _ in 0..(limit + 5) {
            let response = client
                .get(format!("{}/api/session/next", API_BASE_URL))
                .bearer_auth(&student.token)
                .send()
                .await
                .expect("Failed to send request");
            
            if response.status() == StatusCode::OK {
                success_count += 1;
            } else if response.status() == StatusCode::TOO_MANY_REQUESTS {
                rate_limited_count += 1;
            }
        }
        
        // Should hit rate limit
        assert!(rate_limited_count > 0, "Rate limit not enforced for tier {}", tier);
        assert!(success_count <= limit, "Too many successful requests for tier {}", tier);
    }
}

#[tokio::test]
async fn test_cross_device_synchronization() {
    let client = Client::new();
    let student = create_test_student(&client).await;
    
    // Device 1: Learn some words
    let device1_session = client
        .post(format!("{}/api/device/register", API_BASE_URL))
        .bearer_auth(&student.token)
        .json(&json!({
            "device_id": "ipad-001",
            "device_type": "iPad Pro",
            "os_version": "iPadOS 18.6"
        }))
        .send()
        .await
        .expect("Failed to register device");
    
    // Practice on device 1
    let session = get_learning_session(&client, &student.token).await;
    for word in &session.words[..3] {
        submit_pronunciation(&client, &student.token, &word.id, 0.85).await;
    }
    
    // Device 2: Should see same progress
    let device2_session = client
        .post(format!("{}/api/device/register", API_BASE_URL))
        .bearer_auth(&student.token)
        .json(&json!({
            "device_id": "iphone-001",
            "device_type": "iPhone",
            "os_version": "iOS 18.6"
        }))
        .send()
        .await
        .expect("Failed to register device");
    
    // Get progress on device 2
    let progress = get_learning_progress(&client, &student.token).await;
    assert_eq!(progress.words_practiced_today, 3);
    
    // Verify NATS sync events
    let sync_status = get_sync_status(&client, &student.token).await;
    assert!(sync_status.last_sync_time.is_some());
    assert_eq!(sync_status.synced_devices.len(), 2);
}

// ========================================
// Helper Structures and Functions
// ========================================

#[derive(Debug)]
struct Student {
    id: String,
    email: String,
    token: String,
}

#[derive(Debug)]
struct Invitation {
    code: String,
    role: String,
}

#[derive(Debug)]
struct Contribution {
    id: String,
    status: String,
    flags: Vec<String>,
}

#[derive(Debug)]
struct LearningSession {
    words: Vec<Word>,
    estimated_duration_minutes: u32,
    recommended_break_minutes: Option<u32>,
    primary_language: String,
}

#[derive(Debug)]
struct Word {
    id: String,
    traditional: String,
    simplified: String,
    translations: std::collections::HashMap<String, String>,
}

#[derive(Debug)]
struct Progress {
    total_words: u32,
    words_practiced_today: u32,
    total_practice_time: u32,
    game_words_learned: u32,
}

#[derive(Debug)]
struct Garden {
    tree_height: f32,
    flowers: Vec<Flower>,
}

#[derive(Debug)]
struct Flower {
    id: String,
    position: (f32, f32, f32),
}

#[derive(Debug)]
struct Game {
    session_id: String,
    game_type: String,
}

#[derive(Debug)]
struct VoiceResult {
    movement_speed: f32,
    direction: String,
}

#[derive(Debug)]
struct GameScore {
    words_practiced: u32,
    accuracy_average: f32,
}

#[derive(Debug)]
struct PronunciationGuide {
    primary_pronunciation: String,
    alternative_pronunciations: Vec<String>,
}

#[derive(Debug)]
struct PronunciationResult {
    accuracy: f32,
    accepted: bool,
    notes: Vec<String>,
}

#[derive(Debug)]
struct SyncStatus {
    last_sync_time: Option<String>,
    synced_devices: Vec<String>,
}

#[derive(Debug)]
struct Mnemonic {
    text: String,
    language: String,
}

#[derive(Debug)]
struct Milestone {
    name: String,
    completed: bool,
}

#[derive(Debug)]
struct ConversionResult {
    user_id: String,
    token: String,
}

async fn create_test_student(client: &Client) -> Student {
    let email = format!("test_{}@example.com", Uuid::new_v4());
    create_student_with_tier(client, "starter").await
}

async fn create_student_with_tier(client: &Client, tier: &str) -> Student {
    let email = format!("test_{}@example.com", Uuid::new_v4());
    
    let response = client
        .post(format!("{}/auth/register", API_BASE_URL))
        .json(&json!({
            "email": email,
            "password": "TestPass123!",
            "source_languages": ["en"],
            "subscription_tier": tier
        }))
        .send()
        .await
        .expect("Failed to create student");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    Student {
        id: data["user_id"].as_str().unwrap().to_string(),
        email,
        token: data["access_token"].as_str().unwrap().to_string(),
    }
}

async fn create_student_with_languages(client: &Client, languages: Vec<&str>) -> Student {
    let email = format!("test_{}@example.com", Uuid::new_v4());
    
    let response = client
        .post(format!("{}/auth/register", API_BASE_URL))
        .json(&json!({
            "email": email,
            "password": "TestPass123!",
            "source_languages": languages,
            "subscription_tier": "starter"
        }))
        .send()
        .await
        .expect("Failed to create student");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    Student {
        id: data["user_id"].as_str().unwrap().to_string(),
        email,
        token: data["access_token"].as_str().unwrap().to_string(),
    }
}

async fn convert_trial(client: &Client, trial_id: &str, email: &str) -> ConversionResult {
    let response = client
        .post(format!("{}/auth/trial/convert", API_BASE_URL))
        .json(&json!({
            "trial_id": trial_id,
            "email": email,
            "password": "TestPass123!",
            "subscription_tier": "starter"
        }))
        .send()
        .await
        .expect("Failed to convert trial");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    ConversionResult {
        user_id: data["user_id"].as_str().unwrap().to_string(),
        token: data["access_token"].as_str().unwrap().to_string(),
    }
}

async fn get_learning_session(client: &Client, token: &str) -> LearningSession {
    let response = client
        .get(format!("{}/api/session/next", API_BASE_URL))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to get session");
    
    let data: serde_json::Value = response.json().await.unwrap();
    let session_data = &data["session"];
    
    let words = session_data["words"]
        .as_array()
        .unwrap()
        .iter()
        .map(|w| Word {
            id: w["id"].as_str().unwrap().to_string(),
            traditional: w["traditional"].as_str().unwrap().to_string(),
            simplified: w["simplified"].as_str().unwrap_or("").to_string(),
            translations: serde_json::from_value(w["translations"].clone()).unwrap_or_default(),
        })
        .collect();
    
    LearningSession {
        words,
        estimated_duration_minutes: session_data["estimated_duration_minutes"].as_u64().unwrap_or(10) as u32,
        recommended_break_minutes: session_data["recommended_break_minutes"].as_u64().map(|v| v as u32),
        primary_language: session_data["primary_language"].as_str().unwrap_or("en").to_string(),
    }
}

async fn submit_pronunciation(client: &Client, token: &str, word_id: &str, accuracy: f32) {
    let response = client
        .post(format!("{}/api/pronunciation/submit", API_BASE_URL))
        .bearer_auth(token)
        .json(&json!({
            "word_id": word_id,
            "accuracy": accuracy,
            "duration_ms": 1500
        }))
        .send()
        .await
        .expect("Failed to submit pronunciation");
    
    assert_eq!(response.status(), StatusCode::OK);
}

async fn submit_pronunciation_with_audio(
    client: &Client,
    token: &str,
    word: &str,
    pronunciation: &str,
) -> PronunciationResult {
    let response = client
        .post(format!("{}/api/pronunciation/analyze", API_BASE_URL))
        .bearer_auth(token)
        .json(&json!({
            "word": word,
            "pronunciation": pronunciation,
            "audio_base64": "UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA="
        }))
        .send()
        .await
        .expect("Failed to submit pronunciation");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    PronunciationResult {
        accuracy: data["accuracy"].as_f64().unwrap() as f32,
        accepted: data["accepted"].as_bool().unwrap(),
        notes: data["notes"]
            .as_array()
            .unwrap_or(&vec![])
            .iter()
            .map(|n| n.as_str().unwrap().to_string())
            .collect(),
    }
}

async fn create_invitation(
    client: &Client,
    token: &str,
    role: &str,
    permissions: Vec<&str>,
) -> Invitation {
    let response = client
        .post(format!("{}/api/invite/create", API_BASE_URL))
        .bearer_auth(token)
        .json(&json!({
            "role": role,
            "permissions": permissions,
            "expires_in_hours": 24
        }))
        .send()
        .await
        .expect("Failed to create invitation");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    Invitation {
        code: data["invitation_code"].as_str().unwrap().to_string(),
        role: role.to_string(),
    }
}

async fn contribute_word(
    client: &Client,
    invitation_code: &str,
    traditional: &str,
    english: &str,
) -> Contribution {
    let response = client
        .post(format!("{}/api/observe/contribute/word/{}", API_BASE_URL, invitation_code))
        .json(&json!({
            "traditional": traditional,
            "simplified": traditional,
            "english": [english],
            "category": "general"
        }))
        .send()
        .await
        .expect("Failed to contribute word");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    Contribution {
        id: data["contribution_id"].as_str().unwrap().to_string(),
        status: data["status"].as_str().unwrap().to_string(),
        flags: data["flags"]
            .as_array()
            .unwrap_or(&vec![])
            .iter()
            .map(|f| f.as_str().unwrap().to_string())
            .collect(),
    }
}

async fn get_pending_contributions(client: &Client, token: &str) -> Vec<Contribution> {
    let response = client
        .get(format!("{}/api/contributions/pending", API_BASE_URL))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to get contributions");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    data.as_array()
        .unwrap()
        .iter()
        .map(|c| Contribution {
            id: c["id"].as_str().unwrap().to_string(),
            status: c["status"].as_str().unwrap().to_string(),
            flags: c["flags"]
                .as_array()
                .unwrap_or(&vec![])
                .iter()
                .map(|f| f.as_str().unwrap().to_string())
                .collect(),
        })
        .collect()
}

async fn approve_contribution(client: &Client, token: &str, contribution_id: &str) {
    let response = client
        .post(format!("{}/api/contributions/{}/approve", API_BASE_URL, contribution_id))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to approve contribution");
    
    assert_eq!(response.status(), StatusCode::OK);
}

async fn reject_contribution(client: &Client, token: &str, contribution_id: &str, reason: &str) {
    let response = client
        .post(format!("{}/api/contributions/{}/reject", API_BASE_URL, contribution_id))
        .bearer_auth(token)
        .json(&json!({ "reason": reason }))
        .send()
        .await
        .expect("Failed to reject contribution");
    
    assert_eq!(response.status(), StatusCode::OK);
}

async fn get_learning_progress(client: &Client, token: &str) -> Progress {
    let response = client
        .get(format!("{}/api/progress", API_BASE_URL))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to get progress");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    Progress {
        total_words: data["total_words"].as_u64().unwrap_or(0) as u32,
        words_practiced_today: data["words_practiced_today"].as_u64().unwrap_or(0) as u32,
        total_practice_time: data["total_practice_time_seconds"].as_u64().unwrap_or(0) as u32,
        game_words_learned: data["game_words_learned"].as_u64().unwrap_or(0) as u32,
    }
}

async fn get_garden_state(client: &Client, token: &str) -> Garden {
    let response = client
        .get(format!("{}/api/garden/state", API_BASE_URL))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to get garden");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    let flowers = data["flowers"]
        .as_array()
        .unwrap_or(&vec![])
        .iter()
        .map(|f| Flower {
            id: f["id"].as_str().unwrap().to_string(),
            position: (
                f["x"].as_f64().unwrap() as f32,
                f["y"].as_f64().unwrap() as f32,
                f["z"].as_f64().unwrap() as f32,
            ),
        })
        .collect();
    
    Garden {
        tree_height: data["tree_height"].as_f64().unwrap_or(0.0) as f32,
        flowers,
    }
}

async fn get_achievements(client: &Client, token: &str) -> Vec<String> {
    let response = client
        .get(format!("{}/api/achievements", API_BASE_URL))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to get achievements");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    data.as_array()
        .unwrap_or(&vec![])
        .iter()
        .map(|a| a["name"].as_str().unwrap().to_string())
        .collect()
}

async fn start_voice_game(client: &Client, token: &str, game_type: &str) -> Game {
    let response = client
        .post(format!("{}/api/game/start", API_BASE_URL))
        .bearer_auth(token)
        .json(&json!({ "game_type": game_type }))
        .send()
        .await
        .expect("Failed to start game");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    Game {
        session_id: data["session_id"].as_str().unwrap().to_string(),
        game_type: game_type.to_string(),
    }
}

async fn submit_voice_command(
    client: &Client,
    token: &str,
    session_id: &str,
    word: &str,
    accuracy: f32,
) -> VoiceResult {
    let response = client
        .post(format!("{}/api/game/voice", API_BASE_URL))
        .bearer_auth(token)
        .json(&json!({
            "session_id": session_id,
            "word": word,
            "accuracy": accuracy
        }))
        .send()
        .await
        .expect("Failed to submit voice command");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    VoiceResult {
        movement_speed: data["movement_speed"].as_f64().unwrap() as f32,
        direction: data["direction"].as_str().unwrap().to_string(),
    }
}

async fn end_voice_game(client: &Client, token: &str, session_id: &str) -> GameScore {
    let response = client
        .post(format!("{}/api/game/end", API_BASE_URL))
        .bearer_auth(token)
        .json(&json!({ "session_id": session_id }))
        .send()
        .await
        .expect("Failed to end game");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    GameScore {
        words_practiced: data["words_practiced"].as_u64().unwrap() as u32,
        accuracy_average: data["accuracy_average"].as_f64().unwrap() as f32,
    }
}

async fn set_primary_language(client: &Client, token: &str, language: &str) {
    let response = client
        .post(format!("{}/api/settings/language", API_BASE_URL))
        .bearer_auth(token)
        .json(&json!({ "primary_language": language }))
        .send()
        .await
        .expect("Failed to set language");
    
    assert_eq!(response.status(), StatusCode::OK);
}

async fn get_mnemonics(client: &Client, token: &str, word: &str) -> Vec<Mnemonic> {
    let response = client
        .get(format!("{}/api/mnemonics/{}", API_BASE_URL, word))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to get mnemonics");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    data.as_array()
        .unwrap_or(&vec![])
        .iter()
        .map(|m| Mnemonic {
            text: m["text"].as_str().unwrap().to_string(),
            language: m["language"].as_str().unwrap().to_string(),
        })
        .collect()
}

async fn get_pronunciation_guide(
    client: &Client,
    token: &str,
    word: &str,
) -> PronunciationGuide {
    let response = client
        .get(format!("{}/api/pronunciation/guide/{}", API_BASE_URL, word))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to get guide");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    PronunciationGuide {
        primary_pronunciation: data["primary"].as_str().unwrap().to_string(),
        alternative_pronunciations: data["alternatives"]
            .as_array()
            .unwrap_or(&vec![])
            .iter()
            .map(|a| a.as_str().unwrap().to_string())
            .collect(),
    }
}

async fn get_active_particles(client: &Client, token: &str) -> Vec<String> {
    let response = client
        .get(format!("{}/api/garden/particles", API_BASE_URL))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to get particles");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    data.as_array()
        .unwrap_or(&vec![])
        .iter()
        .map(|p| p["type"].as_str().unwrap().to_string())
        .collect()
}

async fn get_milestones(client: &Client, token: &str) -> Vec<Milestone> {
    let response = client
        .get(format!("{}/api/milestones", API_BASE_URL))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to get milestones");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    data.as_array()
        .unwrap_or(&vec![])
        .iter()
        .map(|m| Milestone {
            name: m["name"].as_str().unwrap().to_string(),
            completed: m["completed"].as_bool().unwrap(),
        })
        .collect()
}

async fn get_sync_status(client: &Client, token: &str) -> SyncStatus {
    let response = client
        .get(format!("{}/api/sync/status", API_BASE_URL))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to get sync status");
    
    let data: serde_json::Value = response.json().await.unwrap();
    
    SyncStatus {
        last_sync_time: data["last_sync_time"].as_str().map(|s| s.to_string()),
        synced_devices: data["devices"]
            .as_array()
            .unwrap_or(&vec![])
            .iter()
            .map(|d| d["device_id"].as_str().unwrap().to_string())
            .collect(),
    }
}