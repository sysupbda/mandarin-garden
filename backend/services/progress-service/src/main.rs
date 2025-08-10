use anyhow::Result;
use axum::{
    extract::{Json, Path, Query, State, ws::{WebSocket, WebSocketUpgrade}},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Router,
};
use aws_sdk_dynamodb::{types::AttributeValue, Client as DynamoClient};
use aws_sdk_s3::Client as S3Client;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use chrono::{DateTime, Duration, Utc};
use jsonwebtoken::{decode, DecodingKey, Validation};
use serde::{Deserialize, Serialize};
use statrs::statistics::Statistics;
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{broadcast, RwLock};
use tower_http::cors::CorsLayer;
use tracing::{error, info, warn};
use uuid::Uuid;

// ========================================
// Data Models
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize)]
struct PronunciationAnalysis {
    audio_data: Vec<u8>,
    word_id: String,
    expected_pronunciation: String,
    user_pronunciation: Option<String>,
    accuracy_score: f32,
    tone_accuracy: f32,
    consonant_accuracy: f32,
    rhythm_score: f32,
    feedback: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct SessionMetrics {
    session_id: String,
    user_id: String,
    start_time: DateTime<Utc>,
    end_time: Option<DateTime<Utc>>,
    words_practiced: u32,
    words_completed: u32,
    average_accuracy: f32,
    perfect_pronunciations: u32,
    total_attempts: u32,
    time_spent_seconds: u32,
    game_scores: HashMap<String, u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct GardenState {
    user_id: String,
    tree_height: f32,
    tree_branches: u32,
    leaf_density: f32,
    total_flowers: u32,
    flower_types: HashMap<String, u32>,
    garden_age_days: u32,
    last_updated: DateTime<Utc>,
    unlocked_features: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct TreeGrowthUpdate {
    height_increase: f32,
    new_branches: u32,
    leaf_density_change: f32,
    reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct FlowerReward {
    flower_type: String,
    count: u32,
    reason: String,
    position: Option<(f32, f32, f32)>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ProgressSummary {
    user_id: String,
    total_words_learned: u32,
    total_sessions: u32,
    total_time_minutes: u32,
    average_accuracy: f32,
    current_streak: u32,
    longest_streak: u32,
    achievements: Vec<Achievement>,
    weekly_progress: Vec<DailyProgress>,
    category_distribution: HashMap<String, u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct DailyProgress {
    date: String,
    words_practiced: u32,
    accuracy: f32,
    time_spent_minutes: u32,
    sessions_completed: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Achievement {
    id: String,
    name: String,
    description: String,
    icon: String,
    earned_at: DateTime<Utc>,
    rarity: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct JWTClaims {
    sub: String,
    email: String,
    tier: String,
    exp: usize,
}

#[derive(Debug, Serialize, Deserialize)]
struct AnalyzeAudioRequest {
    audio_base64: String,
    word_id: String,
    expected_pronunciation: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct SessionCompleteRequest {
    session_id: String,
    metrics: SessionMetrics,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct RealtimeUpdate {
    event_type: String,
    data: serde_json::Value,
    timestamp: DateTime<Utc>,
}

// ========================================
// Pronunciation Analysis Engine
// ========================================

struct PronunciationEngine;

impl PronunciationEngine {
    fn analyze_audio(
        audio_data: &[u8],
        expected: &str,
    ) -> Result<PronunciationAnalysis> {
        // In production, this would use advanced audio processing
        // For now, simulate analysis with random scores
        
        let mut rng = rand::thread_rng();
        use rand::Rng;
        
        let base_accuracy = rng.gen_range(0.5..1.0);
        let tone_accuracy = rng.gen_range(0.4..1.0);
        let consonant_accuracy = rng.gen_range(0.6..1.0);
        let rhythm_score = rng.gen_range(0.5..1.0);
        
        let overall_accuracy = (base_accuracy * 0.4 + 
                               tone_accuracy * 0.3 + 
                               consonant_accuracy * 0.2 + 
                               rhythm_score * 0.1).min(1.0);
        
        let mut feedback = Vec::new();
        
        if tone_accuracy < 0.7 {
            feedback.push("Focus on tone contours - try exaggerating the tones".to_string());
        }
        if consonant_accuracy < 0.7 {
            feedback.push("Pay attention to initial consonants".to_string());
        }
        if rhythm_score < 0.7 {
            feedback.push("Try to match the rhythm and pacing".to_string());
        }
        if overall_accuracy > 0.9 {
            feedback.push("Excellent pronunciation! 🎉".to_string());
        }
        
        Ok(PronunciationAnalysis {
            audio_data: audio_data.to_vec(),
            word_id: String::new(),
            expected_pronunciation: expected.to_string(),
            user_pronunciation: Some(expected.to_string()), // Would be from speech recognition
            accuracy_score: overall_accuracy,
            tone_accuracy,
            consonant_accuracy,
            rhythm_score,
            feedback,
        })
    }
}

// ========================================
// Garden Calculation Engine
// ========================================

struct GardenEngine;

impl GardenEngine {
    fn calculate_tree_growth(metrics: &SessionMetrics) -> TreeGrowthUpdate {
        let accuracy_factor = metrics.average_accuracy;
        let completion_factor = metrics.words_completed as f32 / metrics.words_practiced.max(1) as f32;
        let engagement_factor = (metrics.time_spent_seconds as f32 / 300.0).min(1.0); // 5 min baseline
        
        let growth_rate = (accuracy_factor * 0.5 + completion_factor * 0.3 + engagement_factor * 0.2).min(1.0);
        
        let height_increase = growth_rate * 0.1; // 0.1m max per session
        let new_branches = if growth_rate > 0.8 && metrics.perfect_pronunciations >= 3 { 1 } else { 0 };
        let leaf_density_change = growth_rate * 0.05;
        
        TreeGrowthUpdate {
            height_increase,
            new_branches,
            leaf_density_change,
            reason: format!(
                "Session completed with {:.0}% accuracy",
                metrics.average_accuracy * 100.0
            ),
        }
    }
    
    fn calculate_flower_rewards(metrics: &SessionMetrics) -> Vec<FlowerReward> {
        let mut rewards = Vec::new();
        
        // Basic flowers for completed words
        if metrics.words_completed > 0 {
            rewards.push(FlowerReward {
                flower_type: "basic".to_string(),
                count: metrics.words_completed,
                reason: "Word completion".to_string(),
                position: None,
            });
        }
        
        // Sakura for perfect pronunciations
        if metrics.perfect_pronunciations > 0 {
            rewards.push(FlowerReward {
                flower_type: "sakura".to_string(),
                count: metrics.perfect_pronunciations,
                reason: "Perfect pronunciation".to_string(),
                position: None,
            });
        }
        
        // Lotus for long sessions
        if metrics.time_spent_seconds > 600 {
            rewards.push(FlowerReward {
                flower_type: "lotus".to_string(),
                count: 1,
                reason: "Extended focus session".to_string(),
                position: None,
            });
        }
        
        // Orchid for exceptional performance
        if metrics.average_accuracy > 0.95 && metrics.words_completed >= 10 {
            rewards.push(FlowerReward {
                flower_type: "orchid".to_string(),
                count: 1,
                reason: "Exceptional performance".to_string(),
                position: None,
            });
        }
        
        rewards
    }
    
    fn check_achievements(
        garden: &GardenState,
        metrics: &SessionMetrics,
    ) -> Vec<Achievement> {
        let mut achievements = Vec::new();
        
        // First perfect session
        if metrics.average_accuracy >= 1.0 && metrics.words_completed >= 5 {
            achievements.push(Achievement {
                id: "perfect_session".to_string(),
                name: "Perfection!".to_string(),
                description: "Complete a session with 100% accuracy".to_string(),
                icon: "🏆".to_string(),
                earned_at: Utc::now(),
                rarity: "rare".to_string(),
            });
        }
        
        // Tree milestones
        if garden.tree_height >= 1.0 && garden.tree_height < 1.1 {
            achievements.push(Achievement {
                id: "tree_1m".to_string(),
                name: "Growing Strong".to_string(),
                description: "Your tree reached 1 meter!".to_string(),
                icon: "🌳".to_string(),
                earned_at: Utc::now(),
                rarity: "common".to_string(),
            });
        }
        
        // Flower collection
        if garden.total_flowers >= 100 {
            achievements.push(Achievement {
                id: "flower_collector".to_string(),
                name: "Garden in Bloom".to_string(),
                description: "Collected 100 flowers".to_string(),
                icon: "🌸".to_string(),
                earned_at: Utc::now(),
                rarity: "uncommon".to_string(),
            });
        }
        
        achievements
    }
}

// ========================================
// Application State
// ========================================

#[derive(Clone)]
struct AppState {
    dynamodb: DynamoClient,
    s3: S3Client,
    nats_client: async_nats::Client,
    jwt_secret: String,
    sessions: Arc<RwLock<HashMap<String, SessionMetrics>>>,
    gardens: Arc<RwLock<HashMap<String, GardenState>>>,
    update_tx: broadcast::Sender<RealtimeUpdate>,
}

impl AppState {
    async fn new() -> Result<Self> {
        let config = aws_config::load_from_env().await;
        let dynamodb = DynamoClient::new(&config);
        let s3 = S3Client::new(&config);
        
        let nats_url = std::env::var("NATS_URL")
            .unwrap_or_else(|_| "nats://nats-cluster:4222".to_string());
        let nats_client = async_nats::connect(&nats_url).await?;
        
        let jwt_secret = std::env::var("JWT_SECRET")?;
        
        let (update_tx, _) = broadcast::channel(100);
        
        Ok(Self {
            dynamodb,
            s3,
            nats_client,
            jwt_secret,
            sessions: Arc::new(RwLock::new(HashMap::new())),
            gardens: Arc::new(RwLock::new(HashMap::new())),
            update_tx,
        })
    }
    
    fn validate_token(&self, token: &str) -> Result<JWTClaims> {
        let validation = Validation::default();
        let token_data = decode::<JWTClaims>(
            token,
            &DecodingKey::from_secret(self.jwt_secret.as_bytes()),
            &validation,
        )?;
        
        Ok(token_data.claims)
    }
    
    async fn get_garden_state(&self, user_id: &str) -> Result<GardenState> {
        // Try cache first
        {
            let gardens = self.gardens.read().await;
            if let Some(garden) = gardens.get(user_id) {
                return Ok(garden.clone());
            }
        }
        
        // Load from DynamoDB
        let result = self.dynamodb
            .get_item()
            .table_name("TaiwanMandarinGardens")
            .key("PK", AttributeValue::S(format!("USER#{}", user_id)))
            .key("SK", AttributeValue::S("GARDEN".to_string()))
            .send()
            .await?;
        
        let garden = if let Some(item) = result.item() {
            GardenState {
                user_id: user_id.to_string(),
                tree_height: item.get("tree_height")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse().ok())
                    .unwrap_or(0.5),
                tree_branches: item.get("tree_branches")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse().ok())
                    .unwrap_or(0),
                leaf_density: item.get("leaf_density")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse().ok())
                    .unwrap_or(0.5),
                total_flowers: item.get("total_flowers")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse().ok())
                    .unwrap_or(0),
                flower_types: HashMap::new(), // Would deserialize from JSON
                garden_age_days: item.get("garden_age_days")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse().ok())
                    .unwrap_or(0),
                last_updated: Utc::now(),
                unlocked_features: vec![],
            }
        } else {
            // Create new garden
            GardenState {
                user_id: user_id.to_string(),
                tree_height: 0.5,
                tree_branches: 0,
                leaf_density: 0.5,
                total_flowers: 0,
                flower_types: HashMap::new(),
                garden_age_days: 0,
                last_updated: Utc::now(),
                unlocked_features: vec![],
            }
        };
        
        // Cache it
        let mut gardens = self.gardens.write().await;
        gardens.insert(user_id.to_string(), garden.clone());
        
        Ok(garden)
    }
    
    async fn update_garden_state(&self, user_id: &str, garden: &GardenState) -> Result<()> {
        // Update cache
        {
            let mut gardens = self.gardens.write().await;
            gardens.insert(user_id.to_string(), garden.clone());
        }
        
        // Save to DynamoDB
        let item = vec![
            ("PK".to_string(), AttributeValue::S(format!("USER#{}", user_id))),
            ("SK".to_string(), AttributeValue::S("GARDEN".to_string())),
            ("tree_height".to_string(), AttributeValue::N(garden.tree_height.to_string())),
            ("tree_branches".to_string(), AttributeValue::N(garden.tree_branches.to_string())),
            ("leaf_density".to_string(), AttributeValue::N(garden.leaf_density.to_string())),
            ("total_flowers".to_string(), AttributeValue::N(garden.total_flowers.to_string())),
            ("garden_age_days".to_string(), AttributeValue::N(garden.garden_age_days.to_string())),
            ("last_updated".to_string(), AttributeValue::S(garden.last_updated.to_rfc3339())),
        ];
        
        self.dynamodb
            .put_item()
            .table_name("TaiwanMandarinGardens")
            .set_item(Some(item.into_iter().collect()))
            .send()
            .await?;
        
        Ok(())
    }
    
    async fn get_progress_summary(&self, user_id: &str) -> Result<ProgressSummary> {
        // Query all sessions for user
        let result = self.dynamodb
            .query()
            .table_name("TaiwanMandarinSessions")
            .key_condition_expression("PK = :pk")
            .expression_attribute_values(":pk", AttributeValue::S(format!("USER#{}", user_id)))
            .send()
            .await?;
        
        let mut total_words = 0u32;
        let mut total_time = 0u32;
        let mut all_accuracies = Vec::new();
        let mut weekly_data = HashMap::new();
        
        if let Some(items) = result.items() {
            for item in items {
                if let Some(words) = item.get("words_completed")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse::<u32>().ok()) {
                    total_words += words;
                }
                
                if let Some(time) = item.get("time_spent_seconds")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse::<u32>().ok()) {
                    total_time += time;
                }
                
                if let Some(accuracy) = item.get("average_accuracy")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse::<f32>().ok()) {
                    all_accuracies.push(accuracy);
                }
                
                // Aggregate by day for weekly progress
                if let Some(date_str) = item.get("session_date")
                    .and_then(|v| v.as_s().ok()) {
                    let entry = weekly_data.entry(date_str.to_string()).or_insert(DailyProgress {
                        date: date_str.to_string(),
                        words_practiced: 0,
                        accuracy: 0.0,
                        time_spent_minutes: 0,
                        sessions_completed: 0,
                    });
                    
                    entry.words_practiced += item.get("words_practiced")
                        .and_then(|v| v.as_n().ok())
                        .and_then(|n| n.parse().ok())
                        .unwrap_or(0);
                    entry.sessions_completed += 1;
                }
            }
        }
        
        let average_accuracy = if !all_accuracies.is_empty() {
            all_accuracies.iter().sum::<f32>() / all_accuracies.len() as f32
        } else {
            0.0
        };
        
        Ok(ProgressSummary {
            user_id: user_id.to_string(),
            total_words_learned: total_words,
            total_sessions: all_accuracies.len() as u32,
            total_time_minutes: total_time / 60,
            average_accuracy,
            current_streak: 1, // Would calculate from session dates
            longest_streak: 1,
            achievements: vec![],
            weekly_progress: weekly_data.into_values().collect(),
            category_distribution: HashMap::new(),
        })
    }
    
    fn broadcast_update(&self, user_id: &str, event_type: &str, data: serde_json::Value) {
        let update = RealtimeUpdate {
            event_type: event_type.to_string(),
            data,
            timestamp: Utc::now(),
        };
        
        // Ignore send errors (no receivers)
        let _ = self.update_tx.send(update);
    }
}

// ========================================
// API Handlers
// ========================================

async fn analyze_pronunciation(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(request): Json<AnalyzeAudioRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Validate JWT
    let auth_header = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let claims = state
        .validate_token(token)
        .map_err(|_| StatusCode::UNAUTHORIZED)?;
    
    // Decode audio from base64
    let audio_data = BASE64
        .decode(&request.audio_base64)
        .map_err(|_| StatusCode::BAD_REQUEST)?;
    
    // Analyze pronunciation
    let analysis = PronunciationEngine::analyze_audio(
        &audio_data,
        &request.expected_pronunciation,
    ).map_err(|e| {
        error!("Pronunciation analysis failed: {}", e);
        StatusCode::INTERNAL_SERVER_ERROR
    })?;
    
    // Publish event to NATS
    let event = serde_json::json!({
        "event_type": "pronunciation.analyzed",
        "user_id": claims.sub,
        "word_id": request.word_id,
        "accuracy": analysis.accuracy_score,
        "timestamp": Utc::now().to_rfc3339(),
    });
    
    state.nats_client
        .publish(
            format!("metrics.{}.pronunciation", claims.sub),
            serde_json::to_vec(&event).unwrap().into(),
        )
        .await
        .map_err(|e| {
            error!("Failed to publish NATS event: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    Ok(Json(analysis))
}

async fn complete_session(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(request): Json<SessionCompleteRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Validate JWT
    let auth_header = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let claims = state
        .validate_token(token)
        .map_err(|_| StatusCode::UNAUTHORIZED)?;
    
    let mut metrics = request.metrics;
    metrics.end_time = Some(Utc::now());
    
    // Calculate garden updates
    let tree_growth = GardenEngine::calculate_tree_growth(&metrics);
    let flower_rewards = GardenEngine::calculate_flower_rewards(&metrics);
    
    // Get and update garden state
    let mut garden = state
        .get_garden_state(&claims.sub)
        .await
        .map_err(|e| {
            error!("Failed to get garden state: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    garden.tree_height += tree_growth.height_increase;
    garden.tree_branches += tree_growth.new_branches;
    garden.leaf_density = (garden.leaf_density + tree_growth.leaf_density_change).min(1.0);
    
    for reward in &flower_rewards {
        garden.total_flowers += reward.count;
        *garden.flower_types.entry(reward.flower_type.clone()).or_insert(0) += reward.count;
    }
    
    garden.last_updated = Utc::now();
    
    // Check for achievements
    let achievements = GardenEngine::check_achievements(&garden, &metrics);
    
    // Save garden state
    state
        .update_garden_state(&claims.sub, &garden)
        .await
        .map_err(|e| {
            error!("Failed to update garden state: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    // Save session metrics to DynamoDB
    let item = vec![
        ("PK".to_string(), AttributeValue::S(format!("USER#{}", claims.sub))),
        ("SK".to_string(), AttributeValue::S(format!("SESSION#{}", metrics.session_id))),
        ("session_date".to_string(), AttributeValue::S(metrics.start_time.format("%Y-%m-%d").to_string())),
        ("words_practiced".to_string(), AttributeValue::N(metrics.words_practiced.to_string())),
        ("words_completed".to_string(), AttributeValue::N(metrics.words_completed.to_string())),
        ("average_accuracy".to_string(), AttributeValue::N(metrics.average_accuracy.to_string())),
        ("perfect_pronunciations".to_string(), AttributeValue::N(metrics.perfect_pronunciations.to_string())),
        ("time_spent_seconds".to_string(), AttributeValue::N(metrics.time_spent_seconds.to_string())),
        ("completed_at".to_string(), AttributeValue::S(Utc::now().to_rfc3339())),
    ];
    
    state.dynamodb
        .put_item()
        .table_name("TaiwanMandarinSessions")
        .set_item(Some(item.into_iter().collect()))
        .send()
        .await
        .map_err(|e| {
            error!("Failed to save session: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    // Broadcast realtime update
    state.broadcast_update(
        &claims.sub,
        "session.completed",
        serde_json::json!({
            "tree_growth": tree_growth,
            "flower_rewards": flower_rewards,
            "achievements": achievements,
            "garden_state": garden,
        }),
    );
    
    // Publish to NATS
    let event = serde_json::json!({
        "event_type": "session.completed",
        "user_id": claims.sub,
        "session_id": metrics.session_id,
        "metrics": metrics,
        "tree_growth": tree_growth,
        "flower_rewards": flower_rewards,
        "timestamp": Utc::now().to_rfc3339(),
    });
    
    state.nats_client
        .publish(
            format!("progress.{}.session.completed", claims.sub),
            serde_json::to_vec(&event).unwrap().into(),
        )
        .await
        .map_err(|e| {
            error!("Failed to publish NATS event: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    Ok(Json(serde_json::json!({
        "success": true,
        "tree_growth": tree_growth,
        "flower_rewards": flower_rewards,
        "achievements": achievements,
        "garden_state": garden,
    })))
}

async fn get_garden_state_handler(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<impl IntoResponse, StatusCode> {
    // Validate JWT
    let auth_header = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let claims = state
        .validate_token(token)
        .map_err(|_| StatusCode::UNAUTHORIZED)?;
    
    let garden = state
        .get_garden_state(&claims.sub)
        .await
        .map_err(|e| {
            error!("Failed to get garden state: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    Ok(Json(garden))
}

async fn get_progress_summary_handler(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<impl IntoResponse, StatusCode> {
    // Validate JWT
    let auth_header = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let claims = state
        .validate_token(token)
        .map_err(|_| StatusCode::UNAUTHORIZED)?;
    
    let summary = state
        .get_progress_summary(&claims.sub)
        .await
        .map_err(|e| {
            error!("Failed to get progress summary: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    Ok(Json(summary))
}

async fn websocket_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Response {
    // Validate JWT from query param or header
    let token = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.strip_prefix("Bearer "))
        .unwrap_or("");
    
    if let Ok(claims) = state.validate_token(token) {
        ws.on_upgrade(move |socket| handle_socket(socket, state, claims.sub))
    } else {
        StatusCode::UNAUTHORIZED.into_response()
    }
}

async fn handle_socket(mut socket: WebSocket, state: Arc<AppState>, user_id: String) {
    // Subscribe to updates
    let mut rx = state.update_tx.subscribe();
    
    // Send initial garden state
    if let Ok(garden) = state.get_garden_state(&user_id).await {
        let message = serde_json::json!({
            "type": "garden.state",
            "data": garden,
        });
        
        if let Ok(text) = serde_json::to_string(&message) {
            let _ = socket.send(axum::extract::ws::Message::Text(text)).await;
        }
    }
    
    // Forward updates to client
    while let Ok(update) = rx.recv().await {
        let message = serde_json::json!({
            "type": update.event_type,
            "data": update.data,
            "timestamp": update.timestamp,
        });
        
        if let Ok(text) = serde_json::to_string(&message) {
            if socket.send(axum::extract::ws::Message::Text(text)).await.is_err() {
                break;
            }
        }
    }
}

async fn health_check() -> impl IntoResponse {
    (StatusCode::OK, "Healthy")
}

// ========================================
// Main Application
// ========================================

#[tokio::main]
async fn main() -> Result<()> {
    // Initialize tracing
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::from_default_env()
                .add_directive("progress_service=info".parse()?),
        )
        .json()
        .init();
    
    // Load environment variables
    dotenvy::dotenv().ok();
    
    info!("Starting Progress Service");
    
    // Create app state
    let state = Arc::new(AppState::new().await?);
    
    // Build router
    let app = Router::new()
        .route("/health", get(health_check))
        .route("/api/pronunciation/analyze", post(analyze_pronunciation))
        .route("/api/session/complete", post(complete_session))
        .route("/api/garden/state", get(get_garden_state_handler))
        .route("/api/progress/summary", get(get_progress_summary_handler))
        .route("/ws", get(websocket_handler))
        .layer(CorsLayer::permissive())
        .with_state(state);
    
    // Start server
    let listener = tokio::net::TcpListener::bind("0.0.0.0:3002").await?;
    info!("Progress Service listening on :3002");
    
    axum::serve(listener, app).await?;
    
    Ok(())
}