use anyhow::Result;
use axum::{
    extract::{Json, Path, State},
    http::{HeaderMap, StatusCode},
    response::IntoResponse,
    routing::{delete, get, post},
    Router,
};
use aws_sdk_cognitoidentityprovider::{
    types::{AttributeType, AuthFlowType, ChallengeNameType},
    Client as CognitoClient,
};
use aws_sdk_dynamodb::{types::AttributeValue, Client as DynamoClient};
use aws_sdk_secretsmanager::Client as SecretsClient;
use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tower_http::cors::CorsLayer;
use tracing::{error, info, warn};
use uuid::Uuid;
use validator::Validate;

// ========================================
// Data Models
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
struct RegisterRequest {
    #[validate(email)]
    email: String,
    #[validate(length(min = 8))]
    password: String,
    source_languages: Vec<String>,
    subscription_tier: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct LoginRequest {
    email: String,
    password: String,
    device_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct RefreshRequest {
    refresh_token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AuthResponse {
    access_token: String,
    refresh_token: String,
    expires_in: i64,
    user_id: String,
    email: String,
    subscription_tier: String,
    nats_credentials: Option<NATSCredentials>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct NATSCredentials {
    url: String,
    user: String,
    password: String,
    jwt: String,
    account: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct JWTClaims {
    sub: String,        // user_id
    email: String,
    tier: String,       // subscription tier
    quota: u32,         // monthly quota
    permissions: Vec<String>,
    exp: usize,
    iat: usize,
    iss: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ObserverClaims {
    sub: String,        // observer_id
    student_id: String, // student being observed
    invitation_code: String,
    permissions: Vec<String>,
    role: String,       // teacher, friend, parent, tutor
    exp: usize,
    iat: usize,
    iss: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct UserProfile {
    user_id: String,
    email: String,
    subscription_tier: String,
    source_languages: Vec<String>,
    created_at: String,
    updated_at: String,
    usage_quota: u32,
    current_usage: u32,
    devices: Vec<DeviceInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct DeviceInfo {
    device_id: String,
    device_name: String,
    last_seen: String,
    platform: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct NATSAccountConfig {
    account_id: String,
    user_id: String,
    max_connections: u32,
    max_subscriptions: u32,
    max_payload_size: u64,
    max_storage: u64,
    subjects: SubjectPermissions,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct SubjectPermissions {
    publish: Vec<String>,
    subscribe: Vec<String>,
}

// ========================================
// Application State
// ========================================

#[derive(Clone)]
struct AppState {
    cognito: CognitoClient,
    dynamodb: DynamoClient,
    secrets: SecretsClient,
    nats_client: async_nats::Client,
    jwt_secret: String,
    nats_url: String,
    user_pool_id: String,
    client_id: String,
    client_secret: String,
}

impl AppState {
    async fn new() -> Result<Self> {
        let config = aws_config::load_from_env().await;
        let cognito = CognitoClient::new(&config);
        let dynamodb = DynamoClient::new(&config);
        let secrets = SecretsClient::new(&config);

        // Load JWT secret from Secrets Manager
        let jwt_secret_response = secrets
            .get_secret_value()
            .secret_id("mandarin-garden/jwt-secret")
            .send()
            .await?;
        let jwt_secret = jwt_secret_response
            .secret_string()
            .unwrap_or("")
            .to_string();

        // Load Cognito credentials
        let cognito_secret = secrets
            .get_secret_value()
            .secret_id("mandarin-garden/cognito-credentials")
            .send()
            .await?;
        let cognito_creds: serde_json::Value =
            serde_json::from_str(cognito_secret.secret_string().unwrap_or("{}"))?;

        // Connect to NATS
        let nats_url = std::env::var("NATS_URL")
            .unwrap_or_else(|_| "nats://nats-cluster:4222".to_string());
        let nats_client = async_nats::connect(&nats_url).await?;

        Ok(Self {
            cognito,
            dynamodb,
            secrets,
            nats_client,
            jwt_secret,
            nats_url,
            user_pool_id: cognito_creds["user_pool_id"]
                .as_str()
                .unwrap_or("")
                .to_string(),
            client_id: cognito_creds["client_id"]
                .as_str()
                .unwrap_or("")
                .to_string(),
            client_secret: cognito_creds["client_secret"]
                .as_str()
                .unwrap_or("")
                .to_string(),
        })
    }

    // Generate JWT token
    fn generate_jwt(&self, user_id: &str, email: &str, tier: &str) -> Result<String> {
        let now = Utc::now();
        let exp = now + Duration::hours(24);

        let claims = JWTClaims {
            sub: user_id.to_string(),
            email: email.to_string(),
            tier: tier.to_string(),
            quota: self.get_quota_for_tier(tier),
            permissions: self.get_permissions_for_tier(tier),
            exp: exp.timestamp() as usize,
            iat: now.timestamp() as usize,
            iss: "mandarin-garden-auth".to_string(),
        };

        let token = encode(
            &Header::new(Algorithm::HS256),
            &claims,
            &EncodingKey::from_secret(self.jwt_secret.as_bytes()),
        )?;

        Ok(token)
    }

    // Validate JWT token
    fn validate_jwt(&self, token: &str) -> Result<JWTClaims> {
        let validation = Validation::new(Algorithm::HS256);
        let token_data = decode::<JWTClaims>(
            token,
            &DecodingKey::from_secret(self.jwt_secret.as_bytes()),
            &validation,
        )?;

        Ok(token_data.claims)
    }

    // Get quota based on subscription tier
    fn get_quota_for_tier(&self, tier: &str) -> u32 {
        match tier {
            "starter" => 10_000,
            "pro" => 50_000,
            "premium" => 1_000_000,
            _ => 5_000,
        }
    }

    // Get permissions based on subscription tier
    fn get_permissions_for_tier(&self, tier: &str) -> Vec<String> {
        match tier {
            "premium" => vec![
                "llm.claude".to_string(),
                "llm.gpt4".to_string(),
                "tts.premium".to_string(),
                "analysis.advanced".to_string(),
            ],
            "pro" => vec![
                "llm.claude".to_string(),
                "tts.standard".to_string(),
                "analysis.standard".to_string(),
            ],
            _ => vec!["llm.basic".to_string(), "tts.basic".to_string()],
        }
    }

    // Create NATS account for user
    async fn create_nats_account(&self, user_id: &str, tier: &str) -> Result<NATSAccountConfig> {
        let account_id = format!("USER_{}", user_id);

        let config = NATSAccountConfig {
            account_id: account_id.clone(),
            user_id: user_id.to_string(),
            max_connections: match tier {
                "premium" => 10,
                "pro" => 5,
                _ => 2,
            },
            max_subscriptions: match tier {
                "premium" => 1000,
                "pro" => 500,
                _ => 100,
            },
            max_payload_size: 1_048_576, // 1MB
            max_storage: match tier {
                "premium" => 10_737_418_240, // 10GB
                "pro" => 5_368_709_120,      // 5GB
                _ => 1_073_741_824,          // 1GB
            },
            subjects: SubjectPermissions {
                publish: vec![
                    format!("learning.{}.>", user_id),
                    format!("progress.{}.>", user_id),
                    format!("metrics.{}.>", user_id),
                ],
                subscribe: vec![
                    format!("learning.{}.>", user_id),
                    format!("progress.{}.>", user_id),
                    format!("metrics.{}.>", user_id),
                    "system.announcements".to_string(),
                ],
            },
        };

        // Store NATS account configuration in DynamoDB
        self.store_nats_account(&config).await?;

        Ok(config)
    }

    // Store NATS account in DynamoDB
    async fn store_nats_account(&self, config: &NATSAccountConfig) -> Result<()> {
        let item = vec![
            (
                "PK".to_string(),
                AttributeValue::S(format!("USER#{}", config.user_id)),
            ),
            (
                "SK".to_string(),
                AttributeValue::S("NATS_ACCOUNT".to_string()),
            ),
            (
                "account_id".to_string(),
                AttributeValue::S(config.account_id.clone()),
            ),
            (
                "max_connections".to_string(),
                AttributeValue::N(config.max_connections.to_string()),
            ),
            (
                "max_subscriptions".to_string(),
                AttributeValue::N(config.max_subscriptions.to_string()),
            ),
            (
                "max_payload_size".to_string(),
                AttributeValue::N(config.max_payload_size.to_string()),
            ),
            (
                "max_storage".to_string(),
                AttributeValue::N(config.max_storage.to_string()),
            ),
            (
                "subjects".to_string(),
                AttributeValue::S(serde_json::to_string(&config.subjects)?),
            ),
            (
                "updated_at".to_string(),
                AttributeValue::S(Utc::now().to_rfc3339()),
            ),
        ];

        self.dynamodb
            .put_item()
            .table_name("TaiwanMandarinUsers")
            .set_item(Some(item.into_iter().collect()))
            .send()
            .await?;

        Ok(())
    }

    // Generate NATS credentials for device
    async fn generate_nats_credentials(
        &self,
        user_id: &str,
        device_id: &str,
    ) -> Result<NATSCredentials> {
        // Generate unique credentials for this device
        let nats_user = format!("{}_{}", user_id, device_id);
        let nats_password = Uuid::new_v4().to_string();

        // Generate NATS JWT for the user
        let nats_jwt = self.generate_nats_jwt(user_id)?;

        let credentials = NATSCredentials {
            url: self.nats_url.clone(),
            user: nats_user.clone(),
            password: nats_password.clone(),
            jwt: nats_jwt,
            account: format!("USER_{}", user_id),
        };

        // Store device credentials in DynamoDB
        self.store_device_credentials(user_id, device_id, &credentials)
            .await?;

        Ok(credentials)
    }

    // Generate NATS JWT token
    fn generate_nats_jwt(&self, user_id: &str) -> Result<String> {
        // This would integrate with NATS JWT authentication
        // For now, returning a placeholder
        Ok(format!("nats_jwt_{}", user_id))
    }

    // Store device credentials
    async fn store_device_credentials(
        &self,
        user_id: &str,
        device_id: &str,
        credentials: &NATSCredentials,
    ) -> Result<()> {
        let item = vec![
            (
                "PK".to_string(),
                AttributeValue::S(format!("USER#{}", user_id)),
            ),
            (
                "SK".to_string(),
                AttributeValue::S(format!("DEVICE#{}", device_id)),
            ),
            (
                "nats_user".to_string(),
                AttributeValue::S(credentials.user.clone()),
            ),
            (
                "nats_password".to_string(),
                AttributeValue::S(credentials.password.clone()),
            ),
            (
                "created_at".to_string(),
                AttributeValue::S(Utc::now().to_rfc3339()),
            ),
        ];

        self.dynamodb
            .put_item()
            .table_name("TaiwanMandarinUsers")
            .set_item(Some(item.into_iter().collect()))
            .send()
            .await?;

        Ok(())
    }
    
    // Create trial user
    async fn create_trial_user(&self, device_id: &str, languages: Vec<String>) -> Result<TrialUser> {
        let trial_id = format!("TRIAL_{}", Uuid::new_v4());
        let now = Utc::now();
        let expires_at = now + Duration::hours(1);
        
        let trial_user = TrialUser {
            trial_id: trial_id.clone(),
            device_id: device_id.to_string(),
            created_at: now.to_rfc3339(),
            expires_at: expires_at.to_rfc3339(),
            words_completed: 0,
            source_languages: languages.clone(),
            converted: false,
        };
        
        // Store in memory cache
        {
            let mut trials = self.trial_users.write().await;
            trials.insert(trial_id.clone(), trial_user.clone());
        }
        
        // Store in DynamoDB with TTL
        let item = vec![
            ("PK".to_string(), AttributeValue::S(format!("TRIAL#{}", trial_id))),
            ("SK".to_string(), AttributeValue::S("METADATA".to_string())),
            ("trial_id".to_string(), AttributeValue::S(trial_id.clone())),
            ("device_id".to_string(), AttributeValue::S(device_id.to_string())),
            ("created_at".to_string(), AttributeValue::S(now.to_rfc3339())),
            ("expires_at".to_string(), AttributeValue::S(expires_at.to_rfc3339())),
            ("ttl".to_string(), AttributeValue::N(expires_at.timestamp().to_string())),
            ("words_completed".to_string(), AttributeValue::N("0".to_string())),
            ("source_languages".to_string(), AttributeValue::Ss(languages)),
            ("converted".to_string(), AttributeValue::Bool(false)),
        ];
        
        self.dynamodb
            .put_item()
            .table_name("TaiwanMandarinUsers")
            .set_item(Some(item.into_iter().collect()))
            .send()
            .await?;
        
        // Publish trial started event
        let event = EventBuilder::trial_event(trial_id.clone(), device_id.to_string())
            .trial_started("backend".to_string(), trial_user.source_languages.clone());
        
        let subject = SubjectBuilder::trial(device_id, "started");
        let payload = event.to_bytes()?;
        
        self.nats_client
            .publish(subject, payload.into())
            .await?;
        
        Ok(trial_user)
    }
    
    // Convert trial to registered user
    async fn convert_trial_user(
        &self,
        trial_id: &str,
        email: &str,
        password: &str,
        tier: &str,
    ) -> Result<String> {
        // Get trial user
        let trial_user = {
            let trials = self.trial_users.read().await;
            trials.get(trial_id).cloned()
        }.ok_or_else(|| anyhow::anyhow!("Trial user not found"))?;
        
        // Create permanent user
        let user_id = Uuid::new_v4().to_string();
        
        // Register in Cognito
        self.cognito
            .admin_create_user()
            .user_pool_id(&self.user_pool_id)
            .username(email)
            .user_attributes(
                AttributeType::builder()
                    .name("email")
                    .value(email)
                    .build()
                    .unwrap(),
            )
            .user_attributes(
                AttributeType::builder()
                    .name("custom:user_id")
                    .value(&user_id)
                    .build()
                    .unwrap(),
            )
            .user_attributes(
                AttributeType::builder()
                    .name("custom:trial_id")
                    .value(trial_id)
                    .build()
                    .unwrap(),
            )
            .temporary_password(password)
            .message_action("SUPPRESS")
            .send()
            .await?;
        
        // Set permanent password
        self.cognito
            .admin_set_user_password()
            .user_pool_id(&self.user_pool_id)
            .username(email)
            .password(password)
            .permanent(true)
            .send()
            .await?;
        
        // Migrate trial data to permanent user
        self.migrate_trial_data(trial_id, &user_id).await?;
        
        // Mark trial as converted
        self.dynamodb
            .update_item()
            .table_name("TaiwanMandarinUsers")
            .key("PK", AttributeValue::S(format!("TRIAL#{}", trial_id)))
            .key("SK", AttributeValue::S("METADATA".to_string()))
            .update_expression("SET converted = :true, user_id = :uid")
            .expression_attribute_values(":true", AttributeValue::Bool(true))
            .expression_attribute_values(":uid", AttributeValue::S(user_id.clone()))
            .send()
            .await?;
        
        // Remove from cache
        {
            let mut trials = self.trial_users.write().await;
            trials.remove(trial_id);
        }
        
        Ok(user_id)
    }
    
    // Migrate trial data to permanent user
    async fn migrate_trial_data(&self, trial_id: &str, user_id: &str) -> Result<()> {
        // Query all trial events
        let result = self.dynamodb
            .query()
            .table_name("TaiwanMandarinEvents")
            .key_condition_expression("PK = :pk")
            .expression_attribute_values(":pk", AttributeValue::S(format!("TRIAL#{}", trial_id)))
            .send()
            .await?;
        
        // Re-write events with new user_id
        if let Some(items) = result.items() {
            for item in items {
                let mut new_item = item.clone();
                new_item.insert("PK".to_string(), AttributeValue::S(format!("USER#{}", user_id)));
                
                self.dynamodb
                    .put_item()
                    .table_name("TaiwanMandarinEvents")
                    .set_item(Some(new_item))
                    .send()
                    .await?;
            }
        }
        
        Ok(())
    }
}

// ========================================
// API Handlers
// ========================================

async fn register_handler(
    State(state): State<Arc<AppState>>,
    Json(request): Json<RegisterRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Validate request
    request.validate().map_err(|_| StatusCode::BAD_REQUEST)?;

    let user_id = Uuid::new_v4().to_string();
    let tier = request.subscription_tier.unwrap_or("starter".to_string());

    // Create Cognito user
    let cognito_result = state
        .cognito
        .admin_create_user()
        .user_pool_id(&state.user_pool_id)
        .username(&request.email)
        .user_attributes(
            AttributeType::builder()
                .name("email")
                .value(&request.email)
                .build()
                .unwrap(),
        )
        .user_attributes(
            AttributeType::builder()
                .name("custom:user_id")
                .value(&user_id)
                .build()
                .unwrap(),
        )
        .user_attributes(
            AttributeType::builder()
                .name("custom:subscription_tier")
                .value(&tier)
                .build()
                .unwrap(),
        )
        .user_attributes(
            AttributeType::builder()
                .name("custom:source_languages")
                .value(&request.source_languages.join(","))
                .build()
                .unwrap(),
        )
        .temporary_password(&request.password)
        .message_action("SUPPRESS")
        .send()
        .await;

    if let Err(e) = cognito_result {
        error!("Failed to create Cognito user: {}", e);
        return Err(StatusCode::INTERNAL_SERVER_ERROR);
    }

    // Set permanent password
    let _ = state
        .cognito
        .admin_set_user_password()
        .user_pool_id(&state.user_pool_id)
        .username(&request.email)
        .password(&request.password)
        .permanent(true)
        .send()
        .await;

    // Create NATS account
    let nats_account = state
        .create_nats_account(&user_id, &tier)
        .await
        .map_err(|e| {
            error!("Failed to create NATS account: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;

    // Store user in DynamoDB
    let user_item = vec![
        (
            "PK".to_string(),
            AttributeValue::S(format!("USER#{}", user_id)),
        ),
        ("SK".to_string(), AttributeValue::S("PROFILE".to_string())),
        ("user_id".to_string(), AttributeValue::S(user_id.clone())),
        (
            "email".to_string(),
            AttributeValue::S(request.email.clone()),
        ),
        (
            "subscription_tier".to_string(),
            AttributeValue::S(tier.clone()),
        ),
        (
            "source_languages".to_string(),
            AttributeValue::Ss(request.source_languages),
        ),
        (
            "created_at".to_string(),
            AttributeValue::S(Utc::now().to_rfc3339()),
        ),
        (
            "updated_at".to_string(),
            AttributeValue::S(Utc::now().to_rfc3339()),
        ),
        ("GSI1PK".to_string(), AttributeValue::S(request.email.clone())),
        (
            "GSI1SK".to_string(),
            AttributeValue::S(Utc::now().to_rfc3339()),
        ),
    ];

    state
        .dynamodb
        .put_item()
        .table_name("TaiwanMandarinUsers")
        .set_item(Some(user_item.into_iter().collect()))
        .send()
        .await
        .map_err(|e| {
            error!("Failed to store user in DynamoDB: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;

    // Generate JWT token
    let access_token = state
        .generate_jwt(&user_id, &request.email, &tier)
        .map_err(|e| {
            error!("Failed to generate JWT: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;

    let refresh_token = Uuid::new_v4().to_string();

    // Generate NATS credentials for initial device
    let nats_credentials = state
        .generate_nats_credentials(&user_id, "initial")
        .await
        .ok();

    let response = AuthResponse {
        access_token,
        refresh_token,
        expires_in: 86400, // 24 hours
        user_id,
        email: request.email,
        subscription_tier: tier,
        nats_credentials,
    };

    Ok(Json(response))
}

async fn login_handler(
    State(state): State<Arc<AppState>>,
    Json(request): Json<LoginRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Authenticate with Cognito
    let auth_result = state
        .cognito
        .admin_initiate_auth()
        .user_pool_id(&state.user_pool_id)
        .client_id(&state.client_id)
        .auth_flow(AuthFlowType::AdminUserPasswordAuth)
        .auth_parameters("USERNAME", &request.email)
        .auth_parameters("PASSWORD", &request.password)
        .send()
        .await;

    let auth_response = match auth_result {
        Ok(response) => response,
        Err(e) => {
            warn!("Authentication failed for {}: {}", request.email, e);
            return Err(StatusCode::UNAUTHORIZED);
        }
    };

    // Handle challenge if needed
    if let Some(challenge) = auth_response.challenge_name() {
        if challenge == &ChallengeNameType::NewPasswordRequired {
            return Err(StatusCode::PRECONDITION_REQUIRED);
        }
    }

    // Get user attributes from Cognito
    let user_result = state
        .cognito
        .admin_get_user()
        .user_pool_id(&state.user_pool_id)
        .username(&request.email)
        .send()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let mut user_id = String::new();
    let mut tier = "starter".to_string();

    for attr in user_result.user_attributes() {
        match attr.name().as_str() {
            "custom:user_id" => user_id = attr.value().unwrap_or("").to_string(),
            "custom:subscription_tier" => tier = attr.value().unwrap_or("starter").to_string(),
            _ => {}
        }
    }

    if user_id.is_empty() {
        user_id = Uuid::new_v4().to_string();
    }

    // Generate JWT token
    let access_token = state
        .generate_jwt(&user_id, &request.email, &tier)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let refresh_token = auth_response
        .authentication_result()
        .and_then(|r| r.refresh_token())
        .unwrap_or("")
        .to_string();

    // Generate NATS credentials if device_id provided
    let nats_credentials = if let Some(device_id) = request.device_id {
        state
            .generate_nats_credentials(&user_id, &device_id)
            .await
            .ok()
    } else {
        None
    };

    let response = AuthResponse {
        access_token,
        refresh_token,
        expires_in: 86400,
        user_id,
        email: request.email,
        subscription_tier: tier,
        nats_credentials,
    };

    Ok(Json(response))
}

async fn refresh_handler(
    State(state): State<Arc<AppState>>,
    Json(request): Json<RefreshRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Refresh token with Cognito
    let auth_result = state
        .cognito
        .admin_initiate_auth()
        .user_pool_id(&state.user_pool_id)
        .client_id(&state.client_id)
        .auth_flow(AuthFlowType::RefreshTokenAuth)
        .auth_parameters("REFRESH_TOKEN", &request.refresh_token)
        .send()
        .await
        .map_err(|_| StatusCode::UNAUTHORIZED)?;

    let auth_response = auth_result
        .authentication_result()
        .ok_or(StatusCode::UNAUTHORIZED)?;

    // Decode the ID token to get user info
    let id_token = auth_response.id_token().unwrap_or("");
    
    // For simplicity, returning a basic response
    // In production, decode the ID token to get user details
    let response = serde_json::json!({
        "access_token": auth_response.access_token().unwrap_or(""),
        "expires_in": 3600
    });

    Ok(Json(response))
}

async fn get_profile_handler(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<impl IntoResponse, StatusCode> {
    // Extract and validate JWT token
    let auth_header = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;

    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(StatusCode::UNAUTHORIZED)?;

    let claims = state
        .validate_jwt(token)
        .map_err(|_| StatusCode::UNAUTHORIZED)?;

    // Get user profile from DynamoDB
    let result = state
        .dynamodb
        .get_item()
        .table_name("TaiwanMandarinUsers")
        .key("PK", AttributeValue::S(format!("USER#{}", claims.sub)))
        .key("SK", AttributeValue::S("PROFILE".to_string()))
        .send()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let item = result.item().ok_or(StatusCode::NOT_FOUND)?;

    // Get current usage
    let month_key = Utc::now().format("%Y-%m").to_string();
    let usage_result = state
        .dynamodb
        .get_item()
        .table_name("TaiwanMandarinUsage")
        .key("PK", AttributeValue::S(format!("USER#{}", claims.sub)))
        .key("SK", AttributeValue::S(format!("USAGE#{}", month_key)))
        .send()
        .await
        .ok();

    let current_usage = usage_result
        .and_then(|r| r.item())
        .and_then(|item| item.get("total_tokens"))
        .and_then(|v| v.as_n().ok())
        .and_then(|n| n.parse::<u32>().ok())
        .unwrap_or(0);

    let profile = UserProfile {
        user_id: claims.sub,
        email: claims.email,
        subscription_tier: claims.tier,
        source_languages: item
            .get("source_languages")
            .and_then(|v| v.as_ss().ok())
            .unwrap_or(&vec![])
            .clone(),
        created_at: item
            .get("created_at")
            .and_then(|v| v.as_s().ok())
            .unwrap_or("")
            .to_string(),
        updated_at: item
            .get("updated_at")
            .and_then(|v| v.as_s().ok())
            .unwrap_or("")
            .to_string(),
        usage_quota: claims.quota,
        current_usage,
        devices: vec![], // Would populate from device records
    };

    Ok(Json(profile))
}

async fn get_nats_credentials_handler(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(device_id): Path<String>,
) -> Result<impl IntoResponse, StatusCode> {
    // Extract and validate JWT token
    let auth_header = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;

    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(StatusCode::UNAUTHORIZED)?;

    let claims = state
        .validate_jwt(token)
        .map_err(|_| StatusCode::UNAUTHORIZED)?;

    // Generate NATS credentials for device
    let credentials = state
        .generate_nats_credentials(&claims.sub, &device_id)
        .await
        .map_err(|e| {
            error!("Failed to generate NATS credentials: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;

    Ok(Json(credentials))
}

async fn start_trial_handler(
    State(state): State<Arc<AppState>>,
    Json(request): Json<TrialStartRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Create trial user
    let trial_user = state
        .create_trial_user(&request.device_id, request.source_languages)
        .await
        .map_err(|e| {
            error!("Failed to create trial user: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    // Generate temporary JWT token (1 hour)
    let access_token = state
        .generate_jwt_with_expiry(
            &trial_user.trial_id,
            "trial@taiwan-mandarin.com",
            "trial",
            Duration::hours(1),
        )
        .map_err(|e| {
            error!("Failed to generate trial JWT: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    // Generate NATS credentials for trial
    let nats_credentials = state
        .generate_nats_credentials(&trial_user.trial_id, &request.device_id)
        .await
        .ok();
    
    let response = TrialResponse {
        trial_id: trial_user.trial_id,
        access_token,
        expires_in: 3600, // 1 hour
        words_remaining: 5, // Trial limit
        nats_credentials,
    };
    
    Ok(Json(response))
}

async fn convert_trial_handler(
    State(state): State<Arc<AppState>>,
    Json(request): Json<TrialConvertRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Convert trial to registered user
    let user_id = state
        .convert_trial_user(
            &request.trial_id,
            &request.email,
            &request.password,
            &request.subscription_tier.unwrap_or("starter".to_string()),
        )
        .await
        .map_err(|e| {
            error!("Failed to convert trial user: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    // Generate permanent JWT token
    let tier = request.subscription_tier.unwrap_or("starter".to_string());
    let access_token = state
        .generate_jwt(&user_id, &request.email, &tier)
        .map_err(|e| {
            error!("Failed to generate JWT: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    let refresh_token = Uuid::new_v4().to_string();
    
    let response = AuthResponse {
        access_token,
        refresh_token,
        expires_in: 86400, // 24 hours
        user_id,
        email: request.email,
        subscription_tier: tier,
        nats_credentials: None,
    };
    
    Ok(Json(response))
}

async fn delete_account_handler(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<impl IntoResponse, StatusCode> {
    // Extract and validate JWT token
    let auth_header = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;

    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(StatusCode::UNAUTHORIZED)?;

    let claims = state
        .validate_jwt(token)
        .map_err(|_| StatusCode::UNAUTHORIZED)?;

    // Delete from Cognito
    let _ = state
        .cognito
        .admin_delete_user()
        .user_pool_id(&state.user_pool_id)
        .username(&claims.email)
        .send()
        .await;

    // Mark as deleted in DynamoDB (soft delete for GDPR compliance)
    let _ = state
        .dynamodb
        .update_item()
        .table_name("TaiwanMandarinUsers")
        .key("PK", AttributeValue::S(format!("USER#{}", claims.sub)))
        .key("SK", AttributeValue::S("PROFILE".to_string()))
        .update_expression("SET deleted = :true, deleted_at = :now")
        .expression_attribute_values(":true", AttributeValue::Bool(true))
        .expression_attribute_values(":now", AttributeValue::S(Utc::now().to_rfc3339()))
        .send()
        .await;

    Ok(StatusCode::NO_CONTENT)
}

async fn health_check() -> impl IntoResponse {
    (StatusCode::OK, "Healthy")
}

// ========================================
// Observer Token Validation
// ========================================

#[derive(Debug, Deserialize)]
struct ValidateObserverRequest {
    token: String,
}

#[derive(Debug, Serialize)]
struct ValidateObserverResponse {
    valid: bool,
    observer_id: Option<String>,
    student_id: Option<String>,
    permissions: Vec<String>,
    role: Option<String>,
    expires_at: Option<i64>,
}

async fn validate_observer_token(
    State(state): State<Arc<AppState>>,
    Json(req): Json<ValidateObserverRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Validate observer token
    let validation = Validation::default();
    
    match decode::<ObserverClaims>(
        &req.token,
        &DecodingKey::from_secret(state.jwt_secret.as_bytes()),
        &validation,
    ) {
        Ok(token_data) => {
            let claims = token_data.claims;
            
            // Check if token is expired
            let now = Utc::now().timestamp() as usize;
            if claims.exp < now {
                return Ok(Json(ValidateObserverResponse {
                    valid: false,
                    observer_id: None,
                    student_id: None,
                    permissions: vec![],
                    role: None,
                    expires_at: None,
                }));
            }
            
            Ok(Json(ValidateObserverResponse {
                valid: true,
                observer_id: Some(claims.sub),
                student_id: Some(claims.student_id),
                permissions: claims.permissions,
                role: Some(claims.role),
                expires_at: Some(claims.exp as i64),
            }))
        }
        Err(_) => {
            Ok(Json(ValidateObserverResponse {
                valid: false,
                observer_id: None,
                student_id: None,
                permissions: vec![],
                role: None,
                expires_at: None,
            }))
        }
    }
}

#[derive(Debug, Deserialize)]
struct ConvertObserverRequest {
    observer_token: String,
    email: String,
    password: String,
    name: String,
}

async fn convert_observer_to_user(
    State(state): State<Arc<AppState>>,
    Json(req): Json<ConvertObserverRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Validate observer token first
    let validation = Validation::default();
    let token_data = decode::<ObserverClaims>(
        &req.observer_token,
        &DecodingKey::from_secret(state.jwt_secret.as_bytes()),
        &validation,
    ).map_err(|_| StatusCode::UNAUTHORIZED)?;
    
    let observer_claims = token_data.claims;
    
    // Create new user account
    let user_id = Uuid::new_v4().to_string();
    
    // Store in DynamoDB
    let item = vec![
        ("PK".to_string(), AttributeValue::S(format!("USER#{}", user_id))),
        ("SK".to_string(), AttributeValue::S("PROFILE".to_string())),
        ("user_id".to_string(), AttributeValue::S(user_id.clone())),
        ("email".to_string(), AttributeValue::S(req.email.clone())),
        ("name".to_string(), AttributeValue::S(req.name.clone())),
        ("subscription_tier".to_string(), AttributeValue::S("starter".to_string())),
        ("source_languages".to_string(), AttributeValue::S(serde_json::to_string(&vec!["en"]).unwrap())),
        ("observer_history".to_string(), AttributeValue::S(serde_json::json!({
            "student_id": observer_claims.student_id,
            "role": observer_claims.role,
            "converted_at": Utc::now().to_rfc3339(),
        }).to_string())),
        ("created_at".to_string(), AttributeValue::S(Utc::now().to_rfc3339())),
        ("updated_at".to_string(), AttributeValue::S(Utc::now().to_rfc3339())),
    ];
    
    state.dynamodb
        .put_item()
        .table_name("TaiwanMandarinUsers")
        .set_item(Some(item.into_iter().collect()))
        .send()
        .await
        .map_err(|e| {
            error!("Failed to create user from observer: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
    
    // Create JWT tokens for new user
    let access_token = state.create_jwt(&user_id, &req.email, "starter").map_err(|e| {
        error!("Failed to create JWT: {}", e);
        StatusCode::INTERNAL_SERVER_ERROR
    })?;
    
    let refresh_token = state.create_refresh_token(&user_id).map_err(|e| {
        error!("Failed to create refresh token: {}", e);
        StatusCode::INTERNAL_SERVER_ERROR
    })?;
    
    Ok(Json(AuthResponse {
        access_token,
        refresh_token,
        expires_in: 3600,
        user_id,
        email: req.email,
        subscription_tier: "starter".to_string(),
        nats_credentials: None,
    }))
}

#[derive(Debug, Deserialize)]
struct CheckObserverPermissionsRequest {
    token: String,
    required_permission: String,
}

#[derive(Debug, Serialize)]
struct CheckObserverPermissionsResponse {
    has_permission: bool,
    all_permissions: Vec<String>,
}

async fn check_observer_permissions(
    State(state): State<Arc<AppState>>,
    Json(req): Json<CheckObserverPermissionsRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Validate observer token
    let validation = Validation::default();
    let token_data = decode::<ObserverClaims>(
        &req.token,
        &DecodingKey::from_secret(state.jwt_secret.as_bytes()),
        &validation,
    ).map_err(|_| StatusCode::UNAUTHORIZED)?;
    
    let claims = token_data.claims;
    let has_permission = claims.permissions.contains(&req.required_permission);
    
    Ok(Json(CheckObserverPermissionsResponse {
        has_permission,
        all_permissions: claims.permissions,
    }))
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
                .add_directive("auth_service=info".parse()?),
        )
        .json()
        .init();

    // Load environment variables
    dotenvy::dotenv().ok();

    info!("Starting Auth Service");

    // Create app state
    let state = Arc::new(AppState::new().await?);

    // Build router
    let app = Router::new()
        .route("/health", get(health_check))
        .route("/auth/register", post(register_handler))
        .route("/auth/login", post(login_handler))
        .route("/auth/refresh", post(refresh_handler))
        .route("/auth/profile", get(get_profile_handler))
        .route("/auth/nats-credentials/:device_id", post(get_nats_credentials_handler))
        .route("/auth/account", delete(delete_account_handler))
        .route("/auth/trial/start", post(start_trial_handler))
        .route("/auth/trial/convert", post(convert_trial_handler))
        .route("/auth/observer/validate", post(validate_observer_token))
        .route("/auth/observer/convert", post(convert_observer_to_user))
        .route("/auth/observer/permissions", post(check_observer_permissions))
        .layer(CorsLayer::permissive())
        .with_state(state);

    // Start server
    let listener = tokio::net::TcpListener::bind("0.0.0.0:3000").await?;
    info!("Auth Service listening on :3000");

    axum::serve(listener, app).await?;

    Ok(())
}