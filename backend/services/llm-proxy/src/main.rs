use anyhow::Result;
use axum::{
    extract::{Json, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response, Sse},
    routing::{get, post},
    Router,
};
use aws_sdk_dynamodb::Client as DynamoClient;
use aws_sdk_secretsmanager::Client as SecretsClient;
use chrono::Utc;
use jsonwebtoken::{decode, DecodingKey, Validation};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tower_http::cors::CorsLayer;
use tracing::{error, info, warn};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct LLMRequest {
    model: String,
    messages: Vec<Message>,
    max_tokens: Option<u32>,
    temperature: Option<f32>,
    stream: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Message {
    role: String,
    content: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct LLMResponse {
    id: String,
    choices: Vec<Choice>,
    usage: Usage,
}

#[derive(Debug, Serialize, Deserialize)]
struct Choice {
    message: Message,
    finish_reason: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct Usage {
    prompt_tokens: u32,
    completion_tokens: u32,
    total_tokens: u32,
}

#[derive(Debug, Serialize, Deserialize)]
struct Claims {
    sub: String,        // user_id
    email: String,
    tier: String,       // subscription tier
    quota: u32,         // monthly quota
    exp: usize,
}

#[derive(Clone)]
struct AppState {
    http_client: Client,
    dynamodb: DynamoClient,
    secrets: SecretsClient,
    jwt_secret: String,
    claude_api_key: String,
    openai_api_key: String,
}

impl AppState {
    async fn new() -> Result<Self> {
        let config = aws_config::load_from_env().await;
        let dynamodb = DynamoClient::new(&config);
        let secrets = SecretsClient::new(&config);
        
        // Load API keys from Secrets Manager
        let claude_secret = secrets
            .get_secret_value()
            .secret_id("claude-api-key")
            .send()
            .await?;
        let claude_api_key = claude_secret.secret_string().unwrap_or("").to_string();
        
        let openai_secret = secrets
            .get_secret_value()
            .secret_id("openai-api-key")
            .send()
            .await?;
        let openai_api_key = openai_secret.secret_string().unwrap_or("").to_string();
        
        let jwt_secret = std::env::var("JWT_SECRET")?;
        
        Ok(Self {
            http_client: Client::new(),
            dynamodb,
            secrets,
            jwt_secret,
            claude_api_key,
            openai_api_key,
        })
    }
    
    async fn validate_token(&self, auth_header: &str) -> Result<Claims> {
        let token = auth_header
            .strip_prefix("Bearer ")
            .ok_or_else(|| anyhow::anyhow!("Invalid authorization header"))?;
        
        let decoding_key = DecodingKey::from_secret(self.jwt_secret.as_bytes());
        let validation = Validation::default();
        
        let token_data = decode::<Claims>(token, &decoding_key, &validation)
            .map_err(|e| anyhow::anyhow!("Invalid token: {}", e))?;
        
        Ok(token_data.claims)
    }
    
    async fn check_and_update_quota(&self, user_id: &str, tokens: u32) -> Result<bool> {
        // Get current month key
        let month_key = Utc::now().format("%Y-%m").to_string();
        
        // Get current usage
        let result = self.dynamodb
            .get_item()
            .table_name("TaiwanMandarinUsage")
            .key("PK", aws_sdk_dynamodb::types::AttributeValue::S(format!("USER#{}", user_id)))
            .key("SK", aws_sdk_dynamodb::types::AttributeValue::S(format!("USAGE#{}", month_key)))
            .send()
            .await?;
        
        let current_usage = if let Some(item) = result.item() {
            item.get("total_tokens")
                .and_then(|v| v.as_n().ok())
                .and_then(|n| n.parse::<u32>().ok())
                .unwrap_or(0)
        } else {
            0
        };
        
        // Check if within quota (this would need to check against user's plan)
        // For now, using a simple check
        let quota = 50000; // Default quota
        if current_usage + tokens > quota {
            return Ok(false);
        }
        
        // Update usage
        self.dynamodb
            .update_item()
            .table_name("TaiwanMandarinUsage")
            .key("PK", aws_sdk_dynamodb::types::AttributeValue::S(format!("USER#{}", user_id)))
            .key("SK", aws_sdk_dynamodb::types::AttributeValue::S(format!("USAGE#{}", month_key)))
            .update_expression("ADD total_tokens :tokens, total_requests :one")
            .expression_attribute_values(":tokens", aws_sdk_dynamodb::types::AttributeValue::N(tokens.to_string()))
            .expression_attribute_values(":one", aws_sdk_dynamodb::types::AttributeValue::N("1".to_string()))
            .send()
            .await?;
        
        Ok(true)
    }
    
    async fn proxy_to_claude(&self, request: LLMRequest) -> Result<LLMResponse> {
        let url = "https://api.anthropic.com/v1/messages";
        
        let claude_request = serde_json::json!({
            "model": request.model,
            "messages": request.messages,
            "max_tokens": request.max_tokens.unwrap_or(1000),
            "temperature": request.temperature.unwrap_or(0.7),
        });
        
        let response = self.http_client
            .post(url)
            .header("x-api-key", &self.claude_api_key)
            .header("anthropic-version", "2023-06-01")
            .header("content-type", "application/json")
            .json(&claude_request)
            .send()
            .await?;
        
        if !response.status().is_success() {
            let error_text = response.text().await?;
            return Err(anyhow::anyhow!("Claude API error: {}", error_text));
        }
        
        let claude_response: serde_json::Value = response.json().await?;
        
        // Convert Claude response to unified format
        Ok(LLMResponse {
            id: Uuid::new_v4().to_string(),
            choices: vec![Choice {
                message: Message {
                    role: "assistant".to_string(),
                    content: claude_response["content"][0]["text"].as_str().unwrap_or("").to_string(),
                },
                finish_reason: "stop".to_string(),
            }],
            usage: Usage {
                prompt_tokens: claude_response["usage"]["input_tokens"].as_u64().unwrap_or(0) as u32,
                completion_tokens: claude_response["usage"]["output_tokens"].as_u64().unwrap_or(0) as u32,
                total_tokens: (claude_response["usage"]["input_tokens"].as_u64().unwrap_or(0) +
                              claude_response["usage"]["output_tokens"].as_u64().unwrap_or(0)) as u32,
            },
        })
    }
    
    async fn proxy_to_openai(&self, request: LLMRequest) -> Result<LLMResponse> {
        let url = "https://api.openai.com/v1/chat/completions";
        
        let openai_request = serde_json::json!({
            "model": request.model,
            "messages": request.messages,
            "max_tokens": request.max_tokens.unwrap_or(1000),
            "temperature": request.temperature.unwrap_or(0.7),
        });
        
        let response = self.http_client
            .post(url)
            .header("Authorization", format!("Bearer {}", self.openai_api_key))
            .header("Content-Type", "application/json")
            .json(&openai_request)
            .send()
            .await?;
        
        if !response.status().is_success() {
            let error_text = response.text().await?;
            return Err(anyhow::anyhow!("OpenAI API error: {}", error_text));
        }
        
        let openai_response: LLMResponse = response.json().await?;
        Ok(openai_response)
    }
}

async fn handle_completion(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(request): Json<LLMRequest>,
) -> Result<impl IntoResponse, StatusCode> {
    // Get authorization header
    let auth_header = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    // Validate token
    let claims = state.validate_token(auth_header)
        .await
        .map_err(|_| StatusCode::UNAUTHORIZED)?;
    
    // Check quota
    let estimated_tokens = request.max_tokens.unwrap_or(1000);
    let has_quota = state.check_and_update_quota(&claims.sub, estimated_tokens)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    
    if !has_quota {
        return Err(StatusCode::PAYMENT_REQUIRED);
    }
    
    // Route to appropriate provider
    let response = if request.model.starts_with("claude") {
        state.proxy_to_claude(request).await
    } else if request.model.starts_with("gpt") {
        state.proxy_to_openai(request).await
    } else {
        return Err(StatusCode::BAD_REQUEST);
    };
    
    match response {
        Ok(llm_response) => Ok(Json(llm_response)),
        Err(e) => {
            error!("LLM proxy error: {}", e);
            Err(StatusCode::INTERNAL_SERVER_ERROR)
        }
    }
}

async fn health_check() -> impl IntoResponse {
    (StatusCode::OK, "Healthy")
}

#[tokio::main]
async fn main() -> Result<()> {
    // Initialize tracing
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::from_default_env()
                .add_directive("llm_proxy=info".parse()?)
        )
        .json()
        .init();
    
    // Load environment variables
    dotenvy::dotenv().ok();
    
    info!("Starting LLM Proxy Service");
    
    // Create app state
    let state = Arc::new(AppState::new().await?);
    
    // Build router
    let app = Router::new()
        .route("/health", get(health_check))
        .route("/v1/chat/completions", post(handle_completion))
        .layer(CorsLayer::permissive())
        .with_state(state);
    
    // Start server
    let listener = tokio::net::TcpListener::bind("0.0.0.0:3000").await?;
    info!("LLM Proxy listening on :3000");
    
    axum::serve(listener, app).await?;
    
    Ok(())
}