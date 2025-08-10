use anyhow::Result;
use axum::{
    extract::{Json, Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::IntoResponse,
    routing::{get, post},
    Router,
};
use aws_sdk_dynamodb::{types::AttributeValue, Client as DynamoClient};
use chrono::{DateTime, Duration, Utc};
use jsonwebtoken::{decode, DecodingKey, Validation};
use ordered_float::OrderedFloat;
use priority_queue::PriorityQueue;
use rand::Rng;
use reqwest::Client as HttpClient;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use tokio::sync::RwLock;
use tower_http::cors::CorsLayer;
use tracing::{error, info, warn};
use uuid::Uuid;

mod contributions;
use contributions::{ContributionProcessor, ContributionStats, ProcessingResult, StudentContributionStats};

// ========================================
// Data Models
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Word {
    id: String,
    traditional: String,
    simplified: String,
    bopomofo: String,
    pinyin: String,
    english: Vec<String>,
    category: String,
    difficulty: f32,
    hsk_level: Option<u8>,
    frequency: f32,
    audio_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct WordProgress {
    word_id: String,
    user_id: String,
    repetition_count: u32,
    easiness_factor: f32,
    interval_days: u32,
    last_seen: DateTime<Utc>,
    next_review: DateTime<Utc>,
    accuracy_history: Vec<f32>,
    total_attempts: u32,
    average_accuracy: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct LearningSession {
    session_id: String,
    user_id: String,
    words: Vec<SessionWord>,
    theme: String,
    duration_minutes: u32,
    created_at: DateTime<Utc>,
    expires_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct SessionWord {
    word: Word,
    is_review: bool,
    priority: f32,
    context_sentence: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct UserProfile {
    user_id: String,
    interests: Vec<String>,
    source_languages: Vec<String>,
    learning_goal: String,
    session_length: u32, // minutes
    daily_goal: u32,     // words per day
    current_level: String,
    total_words_learned: u32,
    journal_insights: Option<JournalInsights>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct JournalInsights {
    extracted_topics: Vec<String>,
    priority_vocabulary: Vec<String>,
    cultural_interests: Vec<String>,
    analyzed_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
struct SessionRequest {
    force_new: Option<bool>,
    word_count: Option<u32>,
    categories: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize)]
struct SessionResponse {
    session: LearningSession,
    next_session_time: DateTime<Utc>,
    daily_progress: DailyProgress,
}

#[derive(Debug, Serialize, Deserialize)]
struct DailyProgress {
    words_today: u32,
    goal: u32,
    streak_days: u32,
    accuracy_trend: f32,
}

#[derive(Debug, Serialize, Deserialize)]
struct JWTClaims {
    sub: String,
    email: String,
    tier: String,
    exp: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    role: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct WordCompletion {
    word_id: String,
    accuracy: f32,
    time_spent_ms: u32,
    attempts: u32,
}

// ========================================
// Spaced Repetition Algorithm (SM-2)
// ========================================

struct SpacedRepetition;

impl SpacedRepetition {
    fn calculate_next_review(
        progress: &WordProgress,
        accuracy: f32,
    ) -> (f32, u32, DateTime<Utc>) {
        let mut easiness = progress.easiness_factor;
        let mut interval = progress.interval_days;
        let mut repetitions = progress.repetition_count;
        
        // SM-2 algorithm
        if accuracy >= 0.6 {
            // Successful recall
            if repetitions == 0 {
                interval = 1;
            } else if repetitions == 1 {
                interval = 3;
            } else {
                interval = (interval as f32 * easiness) as u32;
            }
            
            repetitions += 1;
            
            // Update easiness factor
            easiness = easiness + (0.1 - (5.0 - accuracy * 5.0) * (0.08 + (5.0 - accuracy * 5.0) * 0.02));
            easiness = easiness.max(1.3);
        } else {
            // Failed recall - reset
            repetitions = 0;
            interval = 1;
            easiness = easiness - 0.2;
            easiness = easiness.max(1.3);
        }
        
        let next_review = Utc::now() + Duration::days(interval as i64);
        
        (easiness, interval, next_review)
    }
    
    fn calculate_priority(progress: &WordProgress) -> f32 {
        let days_overdue = (Utc::now() - progress.next_review).num_days() as f32;
        let accuracy_weight = 1.0 - progress.average_accuracy;
        let repetition_weight = 1.0 / (progress.repetition_count as f32 + 1.0);
        
        // Higher priority for overdue words, low accuracy, and fewer repetitions
        days_overdue.max(0.0) * 2.0 + accuracy_weight * 1.5 + repetition_weight
    }
}

// ========================================
// Application State
// ========================================

#[derive(Clone)]
struct AppState {
    dynamodb: DynamoClient,
    http_client: HttpClient,
    nats_client: async_nats::Client,
    jwt_secret: String,
    llm_api_url: String,
    session_cache: Arc<RwLock<HashMap<String, LearningSession>>>,
    contribution_processor: Arc<ContributionProcessor>,
    contribution_stats: Arc<ContributionStats>,
}

impl AppState {
    async fn new() -> Result<Self> {
        let config = aws_config::load_from_env().await;
        let dynamodb = DynamoClient::new(&config);
        
        let nats_url = std::env::var("NATS_URL")
            .unwrap_or_else(|_| "nats://nats-cluster:4222".to_string());
        let nats_client = async_nats::connect(&nats_url).await?;
        
        let jwt_secret = std::env::var("JWT_SECRET")?;
        let llm_api_url = std::env::var("LLM_API_URL")
            .unwrap_or_else(|_| "http://llm-proxy:3000".to_string());
        
        let contribution_processor = Arc::new(ContributionProcessor::new(dynamodb.clone()));
        let contribution_stats = Arc::new(ContributionStats::new(dynamodb.clone()));
        
        Ok(Self {
            dynamodb,
            http_client: HttpClient::new(),
            nats_client,
            jwt_secret,
            llm_api_url,
            session_cache: Arc::new(RwLock::new(HashMap::new())),
            contribution_processor,
            contribution_stats,
        })
    }
    
    // Validate JWT token
    fn validate_token(&self, token: &str) -> Result<JWTClaims> {
        let validation = Validation::default();
        let token_data = decode::<JWTClaims>(
            token,
            &DecodingKey::from_secret(self.jwt_secret.as_bytes()),
            &validation,
        )?;
        
        Ok(token_data.claims)
    }
    
    // Get user profile from DynamoDB
    async fn get_user_profile(&self, user_id: &str) -> Result<UserProfile> {
        let result = self.dynamodb
            .get_item()
            .table_name("TaiwanMandarinUsers")
            .key("PK", AttributeValue::S(format!("USER#{}", user_id)))
            .key("SK", AttributeValue::S("PROFILE".to_string()))
            .send()
            .await?;
        
        let item = result.item().ok_or_else(|| anyhow::anyhow!("User not found"))?;
        
        Ok(UserProfile {
            user_id: user_id.to_string(),
            interests: item.get("interests")
                .and_then(|v| v.as_ss().ok())
                .unwrap_or(&vec![])
                .clone(),
            source_languages: item.get("source_languages")
                .and_then(|v| v.as_ss().ok())
                .unwrap_or(&vec![])
                .clone(),
            learning_goal: item.get("learning_goal")
                .and_then(|v| v.as_s().ok())
                .unwrap_or("conversational")
                .to_string(),
            session_length: item.get("session_length")
                .and_then(|v| v.as_n().ok())
                .and_then(|n| n.parse().ok())
                .unwrap_or(5),
            daily_goal: item.get("daily_goal")
                .and_then(|v| v.as_n().ok())
                .and_then(|n| n.parse().ok())
                .unwrap_or(10),
            current_level: item.get("current_level")
                .and_then(|v| v.as_s().ok())
                .unwrap_or("beginner")
                .to_string(),
            total_words_learned: item.get("total_words_learned")
                .and_then(|v| v.as_n().ok())
                .and_then(|n| n.parse().ok())
                .unwrap_or(0),
            journal_insights: None, // Would deserialize from JSON
        })
    }
    
    // Get word progress for user
    async fn get_word_progress(&self, user_id: &str) -> Result<Vec<WordProgress>> {
        let result = self.dynamodb
            .query()
            .table_name("TaiwanMandarinProgress")
            .key_condition_expression("PK = :pk AND begins_with(SK, :sk)")
            .expression_attribute_values(":pk", AttributeValue::S(format!("USER#{}", user_id)))
            .expression_attribute_values(":sk", AttributeValue::S("WORD#".to_string()))
            .send()
            .await?;
        
        let mut progress_list = Vec::new();
        
        if let Some(items) = result.items() {
            for item in items {
                // Parse word progress from DynamoDB item
                let word_id = item.get("word_id")
                    .and_then(|v| v.as_s().ok())
                    .unwrap_or("")
                    .to_string();
                
                if !word_id.is_empty() {
                    progress_list.push(WordProgress {
                        word_id,
                        user_id: user_id.to_string(),
                        repetition_count: item.get("repetition_count")
                            .and_then(|v| v.as_n().ok())
                            .and_then(|n| n.parse().ok())
                            .unwrap_or(0),
                        easiness_factor: item.get("easiness_factor")
                            .and_then(|v| v.as_n().ok())
                            .and_then(|n| n.parse().ok())
                            .unwrap_or(2.5),
                        interval_days: item.get("interval_days")
                            .and_then(|v| v.as_n().ok())
                            .and_then(|n| n.parse().ok())
                            .unwrap_or(1),
                        last_seen: item.get("last_seen")
                            .and_then(|v| v.as_s().ok())
                            .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
                            .map(|dt| dt.with_timezone(&Utc))
                            .unwrap_or_else(|| Utc::now() - Duration::days(7)),
                        next_review: item.get("next_review")
                            .and_then(|v| v.as_s().ok())
                            .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
                            .map(|dt| dt.with_timezone(&Utc))
                            .unwrap_or_else(|| Utc::now()),
                        accuracy_history: vec![], // Would deserialize from JSON
                        total_attempts: item.get("total_attempts")
                            .and_then(|v| v.as_n().ok())
                            .and_then(|n| n.parse().ok())
                            .unwrap_or(0),
                        average_accuracy: item.get("average_accuracy")
                            .and_then(|v| v.as_n().ok())
                            .and_then(|n| n.parse().ok())
                            .unwrap_or(0.0),
                    });
                }
            }
        }
        
        Ok(progress_list)
    }
    
    // Get vocabulary from database
    async fn get_vocabulary(&self, categories: &[String], limit: usize) -> Result<Vec<Word>> {
        // In production, this would query from DynamoDB
        // For now, return sample vocabulary
        Ok(vec![
            Word {
                id: "word_001".to_string(),
                traditional: "餐廳".to_string(),
                simplified: "餐厅".to_string(),
                bopomofo: "ㄘㄢ ㄊㄧㄥ".to_string(),
                pinyin: "cān tīng".to_string(),
                english: vec!["restaurant".to_string()],
                category: "food".to_string(),
                difficulty: 1.0,
                hsk_level: Some(2),
                frequency: 0.8,
                audio_url: "/audio/can-ting.mp3".to_string(),
            },
            Word {
                id: "word_002".to_string(),
                traditional: "菜單".to_string(),
                simplified: "菜单".to_string(),
                bopomofo: "ㄘㄞˋ ㄉㄢ".to_string(),
                pinyin: "cài dān".to_string(),
                english: vec!["menu".to_string()],
                category: "food".to_string(),
                difficulty: 1.0,
                hsk_level: Some(2),
                frequency: 0.7,
                audio_url: "/audio/cai-dan.mp3".to_string(),
            },
            Word {
                id: "word_003".to_string(),
                traditional: "好吃".to_string(),
                simplified: "好吃".to_string(),
                bopomofo: "ㄏㄠˇ ㄔ".to_string(),
                pinyin: "hǎo chī".to_string(),
                english: vec!["delicious".to_string()],
                category: "food".to_string(),
                difficulty: 0.5,
                hsk_level: Some(1),
                frequency: 0.9,
                audio_url: "/audio/hao-chi.mp3".to_string(),
            },
        ])
    }
    
    // Analyze user journal with LLM
    async fn analyze_journal(&self, journal_text: &str, user_id: &str) -> Result<JournalInsights> {
        let prompt = format!(
            r#"Analyze this journal entry from a Mandarin learner and extract:
            1. Main topics of interest
            2. Relevant vocabulary categories
            3. Cultural interests
            
            Journal: "{}"
            
            Return as JSON with fields: topics, vocabulary, cultural_interests"#,
            journal_text
        );
        
        let response = self.http_client
            .post(&format!("{}/v1/chat/completions", self.llm_api_url))
            .json(&serde_json::json!({
                "model": "claude-3-sonnet",
                "messages": [
                    {"role": "user", "content": prompt}
                ],
                "max_tokens": 500
            }))
            .send()
            .await?;
        
        if response.status().is_success() {
            // Parse LLM response
            // For now, return mock data
            Ok(JournalInsights {
                extracted_topics: vec!["food".to_string(), "travel".to_string()],
                priority_vocabulary: vec!["restaurant".to_string(), "order".to_string()],
                cultural_interests: vec!["taiwanese_cuisine".to_string()],
                analyzed_at: Utc::now(),
            })
        } else {
            // Fallback insights
            Ok(JournalInsights {
                extracted_topics: vec!["general".to_string()],
                priority_vocabulary: vec![],
                cultural_interests: vec![],
                analyzed_at: Utc::now(),
            })
        }
    }
    
    // Generate learning session
    async fn generate_session(
        &self,
        user_id: &str,
        profile: &UserProfile,
        word_progress: Vec<WordProgress>,
    ) -> Result<LearningSession> {
        let session_id = Uuid::new_v4().to_string();
        let mut session_words = Vec::new();
        
        // 1. Get words due for review
        let mut review_queue = PriorityQueue::new();
        for progress in &word_progress {
            if progress.next_review <= Utc::now() {
                let priority = SpacedRepetition::calculate_priority(progress);
                review_queue.push(progress.word_id.clone(), OrderedFloat(priority));
            }
        }
        
        // 2. Add review words (70% of session)
        let review_count = ((profile.session_length * 2) as f32 * 0.7) as usize; // ~2 words per minute
        let mut reviewed_words = HashSet::new();
        
        while session_words.len() < review_count && !review_queue.is_empty() {
            if let Some((word_id, _)) = review_queue.pop() {
                // Get word details from database
                if let Ok(words) = self.get_vocabulary(&[], 1).await {
                    if let Some(word) = words.first() {
                        session_words.push(SessionWord {
                            word: word.clone(),
                            is_review: true,
                            priority: 1.0,
                            context_sentence: Some("Review this word from previous sessions".to_string()),
                        });
                        reviewed_words.insert(word_id);
                    }
                }
            }
        }
        
        // 3. Add new words based on interests (30% of session)
        let new_count = ((profile.session_length * 2) as f32 * 0.3) as usize;
        let categories = if !profile.interests.is_empty() {
            profile.interests.clone()
        } else {
            vec!["general".to_string()]
        };
        
        if let Ok(new_words) = self.get_vocabulary(&categories, new_count).await {
            for word in new_words {
                if !reviewed_words.contains(&word.id) {
                    session_words.push(SessionWord {
                        word,
                        is_review: false,
                        priority: 0.5,
                        context_sentence: None,
                    });
                }
            }
        }
        
        // 4. Order by progressive difficulty
        session_words.sort_by(|a, b| {
            a.word.difficulty.partial_cmp(&b.word.difficulty).unwrap()
        });
        
        // 5. Generate theme based on categories
        let theme = if !categories.is_empty() {
            format!("Focus on {}", categories.join(" and "))
        } else {
            "General practice".to_string()
        };
        
        let session = LearningSession {
            session_id: session_id.clone(),
            user_id: user_id.to_string(),
            words: session_words,
            theme,
            duration_minutes: profile.session_length,
            created_at: Utc::now(),
            expires_at: Utc::now() + Duration::hours(24),
        };
        
        // Cache the session
        let mut cache = self.session_cache.write().await;
        cache.insert(session_id, session.clone());
        
        Ok(session)
    }
    
    // Update word progress after completion
    async fn update_word_progress(
        &self,
        user_id: &str,
        word_id: &str,
        accuracy: f32,
        time_spent_ms: u32,
    ) -> Result<()> {
        // Get existing progress or create new
        let result = self.dynamodb
            .get_item()
            .table_name("TaiwanMandarinProgress")
            .key("PK", AttributeValue::S(format!("USER#{}", user_id)))
            .key("SK", AttributeValue::S(format!("WORD#{}", word_id)))
            .send()
            .await?;
        
        let mut progress = if let Some(item) = result.item() {
            // Parse existing progress
            WordProgress {
                word_id: word_id.to_string(),
                user_id: user_id.to_string(),
                repetition_count: item.get("repetition_count")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse().ok())
                    .unwrap_or(0),
                easiness_factor: item.get("easiness_factor")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse().ok())
                    .unwrap_or(2.5),
                interval_days: item.get("interval_days")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse().ok())
                    .unwrap_or(1),
                last_seen: Utc::now(),
                next_review: Utc::now(),
                accuracy_history: vec![],
                total_attempts: item.get("total_attempts")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse().ok())
                    .unwrap_or(0),
                average_accuracy: item.get("average_accuracy")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse().ok())
                    .unwrap_or(0.0),
            }
        } else {
            // Create new progress
            WordProgress {
                word_id: word_id.to_string(),
                user_id: user_id.to_string(),
                repetition_count: 0,
                easiness_factor: 2.5,
                interval_days: 1,
                last_seen: Utc::now(),
                next_review: Utc::now() + Duration::days(1),
                accuracy_history: vec![],
                total_attempts: 0,
                average_accuracy: 0.0,
            }
        };
        
        // Apply SM-2 algorithm
        let (new_easiness, new_interval, next_review) = 
            SpacedRepetition::calculate_next_review(&progress, accuracy);
        
        progress.easiness_factor = new_easiness;
        progress.interval_days = new_interval;
        progress.next_review = next_review;
        progress.last_seen = Utc::now();
        progress.total_attempts += 1;
        progress.accuracy_history.push(accuracy);
        
        // Recalculate average accuracy
        progress.average_accuracy = progress.accuracy_history.iter().sum::<f32>() 
            / progress.accuracy_history.len() as f32;
        
        // Save to DynamoDB
        let item = vec![
            ("PK".to_string(), AttributeValue::S(format!("USER#{}", user_id))),
            ("SK".to_string(), AttributeValue::S(format!("WORD#{}", word_id))),
            ("word_id".to_string(), AttributeValue::S(word_id.to_string())),
            ("repetition_count".to_string(), AttributeValue::N(progress.repetition_count.to_string())),
            ("easiness_factor".to_string(), AttributeValue::N(progress.easiness_factor.to_string())),
            ("interval_days".to_string(), AttributeValue::N(progress.interval_days.to_string())),
            ("last_seen".to_string(), AttributeValue::S(progress.last_seen.to_rfc3339())),
            ("next_review".to_string(), AttributeValue::S(progress.next_review.to_rfc3339())),
            ("total_attempts".to_string(), AttributeValue::N(progress.total_attempts.to_string())),
            ("average_accuracy".to_string(), AttributeValue::N(progress.average_accuracy.to_string())),
            ("updated_at".to_string(), AttributeValue::S(Utc::now().to_rfc3339())),
        ];
        
        self.dynamodb
            .put_item()
            .table_name("TaiwanMandarinProgress")
            .set_item(Some(item.into_iter().collect()))
            .send()
            .await?;
        
        // Publish event to NATS
        let event = serde_json::json!({
            "event_type": "word.completed",
            "user_id": user_id,
            "word_id": word_id,
            "accuracy": accuracy,
            "time_spent_ms": time_spent_ms,
            "next_review": progress.next_review.to_rfc3339(),
            "repetition_count": progress.repetition_count,
        });
        
        self.nats_client
            .publish(
                format!("learning.{}.word.completed", user_id),
                serde_json::to_vec(&event)?.into(),
            )
            .await?;
        
        Ok(())
    }
}

// ========================================
// API Handlers
// ========================================

async fn get_next_session(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<SessionRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Extract and validate JWT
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
    
    // Check cache first
    if !params.force_new.unwrap_or(false) {
        let cache = state.session_cache.read().await;
        if let Some(session) = cache.values().find(|s| {
            s.user_id == claims.sub && s.expires_at > Utc::now()
        }) {
            let response = SessionResponse {
                session: session.clone(),
                next_session_time: Utc::now() + Duration::hours(3),
                daily_progress: DailyProgress {
                    words_today: 0, // Would calculate from DB
                    goal: 10,
                    streak_days: 1,
                    accuracy_trend: 0.85,
                },
            };
            return Ok(Json(response));
        }
    }
    
    // Get user profile
    let profile = state
        .get_user_profile(&claims.sub)
        .await
        .map_err(|e| {
            error!("Failed to get user profile: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    // Get word progress
    let word_progress = state
        .get_word_progress(&claims.sub)
        .await
        .map_err(|e| {
            error!("Failed to get word progress: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    // Generate new session
    let session = state
        .generate_session(&claims.sub, &profile, word_progress)
        .await
        .map_err(|e| {
            error!("Failed to generate session: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    let response = SessionResponse {
        session,
        next_session_time: Utc::now() + Duration::hours(3),
        daily_progress: DailyProgress {
            words_today: 0,
            goal: profile.daily_goal,
            streak_days: 1,
            accuracy_trend: 0.85,
        },
    };
    
    Ok(Json(response))
}

async fn complete_word(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(completion): Json<WordCompletion>,
) -> Result<impl IntoResponse, StatusCode> {
    // Extract and validate JWT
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
    
    // Update word progress
    state
        .update_word_progress(
            &claims.sub,
            &completion.word_id,
            completion.accuracy,
            completion.time_spent_ms,
        )
        .await
        .map_err(|e| {
            error!("Failed to update word progress: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    Ok(Json(serde_json::json!({
        "success": true,
        "message": "Word progress updated"
    })))
}

async fn analyze_journal(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(journal): Json<serde_json::Value>,
) -> Result<impl IntoResponse, StatusCode> {
    // Extract and validate JWT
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
    
    let journal_text = journal["text"]
        .as_str()
        .ok_or(StatusCode::BAD_REQUEST)?;
    
    // Analyze with LLM
    let insights = state
        .analyze_journal(journal_text, &claims.sub)
        .await
        .map_err(|e| {
            error!("Failed to analyze journal: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    // Store insights in user profile
    // TODO: Update user profile with insights
    
    Ok(Json(insights))
}

async fn get_session_by_id(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(session_id): Path<String>,
) -> Result<impl IntoResponse, StatusCode> {
    // Extract and validate JWT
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
    
    // Get from cache
    let cache = state.session_cache.read().await;
    let session = cache
        .get(&session_id)
        .filter(|s| s.user_id == claims.sub)
        .ok_or(StatusCode::NOT_FOUND)?;
    
    Ok(Json(session.clone()))
}

async fn health_check() -> impl IntoResponse {
    (StatusCode::OK, "Healthy")
}

// ========================================
// Contribution Handlers
// ========================================

async fn get_pending_contributions(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(student_id): Path<String>,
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
    
    // Check if the requester is the student or has admin role
    if claims.sub != student_id && claims.role != Some("admin".to_string()) {
        return Err(StatusCode::FORBIDDEN);
    }
    
    // Fetch pending contributions
    let contributions = state
        .contribution_processor
        .fetch_pending_contributions(&student_id)
        .await
        .map_err(|e| {
            error!("Failed to fetch contributions: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    Ok(Json(contributions))
}

async fn process_contributions(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(student_id): Path<String>,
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
    
    // Check if the requester is the student or has admin role
    if claims.sub != student_id && claims.role != Some("admin".to_string()) {
        return Err(StatusCode::FORBIDDEN);
    }
    
    // Process contributions
    let result = state
        .contribution_processor
        .process_contributions(&student_id)
        .await
        .map_err(|e| {
            error!("Failed to process contributions: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    // Publish event to NATS
    let event = serde_json::json!({
        "event_type": "contributions.processed",
        "student_id": student_id,
        "processed_count": result.processed_count,
        "words_added": result.words_added,
        "timestamp": Utc::now().to_rfc3339(),
    });
    
    let _ = state.nats_client
        .publish(
            format!("learning.{}.contributions.processed", student_id),
            serde_json::to_vec(&event).unwrap_or_default().into(),
        )
        .await;
    
    Ok(Json(result))
}

async fn get_contribution_stats(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(student_id): Path<String>,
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
    
    // Check if the requester is the student or has admin role
    if claims.sub != student_id && claims.role != Some("admin".to_string()) {
        return Err(StatusCode::FORBIDDEN);
    }
    
    // Get contribution statistics
    let stats = state
        .contribution_stats
        .get_stats(&student_id)
        .await
        .map_err(|e| {
            error!("Failed to get contribution stats: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    Ok(Json(stats))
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
                .add_directive("scheduling_service=info".parse()?),
        )
        .json()
        .init();
    
    // Load environment variables
    dotenvy::dotenv().ok();
    
    info!("Starting Scheduling Service");
    
    // Create app state
    let state = Arc::new(AppState::new().await?);
    
    // Build router
    let app = Router::new()
        .route("/health", get(health_check))
        .route("/api/session/next", get(get_next_session))
        .route("/api/session/:id", get(get_session_by_id))
        .route("/api/word/complete", post(complete_word))
        .route("/api/journal/analyze", post(analyze_journal))
        // Contribution processing routes
        .route("/api/scheduling/contributions/pending/:student_id", get(get_pending_contributions))
        .route("/api/scheduling/contributions/process/:student_id", post(process_contributions))
        .route("/api/scheduling/contributions/stats/:student_id", get(get_contribution_stats))
        .layer(CorsLayer::permissive())
        .with_state(state);
    
    // Start server
    let listener = tokio::net::TcpListener::bind("0.0.0.0:3001").await?;
    info!("Scheduling Service listening on :3001");
    
    axum::serve(listener, app).await?;
    
    Ok(())
}