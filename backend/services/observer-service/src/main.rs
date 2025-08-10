use anyhow::Result;
use axum::{
    extract::{Json, Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::IntoResponse,
    routing::{delete, get, post, put},
    Router,
};
use aws_sdk_dynamodb::{types::AttributeValue, Client as DynamoClient};
use aws_sdk_s3::Client as S3Client;
use base64::{engine::general_purpose::STANDARD, Engine};
use chrono::{DateTime, Duration, Utc};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use rand::Rng;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tower_http::cors::CorsLayer;
use tracing::{error, info, warn};
use uuid::Uuid;

// ========================================
// Data Models
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Invitation {
    invitation_code: String,
    student_id: String,
    student_name: String,
    invitation_type: InvitationType,
    permissions: Vec<Permission>,
    max_uses: Option<u32>,
    current_uses: u32,
    expires_at: DateTime<Utc>,
    created_at: DateTime<Utc>,
    created_by: String,
    status: InvitationStatus,
    custom_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
enum InvitationType {
    Teacher,
    Friend,
    Parent,
    Tutor,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
enum Permission {
    ViewProgress,
    ContributeWords,
    UploadMedia,
    ModerateContent,
    ViewAnalytics,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
enum InvitationStatus {
    Active,
    Expired,
    Revoked,
    Exhausted,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Observer {
    observer_id: String,
    name: String,
    email: Option<String>,
    invitation_code: String,
    student_id: String,
    role: InvitationType,
    permissions: Vec<Permission>,
    joined_at: DateTime<Utc>,
    last_active: DateTime<Utc>,
    contributions_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ObserverSession {
    session_id: String,
    observer_id: String,
    student_id: String,
    invitation_code: String,
    permissions: Vec<Permission>,
    created_at: DateTime<Utc>,
    expires_at: DateTime<Utc>,
    ip_address: Option<String>,
    user_agent: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Contribution {
    contribution_id: String,
    student_id: String,
    observer_id: String,
    observer_name: String,
    contribution_type: ContributionType,
    status: ContributionStatus,
    content: ContributionContent,
    created_at: DateTime<Utc>,
    processed_at: Option<DateTime<Utc>>,
    approved_at: Option<DateTime<Utc>>,
    rejection_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
enum ContributionType {
    Word,
    Photo,
    Video,
    Audio,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
enum ContributionStatus {
    Pending,
    Processing,
    Approved,
    Rejected,
    Archived,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
enum ContributionContent {
    Word(WordContribution),
    Photo(PhotoContribution),
    Video(VideoContribution),
    Audio(AudioContribution),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct WordContribution {
    traditional: String,
    simplified: Option<String>,
    pinyin: String,
    english: String,
    category: Option<String>,
    example_sentence: Option<String>,
    notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct PhotoContribution {
    s3_key: String,
    mime_type: String,
    size_bytes: u64,
    description: Option<String>,
    extracted_text: Option<String>,
    location: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct VideoContribution {
    s3_key: String,
    mime_type: String,
    size_bytes: u64,
    duration_seconds: u32,
    description: Option<String>,
    transcription: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AudioContribution {
    s3_key: String,
    mime_type: String,
    size_bytes: u64,
    duration_seconds: u32,
    description: Option<String>,
    transcription: Option<String>,
}

// API Request/Response Models

#[derive(Debug, Deserialize)]
struct CreateInvitationRequest {
    invitation_type: InvitationType,
    permissions: Vec<Permission>,
    max_uses: Option<u32>,
    expires_in_days: Option<u32>,
    custom_message: Option<String>,
}

#[derive(Debug, Serialize)]
struct CreateInvitationResponse {
    invitation_code: String,
    invitation_url: String,
    expires_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
struct ValidateInvitationRequest {
    name: String,
    email: Option<String>,
}

#[derive(Debug, Serialize)]
struct ValidateInvitationResponse {
    valid: bool,
    invitation: Option<Invitation>,
    observer_token: Option<String>,
    session: Option<ObserverSession>,
}

#[derive(Debug, Deserialize)]
struct ContributeWordRequest {
    traditional: String,
    simplified: Option<String>,
    pinyin: String,
    english: String,
    category: Option<String>,
    example_sentence: Option<String>,
    notes: Option<String>,
}

#[derive(Debug, Deserialize)]
struct UploadMediaRequest {
    media_type: String,
    base64_content: String,
    description: Option<String>,
    location: Option<String>,
}

#[derive(Debug, Serialize)]
struct StudentProgressResponse {
    student_id: String,
    student_name: String,
    total_words_learned: u32,
    current_streak: u32,
    accuracy_average: f32,
    last_session: Option<DateTime<Utc>>,
    tree_level: u32,
    flowers_earned: u32,
    weekly_progress: Vec<DailyProgress>,
}

#[derive(Debug, Serialize)]
struct DailyProgress {
    date: String,
    words_practiced: u32,
    accuracy: f32,
    time_spent_minutes: u32,
}

// JWT Claims for Observer Tokens
#[derive(Debug, Serialize, Deserialize)]
struct ObserverClaims {
    sub: String, // observer_id
    student_id: String,
    invitation_code: String,
    permissions: Vec<Permission>,
    exp: usize,
    iat: usize,
}

// ========================================
// Application State
// ========================================

#[derive(Clone)]
struct AppState {
    dynamodb: DynamoClient,
    s3: S3Client,
    jwt_secret: String,
    nats_client: async_nats::Client,
    base_url: String,
    invitation_cache: Arc<RwLock<HashMap<String, Invitation>>>,
    session_cache: Arc<RwLock<HashMap<String, ObserverSession>>>,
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
        let base_url = std::env::var("BASE_URL")
            .unwrap_or_else(|_| "https://app.mandaringardenapp.com".to_string());
        
        Ok(Self {
            dynamodb,
            s3,
            jwt_secret,
            nats_client,
            base_url,
            invitation_cache: Arc::new(RwLock::new(HashMap::new())),
            session_cache: Arc::new(RwLock::new(HashMap::new())),
        })
    }
    
    // Generate secure invitation code
    fn generate_invitation_code() -> String {
        let random_bytes: [u8; 16] = rand::thread_rng().gen();
        let mut hasher = Sha256::new();
        hasher.update(random_bytes);
        let hash = hasher.finalize();
        hex::encode(&hash[..16]) // Use first 16 bytes for 32-char hex string
    }
    
    // Create observer JWT token
    fn create_observer_token(&self, session: &ObserverSession) -> Result<String> {
        let expiration = session.expires_at.timestamp() as usize;
        let claims = ObserverClaims {
            sub: session.observer_id.clone(),
            student_id: session.student_id.clone(),
            invitation_code: session.invitation_code.clone(),
            permissions: session.permissions.clone(),
            exp: expiration,
            iat: Utc::now().timestamp() as usize,
        };
        
        let token = encode(
            &Header::default(),
            &claims,
            &EncodingKey::from_secret(self.jwt_secret.as_bytes()),
        )?;
        
        Ok(token)
    }
    
    // Validate observer JWT token
    fn validate_observer_token(&self, token: &str) -> Result<ObserverClaims> {
        let validation = Validation::default();
        let token_data = decode::<ObserverClaims>(
            token,
            &DecodingKey::from_secret(self.jwt_secret.as_bytes()),
            &validation,
        )?;
        
        Ok(token_data.claims)
    }
    
    // Store invitation in DynamoDB
    async fn store_invitation(&self, invitation: &Invitation) -> Result<()> {
        let expires_at_timestamp = invitation.expires_at.timestamp();
        
        let item = vec![
            ("PK".to_string(), AttributeValue::S(format!("INVITE#{}", invitation.invitation_code))),
            ("SK".to_string(), AttributeValue::S("METADATA".to_string())),
            ("GSI1PK".to_string(), AttributeValue::S(format!("STUDENT#{}", invitation.student_id))),
            ("GSI1SK".to_string(), AttributeValue::S(format!("INVITE#{}", invitation.created_at.to_rfc3339()))),
            ("GSI2PK".to_string(), AttributeValue::S(invitation.status.to_string())),
            ("GSI2SK".to_string(), AttributeValue::S(format!("INVITE#{}", invitation.invitation_code))),
            ("invitation_code".to_string(), AttributeValue::S(invitation.invitation_code.clone())),
            ("student_id".to_string(), AttributeValue::S(invitation.student_id.clone())),
            ("student_name".to_string(), AttributeValue::S(invitation.student_name.clone())),
            ("invitation_type".to_string(), AttributeValue::S(serde_json::to_string(&invitation.invitation_type)?)),
            ("permissions".to_string(), AttributeValue::S(serde_json::to_string(&invitation.permissions)?)),
            ("max_uses".to_string(), AttributeValue::N(invitation.max_uses.unwrap_or(1).to_string())),
            ("current_uses".to_string(), AttributeValue::N(invitation.current_uses.to_string())),
            ("expires_at".to_string(), AttributeValue::N(expires_at_timestamp.to_string())),
            ("created_at".to_string(), AttributeValue::S(invitation.created_at.to_rfc3339())),
            ("created_by".to_string(), AttributeValue::S(invitation.created_by.clone())),
            ("status".to_string(), AttributeValue::S(serde_json::to_string(&invitation.status)?)),
        ];
        
        let mut item_map = item.into_iter().collect::<HashMap<_, _>>();
        
        if let Some(msg) = &invitation.custom_message {
            item_map.insert("custom_message".to_string(), AttributeValue::S(msg.clone()));
        }
        
        self.dynamodb
            .put_item()
            .table_name("TaiwanMandarinInvitations")
            .set_item(Some(item_map))
            .send()
            .await?;
        
        // Cache the invitation
        let mut cache = self.invitation_cache.write().await;
        cache.insert(invitation.invitation_code.clone(), invitation.clone());
        
        // Publish event to NATS
        let event = serde_json::json!({
            "event_type": "invitation.created",
            "student_id": invitation.student_id,
            "invitation_code": invitation.invitation_code,
            "invitation_type": invitation.invitation_type,
            "created_at": invitation.created_at.to_rfc3339(),
        });
        
        self.nats_client
            .publish(
                format!("observer.invitation.created.{}", invitation.student_id),
                serde_json::to_vec(&event)?.into(),
            )
            .await?;
        
        Ok(())
    }
    
    // Get invitation from DynamoDB or cache
    async fn get_invitation(&self, code: &str) -> Result<Option<Invitation>> {
        // Check cache first
        {
            let cache = self.invitation_cache.read().await;
            if let Some(invitation) = cache.get(code) {
                return Ok(Some(invitation.clone()));
            }
        }
        
        // Get from DynamoDB
        let result = self.dynamodb
            .get_item()
            .table_name("TaiwanMandarinInvitations")
            .key("PK", AttributeValue::S(format!("INVITE#{}", code)))
            .key("SK", AttributeValue::S("METADATA".to_string()))
            .send()
            .await?;
        
        if let Some(item) = result.item() {
            let invitation = Invitation {
                invitation_code: item.get("invitation_code")
                    .and_then(|v| v.as_s().ok())
                    .unwrap_or("")
                    .to_string(),
                student_id: item.get("student_id")
                    .and_then(|v| v.as_s().ok())
                    .unwrap_or("")
                    .to_string(),
                student_name: item.get("student_name")
                    .and_then(|v| v.as_s().ok())
                    .unwrap_or("")
                    .to_string(),
                invitation_type: item.get("invitation_type")
                    .and_then(|v| v.as_s().ok())
                    .and_then(|s| serde_json::from_str(s).ok())
                    .unwrap_or(InvitationType::Friend),
                permissions: item.get("permissions")
                    .and_then(|v| v.as_s().ok())
                    .and_then(|s| serde_json::from_str(s).ok())
                    .unwrap_or_default(),
                max_uses: item.get("max_uses")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse().ok()),
                current_uses: item.get("current_uses")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse().ok())
                    .unwrap_or(0),
                expires_at: item.get("expires_at")
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse::<i64>().ok())
                    .and_then(|ts| DateTime::from_timestamp(ts, 0))
                    .unwrap_or_else(|| Utc::now()),
                created_at: item.get("created_at")
                    .and_then(|v| v.as_s().ok())
                    .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
                    .map(|dt| dt.with_timezone(&Utc))
                    .unwrap_or_else(|| Utc::now()),
                created_by: item.get("created_by")
                    .and_then(|v| v.as_s().ok())
                    .unwrap_or("")
                    .to_string(),
                status: item.get("status")
                    .and_then(|v| v.as_s().ok())
                    .and_then(|s| serde_json::from_str(s).ok())
                    .unwrap_or(InvitationStatus::Active),
                custom_message: item.get("custom_message")
                    .and_then(|v| v.as_s().ok())
                    .map(|s| s.to_string()),
            };
            
            // Update cache
            let mut cache = self.invitation_cache.write().await;
            cache.insert(code.to_string(), invitation.clone());
            
            Ok(Some(invitation))
        } else {
            Ok(None)
        }
    }
    
    // Create observer session
    async fn create_observer_session(
        &self,
        invitation: &Invitation,
        observer_name: &str,
        observer_email: Option<&str>,
        ip_address: Option<String>,
        user_agent: Option<String>,
    ) -> Result<ObserverSession> {
        let observer_id = Uuid::new_v4().to_string();
        let session_id = Uuid::new_v4().to_string();
        let expires_at = Utc::now() + Duration::hours(24);
        
        let session = ObserverSession {
            session_id: session_id.clone(),
            observer_id: observer_id.clone(),
            student_id: invitation.student_id.clone(),
            invitation_code: invitation.invitation_code.clone(),
            permissions: invitation.permissions.clone(),
            created_at: Utc::now(),
            expires_at,
            ip_address,
            user_agent,
        };
        
        // Store session in DynamoDB
        let expires_at_timestamp = expires_at.timestamp();
        
        let item = vec![
            ("PK".to_string(), AttributeValue::S(format!("SESSION#{}", session_id))),
            ("SK".to_string(), AttributeValue::S("METADATA".to_string())),
            ("GSI1PK".to_string(), AttributeValue::S(format!("OBSERVER#{}", observer_id))),
            ("GSI1SK".to_string(), AttributeValue::S(format!("SESSION#{}", Utc::now().to_rfc3339()))),
            ("session_id".to_string(), AttributeValue::S(session_id.clone())),
            ("observer_id".to_string(), AttributeValue::S(observer_id.clone())),
            ("student_id".to_string(), AttributeValue::S(invitation.student_id.clone())),
            ("invitation_code".to_string(), AttributeValue::S(invitation.invitation_code.clone())),
            ("permissions".to_string(), AttributeValue::S(serde_json::to_string(&invitation.permissions)?)),
            ("created_at".to_string(), AttributeValue::S(Utc::now().to_rfc3339())),
            ("expires_at".to_string(), AttributeValue::N(expires_at_timestamp.to_string())),
        ];
        
        let mut item_map = item.into_iter().collect::<HashMap<_, _>>();
        
        if let Some(ip) = &session.ip_address {
            item_map.insert("ip_address".to_string(), AttributeValue::S(ip.clone()));
        }
        
        if let Some(ua) = &session.user_agent {
            item_map.insert("user_agent".to_string(), AttributeValue::S(ua.clone()));
        }
        
        self.dynamodb
            .put_item()
            .table_name("TaiwanMandarinObserverSessions")
            .set_item(Some(item_map))
            .send()
            .await?;
        
        // Store observer record
        let observer_item = vec![
            ("PK".to_string(), AttributeValue::S(format!("INVITE#{}", invitation.invitation_code))),
            ("SK".to_string(), AttributeValue::S(format!("OBSERVER#{}", observer_id))),
            ("observer_id".to_string(), AttributeValue::S(observer_id.clone())),
            ("name".to_string(), AttributeValue::S(observer_name.to_string())),
            ("joined_at".to_string(), AttributeValue::S(Utc::now().to_rfc3339())),
        ];
        
        let mut observer_item_map = observer_item.into_iter().collect::<HashMap<_, _>>();
        
        if let Some(email) = observer_email {
            observer_item_map.insert("email".to_string(), AttributeValue::S(email.to_string()));
        }
        
        self.dynamodb
            .put_item()
            .table_name("TaiwanMandarinInvitations")
            .set_item(Some(observer_item_map))
            .send()
            .await?;
        
        // Update invitation usage count
        self.dynamodb
            .update_item()
            .table_name("TaiwanMandarinInvitations")
            .key("PK", AttributeValue::S(format!("INVITE#{}", invitation.invitation_code)))
            .key("SK", AttributeValue::S("METADATA".to_string()))
            .update_expression("SET current_uses = current_uses + :inc")
            .expression_attribute_values(":inc", AttributeValue::N("1".to_string()))
            .send()
            .await?;
        
        // Cache the session
        let mut cache = self.session_cache.write().await;
        cache.insert(session_id.clone(), session.clone());
        
        // Publish event
        let event = serde_json::json!({
            "event_type": "observer.joined",
            "student_id": invitation.student_id,
            "observer_id": observer_id,
            "observer_name": observer_name,
            "invitation_type": invitation.invitation_type,
        });
        
        self.nats_client
            .publish(
                format!("observer.joined.{}", invitation.student_id),
                serde_json::to_vec(&event)?.into(),
            )
            .await?;
        
        Ok(session)
    }
    
    // Store contribution
    async fn store_contribution(&self, contribution: &Contribution) -> Result<()> {
        let item = vec![
            ("PK".to_string(), AttributeValue::S(format!("CONTRIB#{}", contribution.contribution_id))),
            ("SK".to_string(), AttributeValue::S("METADATA".to_string())),
            ("GSI1PK".to_string(), AttributeValue::S(format!("STUDENT#{}", contribution.student_id))),
            ("GSI1SK".to_string(), AttributeValue::S(format!("CONTRIB#{}", contribution.created_at.to_rfc3339()))),
            ("GSI2PK".to_string(), AttributeValue::S(format!("OBSERVER#{}", contribution.observer_id))),
            ("GSI2SK".to_string(), AttributeValue::S(format!("CONTRIB#{}", contribution.created_at.to_rfc3339()))),
            ("contribution_id".to_string(), AttributeValue::S(contribution.contribution_id.clone())),
            ("student_id".to_string(), AttributeValue::S(contribution.student_id.clone())),
            ("observer_id".to_string(), AttributeValue::S(contribution.observer_id.clone())),
            ("observer_name".to_string(), AttributeValue::S(contribution.observer_name.clone())),
            ("contribution_type".to_string(), AttributeValue::S(serde_json::to_string(&contribution.contribution_type)?)),
            ("status".to_string(), AttributeValue::S(serde_json::to_string(&contribution.status)?)),
            ("content".to_string(), AttributeValue::S(serde_json::to_string(&contribution.content)?)),
            ("created_at".to_string(), AttributeValue::S(contribution.created_at.to_rfc3339())),
        ];
        
        self.dynamodb
            .put_item()
            .table_name("TaiwanMandarinContributions")
            .set_item(Some(item.into_iter().collect()))
            .send()
            .await?;
        
        // Publish event
        let event = serde_json::json!({
            "event_type": "contribution.created",
            "student_id": contribution.student_id,
            "observer_id": contribution.observer_id,
            "contribution_id": contribution.contribution_id,
            "contribution_type": contribution.contribution_type,
        });
        
        self.nats_client
            .publish(
                format!("observer.contribution.{}", contribution.student_id),
                serde_json::to_vec(&event)?.into(),
            )
            .await?;
        
        Ok(())
    }
}

impl ToString for InvitationStatus {
    fn to_string(&self) -> String {
        match self {
            InvitationStatus::Active => "ACTIVE".to_string(),
            InvitationStatus::Expired => "EXPIRED".to_string(),
            InvitationStatus::Revoked => "REVOKED".to_string(),
            InvitationStatus::Exhausted => "EXHAUSTED".to_string(),
        }
    }
}

// ========================================
// API Handlers
// ========================================

async fn create_invitation(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(req): Json<CreateInvitationRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // TODO: Validate student JWT token from headers
    // For now, use mock student data
    let student_id = "student-123"; // Would extract from JWT
    let student_name = "Test Student";
    
    let invitation_code = AppState::generate_invitation_code();
    let expires_at = Utc::now() + Duration::days(req.expires_in_days.unwrap_or(7) as i64);
    
    let invitation = Invitation {
        invitation_code: invitation_code.clone(),
        student_id: student_id.to_string(),
        student_name: student_name.to_string(),
        invitation_type: req.invitation_type,
        permissions: req.permissions,
        max_uses: req.max_uses,
        current_uses: 0,
        expires_at,
        created_at: Utc::now(),
        created_by: student_id.to_string(),
        status: InvitationStatus::Active,
        custom_message: req.custom_message,
    };
    
    state.store_invitation(&invitation).await.map_err(|e| {
        error!("Failed to store invitation: {}", e);
        StatusCode::INTERNAL_SERVER_ERROR
    })?;
    
    let invitation_url = format!("{}/observe/{}", state.base_url, invitation_code);
    
    Ok(Json(CreateInvitationResponse {
        invitation_code,
        invitation_url,
        expires_at,
    }))
}

async fn validate_invitation(
    State(state): State<Arc<AppState>>,
    Path(code): Path<String>,
    headers: HeaderMap,
    Json(req): Json<ValidateInvitationRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    let invitation = state.get_invitation(&code).await.map_err(|e| {
        error!("Failed to get invitation: {}", e);
        StatusCode::INTERNAL_SERVER_ERROR
    })?;
    
    if let Some(mut invitation) = invitation {
        // Check if invitation is valid
        if invitation.status != InvitationStatus::Active {
            return Ok(Json(ValidateInvitationResponse {
                valid: false,
                invitation: Some(invitation),
                observer_token: None,
                session: None,
            }));
        }
        
        if invitation.expires_at < Utc::now() {
            invitation.status = InvitationStatus::Expired;
            return Ok(Json(ValidateInvitationResponse {
                valid: false,
                invitation: Some(invitation),
                observer_token: None,
                session: None,
            }));
        }
        
        if let Some(max_uses) = invitation.max_uses {
            if invitation.current_uses >= max_uses {
                invitation.status = InvitationStatus::Exhausted;
                return Ok(Json(ValidateInvitationResponse {
                    valid: false,
                    invitation: Some(invitation),
                    observer_token: None,
                    session: None,
                }));
            }
        }
        
        // Extract IP and User-Agent
        let ip_address = headers
            .get("x-forwarded-for")
            .and_then(|v| v.to_str().ok())
            .map(|s| s.to_string());
        
        let user_agent = headers
            .get("user-agent")
            .and_then(|v| v.to_str().ok())
            .map(|s| s.to_string());
        
        // Create observer session
        let session = state
            .create_observer_session(
                &invitation,
                &req.name,
                req.email.as_deref(),
                ip_address,
                user_agent,
            )
            .await
            .map_err(|e| {
                error!("Failed to create observer session: {}", e);
                StatusCode::INTERNAL_SERVER_ERROR
            })?;
        
        // Create JWT token
        let token = state.create_observer_token(&session).map_err(|e| {
            error!("Failed to create observer token: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
        
        Ok(Json(ValidateInvitationResponse {
            valid: true,
            invitation: Some(invitation),
            observer_token: Some(token),
            session: Some(session),
        }))
    } else {
        Ok(Json(ValidateInvitationResponse {
            valid: false,
            invitation: None,
            observer_token: None,
            session: None,
        }))
    }
}

async fn contribute_word(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(req): Json<ContributeWordRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Extract and validate observer token
    let auth_header = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let claims = state
        .validate_observer_token(token)
        .map_err(|_| StatusCode::UNAUTHORIZED)?;
    
    // Check permission
    if !claims.permissions.contains(&Permission::ContributeWords) {
        return Err(StatusCode::FORBIDDEN);
    }
    
    // Create contribution
    let contribution = Contribution {
        contribution_id: Uuid::new_v4().to_string(),
        student_id: claims.student_id,
        observer_id: claims.sub.clone(),
        observer_name: "Observer".to_string(), // Would get from session
        contribution_type: ContributionType::Word,
        status: ContributionStatus::Pending,
        content: ContributionContent::Word(WordContribution {
            traditional: req.traditional,
            simplified: req.simplified,
            pinyin: req.pinyin,
            english: req.english,
            category: req.category,
            example_sentence: req.example_sentence,
            notes: req.notes,
        }),
        created_at: Utc::now(),
        processed_at: None,
        approved_at: None,
        rejection_reason: None,
    };
    
    state.store_contribution(&contribution).await.map_err(|e| {
        error!("Failed to store contribution: {}", e);
        StatusCode::INTERNAL_SERVER_ERROR
    })?;
    
    Ok(Json(serde_json::json!({
        "success": true,
        "contribution_id": contribution.contribution_id,
        "message": "Word contribution submitted successfully"
    })))
}

async fn upload_media(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(req): Json<UploadMediaRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Extract and validate observer token
    let auth_header = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let claims = state
        .validate_observer_token(token)
        .map_err(|_| StatusCode::UNAUTHORIZED)?;
    
    // Check permission
    if !claims.permissions.contains(&Permission::UploadMedia) {
        return Err(StatusCode::FORBIDDEN);
    }
    
    // Decode base64 content
    let content_bytes = STANDARD
        .decode(&req.base64_content)
        .map_err(|_| StatusCode::BAD_REQUEST)?;
    
    let content_size = content_bytes.len() as u64;
    
    // Upload to S3
    let s3_key = format!(
        "contributions/{}/{}/{}",
        claims.student_id,
        claims.sub,
        Uuid::new_v4()
    );
    
    state.s3
        .put_object()
        .bucket("mandarin-garden-media")
        .key(&s3_key)
        .body(content_bytes.into())
        .content_type(&req.media_type)
        .send()
        .await
        .map_err(|e| {
            error!("Failed to upload to S3: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    // Create contribution based on media type
    let content = if req.media_type.starts_with("image/") {
        ContributionContent::Photo(PhotoContribution {
            s3_key: s3_key.clone(),
            mime_type: req.media_type.clone(),
            size_bytes: content_size,
            description: req.description.clone(),
            extracted_text: None,
            location: req.location,
        })
    } else if req.media_type.starts_with("video/") {
        ContributionContent::Video(VideoContribution {
            s3_key: s3_key.clone(),
            mime_type: req.media_type.clone(),
            size_bytes: content_size,
            duration_seconds: 0, // Would extract from metadata
            description: req.description.clone(),
            transcription: None,
        })
    } else if req.media_type.starts_with("audio/") {
        ContributionContent::Audio(AudioContribution {
            s3_key: s3_key.clone(),
            mime_type: req.media_type.clone(),
            size_bytes: content_size,
            duration_seconds: 0, // Would extract from metadata
            description: req.description.clone(),
            transcription: None,
        })
    } else {
        return Err(StatusCode::UNSUPPORTED_MEDIA_TYPE);
    };
    
    let contribution_type = match content {
        ContributionContent::Photo(_) => ContributionType::Photo,
        ContributionContent::Video(_) => ContributionType::Video,
        ContributionContent::Audio(_) => ContributionType::Audio,
        _ => ContributionType::Photo,
    };
    
    let contribution = Contribution {
        contribution_id: Uuid::new_v4().to_string(),
        student_id: claims.student_id,
        observer_id: claims.sub.clone(),
        observer_name: "Observer".to_string(),
        contribution_type,
        status: ContributionStatus::Processing,
        content,
        created_at: Utc::now(),
        processed_at: None,
        approved_at: None,
        rejection_reason: None,
    };
    
    state.store_contribution(&contribution).await.map_err(|e| {
        error!("Failed to store contribution: {}", e);
        StatusCode::INTERNAL_SERVER_ERROR
    })?;
    
    Ok(Json(serde_json::json!({
        "success": true,
        "contribution_id": contribution.contribution_id,
        "s3_key": s3_key,
        "message": "Media uploaded successfully"
    })))
}

async fn get_student_progress(
    State(state): State<Arc<AppState>>,
    Path(student_id): Path<String>,
    headers: HeaderMap,
) -> Result<impl IntoResponse, StatusCode> {
    // Extract and validate observer token
    let auth_header = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let claims = state
        .validate_observer_token(token)
        .map_err(|_| StatusCode::UNAUTHORIZED)?;
    
    // Check permission and student match
    if !claims.permissions.contains(&Permission::ViewProgress) {
        return Err(StatusCode::FORBIDDEN);
    }
    
    if claims.student_id != student_id {
        return Err(StatusCode::FORBIDDEN);
    }
    
    // TODO: Get actual progress from DynamoDB
    // For now, return mock data
    let progress = StudentProgressResponse {
        student_id: student_id.clone(),
        student_name: "Test Student".to_string(),
        total_words_learned: 127,
        current_streak: 7,
        accuracy_average: 0.82,
        last_session: Some(Utc::now() - Duration::hours(3)),
        tree_level: 3,
        flowers_earned: 42,
        weekly_progress: vec![
            DailyProgress {
                date: "2024-01-15".to_string(),
                words_practiced: 10,
                accuracy: 0.75,
                time_spent_minutes: 15,
            },
            DailyProgress {
                date: "2024-01-16".to_string(),
                words_practiced: 12,
                accuracy: 0.80,
                time_spent_minutes: 18,
            },
            DailyProgress {
                date: "2024-01-17".to_string(),
                words_practiced: 8,
                accuracy: 0.85,
                time_spent_minutes: 12,
            },
        ],
    };
    
    Ok(Json(progress))
}

async fn list_contributions(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<HashMap<String, String>>,
) -> Result<impl IntoResponse, StatusCode> {
    // Extract and validate observer token
    let auth_header = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let claims = state
        .validate_observer_token(token)
        .map_err(|_| StatusCode::UNAUTHORIZED)?;
    
    // Query contributions for this observer
    let result = state.dynamodb
        .query()
        .table_name("TaiwanMandarinContributions")
        .index_name("GSI2")
        .key_condition_expression("GSI2PK = :pk")
        .expression_attribute_values(":pk", AttributeValue::S(format!("OBSERVER#{}", claims.sub)))
        .limit(20)
        .send()
        .await
        .map_err(|e| {
            error!("Failed to query contributions: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    let contributions = vec![]; // Would parse from result.items()
    
    Ok(Json(serde_json::json!({
        "contributions": contributions,
        "total": 0
    })))
}

async fn health_check() -> impl IntoResponse {
    (StatusCode::OK, "Observer Service Healthy")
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
                .add_directive("observer_service=info".parse()?),
        )
        .json()
        .init();
    
    // Load environment variables
    dotenvy::dotenv().ok();
    
    info!("Starting Observer Service");
    
    // Create app state
    let state = Arc::new(AppState::new().await?);
    
    // Build router
    let app = Router::new()
        .route("/health", get(health_check))
        .route("/api/invite/create", post(create_invitation))
        .route("/api/invite/validate/:code", post(validate_invitation))
        .route("/api/observe/contribute/word", post(contribute_word))
        .route("/api/observe/contribute/media", post(upload_media))
        .route("/api/observe/student/:id/progress", get(get_student_progress))
        .route("/api/observe/contributions", get(list_contributions))
        .layer(CorsLayer::permissive())
        .with_state(state);
    
    // Start server
    let listener = tokio::net::TcpListener::bind("0.0.0.0:3004").await?;
    info!("Observer Service listening on :3004");
    
    axum::serve(listener, app).await?;
    
    Ok(())
}