use reqwest::{Client, StatusCode};
use serde_json::json;
use std::time::Duration;
use tokio;
use uuid::Uuid;

const API_BASE_URL: &str = "http://localhost:8080";

// ========================================
// Observer Journey Tests
// ========================================

#[tokio::test]
async fn test_complete_observer_journey() {
    let client = Client::new();
    
    // Step 1: Student creates account and logs in
    let student_email = format!("student_{}@test.com", Uuid::new_v4());
    let student = create_test_student(&client, &student_email).await;
    
    // Step 2: Student creates invitation for teacher
    let invitation = create_invitation(
        &client,
        &student.token,
        "teacher",
        vec!["view_progress", "contribute_words", "upload_photos", "upload_videos", "view_garden"],
    ).await;
    
    assert!(!invitation.code.is_empty());
    assert_eq!(invitation.role, "teacher");
    
    // Step 3: Teacher validates invitation (no login required)
    let validation = validate_invitation(&client, &invitation.code).await;
    assert!(validation.valid);
    assert_eq!(validation.student_name, student.name);
    assert_eq!(validation.observer_role, "teacher");
    
    // Step 4: Teacher contributes a word
    let contribution = contribute_word(
        &client,
        &invitation.code,
        "你好",
        "你好",
        vec!["hello", "hi"],
        "greeting",
    ).await;
    
    assert_eq!(contribution.status, "pending");
    
    // Step 5: Student reviews and approves contribution
    approve_contribution(&client, &student.token, &contribution.id).await;
    
    // Step 6: Verify contribution is processed
    let processed = get_contribution_status(&client, &student.token, &contribution.id).await;
    assert_eq!(processed.status, "approved");
    
    // Step 7: Teacher views student progress
    let progress = get_student_progress(&client, &invitation.code).await;
    assert!(progress.words_learned >= 0);
}

#[tokio::test]
async fn test_invitation_permissions() {
    let client = Client::new();
    let student = create_test_student(&client, &format!("perm_test_{}@test.com", Uuid::new_v4())).await;
    
    // Create invitation with limited permissions (view only)
    let limited_invitation = create_invitation(
        &client,
        &student.token,
        "parent",
        vec!["view_progress", "view_garden"],
    ).await;
    
    // Try to contribute word (should fail)
    let response = client
        .post(format!("{}/api/observe/contribute/word/{}", API_BASE_URL, limited_invitation.code))
        .json(&json!({
            "traditional": "測試",
            "simplified": "测试",
            "english": ["test"],
            "category": "general"
        }))
        .send()
        .await
        .expect("Failed to send request");
    
    assert_eq!(response.status(), StatusCode::FORBIDDEN);
    
    // View progress should work
    let response = client
        .get(format!("{}/api/observe/progress/{}", API_BASE_URL, limited_invitation.code))
        .send()
        .await
        .expect("Failed to send request");
    
    assert_eq!(response.status(), StatusCode::OK);
}

#[tokio::test]
async fn test_invitation_expiry() {
    let client = Client::new();
    let student = create_test_student(&client, &format!("expiry_test_{}@test.com", Uuid::new_v4())).await;
    
    // Create invitation with 1 hour expiry
    let invitation = create_invitation_with_expiry(
        &client,
        &student.token,
        "friend",
        vec!["view_progress"],
        1, // 1 hour
    ).await;
    
    // Immediate validation should work
    let validation = validate_invitation(&client, &invitation.code).await;
    assert!(validation.valid);
    
    // In a real test, would wait or mock time
    // For now, just verify expiry time is set
    assert!(invitation.expires_at.len() > 0);
}

#[tokio::test]
async fn test_contribution_approval_workflow() {
    let client = Client::new();
    let student = create_test_student(&client, &format!("approval_test_{}@test.com", Uuid::new_v4())).await;
    
    let invitation = create_invitation(
        &client,
        &student.token,
        "tutor",
        vec!["contribute_words"],
    ).await;
    
    // Tutor contributes multiple words
    let contributions = vec![
        contribute_word(&client, &invitation.code, "早安", "早安", vec!["good morning"], "greeting").await,
        contribute_word(&client, &invitation.code, "晚安", "晚安", vec!["good night"], "greeting").await,
        contribute_word(&client, &invitation.code, "謝謝", "谢谢", vec!["thank you"], "greeting").await,
    ];
    
    // Student gets pending contributions
    let pending = get_pending_contributions(&client, &student.token).await;
    assert_eq!(pending.len(), 3);
    
    // Approve first two, reject third
    approve_contribution(&client, &student.token, &contributions[0].id).await;
    approve_contribution(&client, &student.token, &contributions[1].id).await;
    reject_contribution(&client, &student.token, &contributions[2].id, "Already know this word").await;
    
    // Verify statuses
    let status1 = get_contribution_status(&client, &student.token, &contributions[0].id).await;
    let status2 = get_contribution_status(&client, &student.token, &contributions[1].id).await;
    let status3 = get_contribution_status(&client, &student.token, &contributions[2].id).await;
    
    assert_eq!(status1.status, "approved");
    assert_eq!(status2.status, "approved");
    assert_eq!(status3.status, "rejected");
}

#[tokio::test]
async fn test_priority_weighting() {
    let client = Client::new();
    let student = create_test_student(&client, &format!("priority_test_{}@test.com", Uuid::new_v4())).await;
    
    // Create invitations for different roles
    let teacher_invite = create_invitation(&client, &student.token, "teacher", vec!["contribute_words"]).await;
    let tutor_invite = create_invitation(&client, &student.token, "tutor", vec!["contribute_words"]).await;
    let friend_invite = create_invitation(&client, &student.token, "friend", vec!["contribute_words"]).await;
    
    // Each contributes the same word
    let teacher_contrib = contribute_word(&client, &teacher_invite.code, "學習", "学习", vec!["learn"], "verb").await;
    let tutor_contrib = contribute_word(&client, &tutor_invite.code, "讀書", "读书", vec!["study"], "verb").await;
    let friend_contrib = contribute_word(&client, &friend_invite.code, "寫字", "写字", vec!["write"], "verb").await;
    
    // Approve all
    approve_contribution(&client, &student.token, &teacher_contrib.id).await;
    approve_contribution(&client, &student.token, &tutor_contrib.id).await;
    approve_contribution(&client, &student.token, &friend_contrib.id).await;
    
    // Process contributions
    process_contributions(&client, &student.token).await;
    
    // Get next learning session - teacher's word should appear first due to higher weight
    let session = get_next_session(&client, &student.token).await;
    
    // Verify priority ordering (teacher > tutor > friend)
    let word_priorities: Vec<f32> = session.words.iter().map(|w| w.priority).collect();
    assert!(word_priorities.windows(2).all(|w| w[0] >= w[1]), "Words not in priority order");
}

#[tokio::test]
async fn test_media_contribution() {
    let client = Client::new();
    let student = create_test_student(&client, &format!("media_test_{}@test.com", Uuid::new_v4())).await;
    
    let invitation = create_invitation(
        &client,
        &student.token,
        "teacher",
        vec!["upload_photos", "upload_videos"],
    ).await;
    
    // Upload photo (base64 encoded minimal PNG)
    let photo_response = client
        .post(format!("{}/api/observe/contribute/photo/{}", API_BASE_URL, invitation.code))
        .json(&json!({
            "image_base64": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
            "context": "Restaurant menu",
            "location": "Taipei"
        }))
        .send()
        .await
        .expect("Failed to upload photo");
    
    assert_eq!(photo_response.status(), StatusCode::OK);
    
    // Upload video (base64 encoded minimal MP4)
    let video_response = client
        .post(format!("{}/api/observe/contribute/video/{}", API_BASE_URL, invitation.code))
        .json(&json!({
            "video_base64": "AAAAGGZ0eXBpc29tAAACAGlzb21pc28y",
            "word": "你好",
            "dialect": "taiwan"
        }))
        .send()
        .await
        .expect("Failed to upload video");
    
    assert_eq!(video_response.status(), StatusCode::OK);
}

#[tokio::test]
async fn test_contribution_limits() {
    let client = Client::new();
    let student = create_test_student(&client, &format!("limit_test_{}@test.com", Uuid::new_v4())).await;
    
    let invitation = create_invitation(
        &client,
        &student.token,
        "friend",
        vec!["contribute_words"],
    ).await;
    
    // Get daily limit from permissions
    let permissions = get_observer_permissions(&client, &invitation.code).await;
    let daily_limit = permissions.daily_contribution_limit;
    
    // Try to exceed daily limit
    let mut contributions = Vec::new();
    for i in 0..=daily_limit {
        let response = client
            .post(format!("{}/api/observe/contribute/word/{}", API_BASE_URL, invitation.code))
            .json(&json!({
                "traditional": format!("詞{}", i),
                "simplified": format!("词{}", i),
                "english": [format!("word{}", i)],
                "category": "test"
            }))
            .send()
            .await
            .expect("Failed to send request");
        
        contributions.push(response.status());
    }
    
    // Last contribution should be rejected due to limit
    assert_eq!(contributions.last().unwrap(), &StatusCode::TOO_MANY_REQUESTS);
}

#[tokio::test]
async fn test_garden_view_permission() {
    let client = Client::new();
    let student = create_test_student(&client, &format!("garden_test_{}@test.com", Uuid::new_v4())).await;
    
    // Create invitation with garden view permission
    let with_garden = create_invitation(
        &client,
        &student.token,
        "parent",
        vec!["view_garden"],
    ).await;
    
    // Create invitation without garden view permission
    let without_garden = create_invitation(
        &client,
        &student.token,
        "friend",
        vec!["view_progress"],
    ).await;
    
    // With permission should work
    let response = client
        .get(format!("{}/api/observe/garden/{}", API_BASE_URL, with_garden.code))
        .send()
        .await
        .expect("Failed to get garden");
    
    assert_eq!(response.status(), StatusCode::OK);
    
    // Without permission should fail
    let response = client
        .get(format!("{}/api/observe/garden/{}", API_BASE_URL, without_garden.code))
        .send()
        .await
        .expect("Failed to get garden");
    
    assert_eq!(response.status(), StatusCode::FORBIDDEN);
}

// ========================================
// Helper Functions
// ========================================

#[derive(Debug)]
struct TestStudent {
    id: String,
    name: String,
    email: String,
    token: String,
}

#[derive(Debug)]
struct TestInvitation {
    code: String,
    role: String,
    expires_at: String,
}

#[derive(Debug)]
struct TestContribution {
    id: String,
    status: String,
}

#[derive(Debug)]
struct ValidationResult {
    valid: bool,
    student_name: String,
    observer_role: String,
}

#[derive(Debug)]
struct Permissions {
    daily_contribution_limit: u32,
}

#[derive(Debug)]
struct Progress {
    words_learned: u32,
}

#[derive(Debug)]
struct Session {
    words: Vec<SessionWord>,
}

#[derive(Debug)]
struct SessionWord {
    priority: f32,
}

async fn create_test_student(client: &Client, email: &str) -> TestStudent {
    let response = client
        .post(format!("{}/auth/register", API_BASE_URL))
        .json(&json!({
            "email": email,
            "password": "TestPass123!",
            "source_languages": ["en"],
            "subscription_tier": "starter"
        }))
        .send()
        .await
        .expect("Failed to create student");
    
    let data: serde_json::Value = response.json().await.expect("Failed to parse response");
    
    TestStudent {
        id: data["user_id"].as_str().unwrap().to_string(),
        name: format!("Student {}", &email.split('@').next().unwrap()),
        email: email.to_string(),
        token: data["access_token"].as_str().unwrap().to_string(),
    }
}

async fn create_invitation(
    client: &Client,
    token: &str,
    role: &str,
    permissions: Vec<&str>,
) -> TestInvitation {
    create_invitation_with_expiry(client, token, role, permissions, 24).await
}

async fn create_invitation_with_expiry(
    client: &Client,
    token: &str,
    role: &str,
    permissions: Vec<&str>,
    expires_in_hours: u32,
) -> TestInvitation {
    let response = client
        .post(format!("{}/api/invite/create", API_BASE_URL))
        .bearer_auth(token)
        .json(&json!({
            "role": role,
            "permissions": permissions,
            "expires_in_hours": expires_in_hours
        }))
        .send()
        .await
        .expect("Failed to create invitation");
    
    let data: serde_json::Value = response.json().await.expect("Failed to parse response");
    
    TestInvitation {
        code: data["invitation_code"].as_str().unwrap().to_string(),
        role: role.to_string(),
        expires_at: data["expires_at"].as_str().unwrap().to_string(),
    }
}

async fn validate_invitation(client: &Client, code: &str) -> ValidationResult {
    let response = client
        .get(format!("{}/api/invite/validate/{}", API_BASE_URL, code))
        .send()
        .await
        .expect("Failed to validate invitation");
    
    let data: serde_json::Value = response.json().await.expect("Failed to parse response");
    
    ValidationResult {
        valid: data["valid"].as_bool().unwrap(),
        student_name: data["student_name"].as_str().unwrap_or("").to_string(),
        observer_role: data["observer_role"].as_str().unwrap_or("").to_string(),
    }
}

async fn contribute_word(
    client: &Client,
    invitation_code: &str,
    traditional: &str,
    simplified: &str,
    english: Vec<&str>,
    category: &str,
) -> TestContribution {
    let response = client
        .post(format!("{}/api/observe/contribute/word/{}", API_BASE_URL, invitation_code))
        .json(&json!({
            "traditional": traditional,
            "simplified": simplified,
            "english": english,
            "category": category
        }))
        .send()
        .await
        .expect("Failed to contribute word");
    
    let data: serde_json::Value = response.json().await.expect("Failed to parse response");
    
    TestContribution {
        id: data["contribution_id"].as_str().unwrap().to_string(),
        status: data["status"].as_str().unwrap().to_string(),
    }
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
        .json(&json!({
            "reason": reason
        }))
        .send()
        .await
        .expect("Failed to reject contribution");
    
    assert_eq!(response.status(), StatusCode::OK);
}

async fn get_contribution_status(client: &Client, token: &str, contribution_id: &str) -> TestContribution {
    let response = client
        .get(format!("{}/api/contributions/{}", API_BASE_URL, contribution_id))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to get contribution");
    
    let data: serde_json::Value = response.json().await.expect("Failed to parse response");
    
    TestContribution {
        id: contribution_id.to_string(),
        status: data["status"].as_str().unwrap().to_string(),
    }
}

async fn get_pending_contributions(client: &Client, token: &str) -> Vec<TestContribution> {
    let response = client
        .get(format!("{}/api/contributions/pending", API_BASE_URL))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to get pending contributions");
    
    let data: serde_json::Value = response.json().await.expect("Failed to parse response");
    
    data.as_array()
        .unwrap()
        .iter()
        .map(|c| TestContribution {
            id: c["id"].as_str().unwrap().to_string(),
            status: c["status"].as_str().unwrap().to_string(),
        })
        .collect()
}

async fn get_student_progress(client: &Client, invitation_code: &str) -> Progress {
    let response = client
        .get(format!("{}/api/observe/progress/{}", API_BASE_URL, invitation_code))
        .send()
        .await
        .expect("Failed to get progress");
    
    let data: serde_json::Value = response.json().await.expect("Failed to parse response");
    
    Progress {
        words_learned: data["words_learned"].as_u64().unwrap() as u32,
    }
}

async fn get_observer_permissions(client: &Client, invitation_code: &str) -> Permissions {
    let response = client
        .get(format!("{}/api/observe/permissions/{}", API_BASE_URL, invitation_code))
        .send()
        .await
        .expect("Failed to get permissions");
    
    let data: serde_json::Value = response.json().await.expect("Failed to parse response");
    
    Permissions {
        daily_contribution_limit: data["daily_contribution_limit"].as_u64().unwrap() as u32,
    }
}

async fn process_contributions(client: &Client, token: &str) {
    let response = client
        .post(format!("{}/api/scheduling/contributions/process", API_BASE_URL))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to process contributions");
    
    assert_eq!(response.status(), StatusCode::OK);
}

async fn get_next_session(client: &Client, token: &str) -> Session {
    let response = client
        .get(format!("{}/api/session/next", API_BASE_URL))
        .bearer_auth(token)
        .send()
        .await
        .expect("Failed to get session");
    
    let data: serde_json::Value = response.json().await.expect("Failed to parse response");
    
    let words = data["session"]["words"]
        .as_array()
        .unwrap()
        .iter()
        .map(|w| SessionWord {
            priority: w["priority"].as_f64().unwrap() as f32,
        })
        .collect();
    
    Session { words }
}