use anyhow::Result;
use axum::{
    body::Body,
    extract::{Host, MatchedPath, Path, Query, Request, State},
    http::{header, HeaderMap, Method, StatusCode, Uri},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{any, get},
    Router,
};
use chrono::{Duration, Utc};
use deadpool_redis::{Config as RedisConfig, Runtime};
use governor::{Quota, RateLimiter};
use hyper::client::HttpConnector;
use hyper_util::client::legacy::Client;
use jsonwebtoken::{decode, DecodingKey, Validation};
use nonzero_ext::nonzero;
use opentelemetry::trace::TraceContextExt;
use prometheus::{Encoder, TextEncoder};
use redis::AsyncCommands;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Instant;
use tower::ServiceBuilder;
use tower_http::{
    compression::CompressionLayer,
    cors::CorsLayer,
    limit::RequestBodyLimitLayer,
    timeout::TimeoutLayer,
    trace::TraceLayer,
};
use tracing::{error, info, warn, Span};
use uuid::Uuid;

// ========================================
// Configuration
// ========================================

#[derive(Debug, Clone)]
struct GatewayConfig {
    redis_url: String,
    jwt_secret: String,
    services: HashMap<String, ServiceConfig>,
    rate_limits: HashMap<String, u32>, // tier -> requests per minute
}

#[derive(Debug, Clone)]
struct ServiceConfig {
    name: String,
    url: String,
    health_check: String,
    timeout_ms: u64,
    retry_count: u32,
}

impl GatewayConfig {
    fn new() -> Self {
        let mut services = HashMap::new();
        
        // Service registry
        services.insert("auth".to_string(), ServiceConfig {
            name: "auth-service".to_string(),
            url: std::env::var("AUTH_SERVICE_URL")
                .unwrap_or_else(|_| "http://auth-service:3000".to_string()),
            health_check: "/health".to_string(),
            timeout_ms: 5000,
            retry_count: 3,
        });
        
        services.insert("scheduling".to_string(), ServiceConfig {
            name: "scheduling-service".to_string(),
            url: std::env::var("SCHEDULING_SERVICE_URL")
                .unwrap_or_else(|_| "http://scheduling-service:3001".to_string()),
            health_check: "/health".to_string(),
            timeout_ms: 10000,
            retry_count: 2,
        });
        
        services.insert("progress".to_string(), ServiceConfig {
            name: "progress-service".to_string(),
            url: std::env::var("PROGRESS_SERVICE_URL")
                .unwrap_or_else(|_| "http://progress-service:3002".to_string()),
            health_check: "/health".to_string(),
            timeout_ms: 5000,
            retry_count: 2,
        });
        
        services.insert("llm".to_string(), ServiceConfig {
            name: "llm-proxy".to_string(),
            url: std::env::var("LLM_PROXY_URL")
                .unwrap_or_else(|_| "http://llm-proxy:3003".to_string()),
            health_check: "/health".to_string(),
            timeout_ms: 30000,
            retry_count: 1,
        });
        
        services.insert("observer".to_string(), ServiceConfig {
            name: "observer-service".to_string(),
            url: std::env::var("OBSERVER_SERVICE_URL")
                .unwrap_or_else(|_| "http://observer-service:3004".to_string()),
            health_check: "/health".to_string(),
            timeout_ms: 10000,
            retry_count: 2,
        });
        
        // Rate limits by tier
        let mut rate_limits = HashMap::new();
        rate_limits.insert("trial".to_string(), 10);      // 10 req/min
        rate_limits.insert("starter".to_string(), 60);    // 60 req/min
        rate_limits.insert("pro".to_string(), 300);       // 300 req/min
        rate_limits.insert("premium".to_string(), 1000);  // 1000 req/min
        rate_limits.insert("observer".to_string(), 30);   // 30 req/min for observers
        
        Self {
            redis_url: std::env::var("REDIS_URL")
                .unwrap_or_else(|_| "redis://redis:6379".to_string()),
            jwt_secret: std::env::var("JWT_SECRET")
                .unwrap_or_else(|_| "development-secret".to_string()),
            services,
            rate_limits,
        }
    }
}

// ========================================
// Application State
// ========================================

#[derive(Clone)]
struct AppState {
    config: GatewayConfig,
    redis_pool: deadpool_redis::Pool,
    http_client: Client<HttpConnector, Body>,
    rate_limiters: HashMap<String, Arc<RateLimiter<String, governor::state::InMemoryState, governor::clock::DefaultClock>>>,
    metrics: Arc<Metrics>,
}

impl AppState {
    async fn new(config: GatewayConfig) -> Result<Self> {
        // Create Redis pool
        let redis_config = RedisConfig::from_url(&config.redis_url);
        let redis_pool = redis_config.create_pool(Some(Runtime::Tokio1))?;
        
        // Create HTTP client
        let http_client = Client::builder(hyper_util::rt::TokioExecutor::new()).build_http();
        
        // Create rate limiters for each tier
        let mut rate_limiters = HashMap::new();
        for (tier, limit) in &config.rate_limits {
            let quota = Quota::per_minute(nonzero!(*limit));
            let limiter = Arc::new(RateLimiter::keyed(quota));
            rate_limiters.insert(tier.clone(), limiter);
        }
        
        // Initialize metrics
        let metrics = Arc::new(Metrics::new());
        
        Ok(Self {
            config,
            redis_pool,
            http_client,
            rate_limiters,
            metrics,
        })
    }
}

// ========================================
// Metrics
// ========================================

struct Metrics {
    request_counter: prometheus::IntCounterVec,
    request_duration: prometheus::HistogramVec,
    active_connections: prometheus::IntGauge,
}

impl Metrics {
    fn new() -> Self {
        let request_counter = prometheus::register_int_counter_vec!(
            "api_gateway_requests_total",
            "Total number of requests",
            &["method", "path", "status"]
        ).unwrap();
        
        let request_duration = prometheus::register_histogram_vec!(
            "api_gateway_request_duration_seconds",
            "Request duration in seconds",
            &["method", "path"]
        ).unwrap();
        
        let active_connections = prometheus::register_int_gauge!(
            "api_gateway_active_connections",
            "Number of active connections"
        ).unwrap();
        
        Self {
            request_counter,
            request_duration,
            active_connections,
        }
    }
}

// ========================================
// JWT Claims
// ========================================

#[derive(Debug, Serialize, Deserialize)]
struct Claims {
    sub: String,
    email: String,
    tier: String,
    exp: usize,
}

// ========================================
// Cache Manager
// ========================================

struct CacheManager;

impl CacheManager {
    async fn get(
        pool: &deadpool_redis::Pool,
        key: &str,
    ) -> Result<Option<String>> {
        let mut conn = pool.get().await?;
        let value: Option<String> = conn.get(key).await?;
        Ok(value)
    }
    
    async fn set(
        pool: &deadpool_redis::Pool,
        key: &str,
        value: &str,
        ttl_seconds: usize,
    ) -> Result<()> {
        let mut conn = pool.get().await?;
        conn.set_ex(key, value, ttl_seconds).await?;
        Ok(())
    }
    
    async fn delete(
        pool: &deadpool_redis::Pool,
        key: &str,
    ) -> Result<()> {
        let mut conn = pool.get().await?;
        conn.del(key).await?;
        Ok(())
    }
}

// ========================================
// Middleware
// ========================================

async fn auth_middleware(
    State(state): State<Arc<AppState>>,
    mut request: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    // Skip auth for health checks and public endpoints
    let path = request.uri().path();
    if path == "/health" || path == "/metrics" || path.starts_with("/auth/") {
        return Ok(next.run(request).await);
    }
    
    // Extract token from header
    let token = request
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    // Check cache first
    let cache_key = format!("token:{}", token);
    if let Ok(Some(cached_claims)) = CacheManager::get(&state.redis_pool, &cache_key).await {
        if let Ok(claims) = serde_json::from_str::<Claims>(&cached_claims) {
            request.extensions_mut().insert(claims);
            return Ok(next.run(request).await);
        }
    }
    
    // Validate token
    let validation = Validation::default();
    let token_data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(state.config.jwt_secret.as_bytes()),
        &validation,
    ).map_err(|_| StatusCode::UNAUTHORIZED)?;
    
    // Cache valid token (5 minutes)
    let _ = CacheManager::set(
        &state.redis_pool,
        &cache_key,
        &serde_json::to_string(&token_data.claims).unwrap(),
        300,
    ).await;
    
    // Add claims to request extensions
    request.extensions_mut().insert(token_data.claims);
    
    Ok(next.run(request).await)
}

async fn rate_limit_middleware(
    State(state): State<Arc<AppState>>,
    request: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    // Get user tier from claims
    let tier = request
        .extensions()
        .get::<Claims>()
        .map(|c| c.tier.clone())
        .unwrap_or_else(|| "trial".to_string());
    
    // Get user ID for rate limiting key
    let user_id = request
        .extensions()
        .get::<Claims>()
        .map(|c| c.sub.clone())
        .unwrap_or_else(|| "anonymous".to_string());
    
    // Check rate limit
    if let Some(limiter) = state.rate_limiters.get(&tier) {
        match limiter.check_key(&user_id) {
            Ok(_) => Ok(next.run(request).await),
            Err(_) => Err(StatusCode::TOO_MANY_REQUESTS),
        }
    } else {
        Ok(next.run(request).await)
    }
}

async fn logging_middleware(
    State(state): State<Arc<AppState>>,
    request: Request,
    next: Next,
) -> Response {
    let method = request.method().clone();
    let path = request.uri().path().to_string();
    let start = Instant::now();
    
    state.metrics.active_connections.inc();
    
    let response = next.run(request).await;
    
    let duration = start.elapsed();
    let status = response.status();
    
    // Record metrics
    state.metrics.request_counter
        .with_label_values(&[method.as_str(), &path, status.as_str()])
        .inc();
    
    state.metrics.request_duration
        .with_label_values(&[method.as_str(), &path])
        .observe(duration.as_secs_f64());
    
    state.metrics.active_connections.dec();
    
    info!(
        method = %method,
        path = %path,
        status = %status,
        duration_ms = %duration.as_millis(),
        "Request processed"
    );
    
    response
}

// ========================================
// Route Handlers
// ========================================

async fn health_check(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let mut health_status = HashMap::new();
    
    // Check Redis
    match state.redis_pool.get().await {
        Ok(mut conn) => {
            match redis::cmd("PING").query_async::<_, String>(&mut conn).await {
                Ok(_) => health_status.insert("redis", "healthy"),
                Err(_) => health_status.insert("redis", "unhealthy"),
            };
        }
        Err(_) => {
            health_status.insert("redis", "unhealthy");
        }
    }
    
    // Check backend services
    for (name, config) in &state.config.services {
        let health_url = format!("{}{}", config.url, config.health_check);
        match reqwest::get(&health_url).await {
            Ok(resp) if resp.status().is_success() => {
                health_status.insert(name, "healthy");
            }
            _ => {
                health_status.insert(name, "unhealthy");
            }
        }
    }
    
    // Determine overall status
    let all_healthy = health_status.values().all(|&status| status == "healthy");
    let status_code = if all_healthy {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };
    
    (status_code, axum::Json(health_status))
}

async fn metrics_handler() -> impl IntoResponse {
    let encoder = TextEncoder::new();
    let metric_families = prometheus::gather();
    let mut buffer = Vec::new();
    encoder.encode(&metric_families, &mut buffer).unwrap();
    
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, encoder.format_type())
        .body(Body::from(buffer))
        .unwrap()
}

// ========================================
// WebSocket Handler for Real-time Updates
// ========================================

async fn websocket_handler(
    ws: axum::extract::ws::WebSocketUpgrade,
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_websocket(socket, state))
}

async fn handle_websocket(
    mut socket: axum::extract::ws::WebSocket,
    state: Arc<AppState>,
) {
    info!("WebSocket connection established");
    
    // Subscribe to Redis pub/sub for real-time updates
    let mut pubsub_conn = match state.redis_pool.get().await {
        Ok(conn) => conn,
        Err(e) => {
            error!("Failed to get Redis connection: {}", e);
            return;
        }
    };
    
    // Handle WebSocket messages
    while let Some(msg) = socket.recv().await {
        match msg {
            Ok(axum::extract::ws::Message::Text(text)) => {
                // Process text message
                info!("Received WebSocket message: {}", text);
            }
            Ok(axum::extract::ws::Message::Close(_)) => {
                info!("WebSocket connection closed");
                break;
            }
            Err(e) => {
                error!("WebSocket error: {}", e);
                break;
            }
            _ => {}
        }
    }
}

// ========================================
// Service-specific proxy handlers
// ========================================

async fn auth_proxy(State(state): State<Arc<AppState>>, request: Request) -> Result<Response, StatusCode> {
    proxy_to_service(state, "auth", request).await
}

async fn scheduling_proxy(State(state): State<Arc<AppState>>, request: Request) -> Result<Response, StatusCode> {
    proxy_to_service(state, "scheduling", request).await
}

async fn progress_proxy(State(state): State<Arc<AppState>>, request: Request) -> Result<Response, StatusCode> {
    proxy_to_service(state, "progress", request).await
}

async fn observer_proxy(State(state): State<Arc<AppState>>, request: Request) -> Result<Response, StatusCode> {
    proxy_to_service(state, "observer", request).await
}

async fn llm_proxy(State(state): State<Arc<AppState>>, request: Request) -> Result<Response, StatusCode> {
    proxy_to_service(state, "llm", request).await
}

async fn proxy_to_service(
    state: Arc<AppState>,
    service_name: &str,
    mut request: Request,
) -> Result<Response, StatusCode> {
    // Get service configuration
    let service_config = state.config.services
        .get(service_name)
        .ok_or(StatusCode::NOT_FOUND)?;
    
    // Build target URL
    let path = request.uri().path();
    let query = request.uri().query().map(|q| format!("?{}", q)).unwrap_or_default();
    let target_url = format!("{}{}{}", service_config.url, path, query);
    
    // Forward request
    let uri = target_url.parse::<Uri>().map_err(|_| StatusCode::BAD_REQUEST)?;
    *request.uri_mut() = uri;
    
    // Execute with retry logic
    let mut attempts = 0;
    loop {
        attempts += 1;
        
        match state.http_client.request(request.clone()).await {
            Ok(response) => {
                return Ok(response.into_response());
            }
            Err(e) => {
                error!("Request to {} failed: {}", service_name, e);
                
                if attempts >= service_config.retry_count {
                    return Err(StatusCode::SERVICE_UNAVAILABLE);
                }
                
                // Exponential backoff
                tokio::time::sleep(tokio::time::Duration::from_millis(100 * attempts as u64)).await;
            }
        }
    }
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
                .add_directive("api_gateway=info".parse()?),
        )
        .json()
        .init();
    
    // Load environment variables
    dotenvy::dotenv().ok();
    
    info!("Starting API Gateway");
    
    // Create configuration
    let config = GatewayConfig::new();
    
    // Create application state
    let state = Arc::new(AppState::new(config).await?);
    
    // Build router
    let app = Router::new()
        // Health and metrics
        .route("/health", get(health_check))
        .route("/metrics", get(metrics_handler))
        
        // WebSocket for real-time updates
        .route("/ws", get(websocket_handler))
        
        // Service proxies
        .route("/auth/*path", any(auth_proxy))
        .route("/api/session/*path", any(scheduling_proxy))
        .route("/api/word/*path", any(scheduling_proxy))
        .route("/api/journal/*path", any(scheduling_proxy))
        .route("/api/progress/*path", any(progress_proxy))
        .route("/api/garden/*path", any(progress_proxy))
        .route("/api/invite/*path", any(observer_proxy))
        .route("/api/observe/*path", any(observer_proxy))
        .route("/llm/*path", any(llm_proxy))
        
        // Middleware layers
        .layer(middleware::from_fn_with_state(state.clone(), logging_middleware))
        .layer(middleware::from_fn_with_state(state.clone(), rate_limit_middleware))
        .layer(middleware::from_fn_with_state(state.clone(), auth_middleware))
        .layer(
            ServiceBuilder::new()
                .layer(CompressionLayer::new())
                .layer(RequestBodyLimitLayer::new(10 * 1024 * 1024)) // 10MB
                .layer(TimeoutLayer::new(std::time::Duration::from_secs(30)))
                .layer(CorsLayer::permissive())
                .layer(TraceLayer::new_for_http()),
        )
        .with_state(state);
    
    // Start server
    let addr = SocketAddr::from(([0, 0, 0, 0], 8080));
    let listener = tokio::net::TcpListener::bind(addr).await?;
    info!("API Gateway listening on {}", addr);
    
    axum::serve(listener, app).await?;
    
    Ok(())
}