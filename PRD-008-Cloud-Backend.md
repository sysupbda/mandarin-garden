# PRD-008: Cloud Backend Infrastructure

## Executive Summary

This PRD defines the cloud backend infrastructure for the Taiwan Mandarin Learning System, providing secure API proxy services, user authentication, payment processing, and data persistence. The backend is built with Rust for performance and safety, uses NATS as the central message bus, persists to DynamoDB, and includes a Leptos web application for user management.

## 1. Overview

### 1.1 Purpose
Provide a secure, scalable cloud backend that:
- Manages NATS cluster for all iOS clients
- Persists learning data to DynamoDB
- Proxies LLM API requests with user authentication
- Handles user registration, subscription, and payments
- Maintains API keys and secrets securely server-side

### 1.2 Scope
- Rust microservices deployed on AWS ECS Fargate
- NATS cluster with JetStream persistence to DynamoDB
- LLM proxy service with rate limiting and cost tracking
- Leptos SSR web application for user management
- PayPal integration for subscriptions
- AWS CDK infrastructure as code

### 1.3 Key Benefits
- **Security**: API keys never exposed to clients
- **Scalability**: Auto-scaling with ECS Fargate
- **Cost Control**: Per-user LLM usage tracking and limits
- **Data Persistence**: Reliable DynamoDB storage
- **User Management**: Self-service registration and billing

## 2. Architecture

### 2.1 System Architecture
```mermaid
graph TB
    subgraph iOS Clients
        iPad1[iPad App 1]
        iPad2[iPad App 2]
    end
    
    subgraph AWS Cloud
        ALB[Application Load Balancer]
        
        subgraph ECS Fargate
            NATS[NATS Cluster]
            Bridge[NATS-DynamoDB Bridge]
            LLMProxy[LLM Proxy Service]
            AuthSvc[Auth Service]
            PaymentSvc[Payment Service]
        end
        
        subgraph Leptos Web
            WebApp[Registration/Dashboard]
        end
        
        subgraph Data Layer
            DDB[DynamoDB]
            Cognito[AWS Cognito]
            Secrets[Secrets Manager]
        end
        
        subgraph External
            Claude[Claude API]
            OpenAI[OpenAI API]
            PayPal[PayPal API]
        end
    end
    
    iPad1 --> ALB
    iPad2 --> ALB
    ALB --> NATS
    ALB --> LLMProxy
    ALB --> WebApp
    
    NATS --> Bridge
    Bridge --> DDB
    
    LLMProxy --> AuthSvc
    LLMProxy --> Claude
    LLMProxy --> OpenAI
    
    AuthSvc --> Cognito
    PaymentSvc --> PayPal
    
    WebApp --> AuthSvc
    WebApp --> PaymentSvc
```

### 2.2 Data Flow

#### 2.2.1 Learning Progress Flow
1. iOS app publishes events to NATS leaf node
2. NATS leaf syncs with cloud NATS cluster
3. NATS-DynamoDB bridge subscribes to all events
4. Bridge persists events to DynamoDB with user partitioning
5. Analytics service aggregates progress metrics

#### 2.2.2 LLM Request Flow
1. iOS app sends LLM request with user token
2. LLM proxy validates token with Auth service
3. Proxy checks user quota and rate limits
4. Proxy forwards request to appropriate LLM provider
5. Response streamed back to client
6. Usage logged to DynamoDB for billing

#### 2.2.3 User Registration Flow
1. User visits Leptos web app
2. Registers with email/password
3. Cognito creates user account
4. Selects subscription plan
5. PayPal payment processed
6. JWT tokens issued for iOS app

## 3. Component Specifications

### 3.1 NATS Cluster Configuration
```yaml
# NATS Server Configuration
server_name: taiwan-mandarin-cloud
port: 4222
http_port: 8222

cluster {
  name: taiwan-mandarin-cluster
  port: 6222
  routes: [
    nats://nats-1:6222
    nats://nats-2:6222
    nats://nats-3:6222
  ]
}

jetstream {
  store_dir: /data/jetstream
  max_memory_store: 1GB
  max_file_store: 10GB
}

authorization {
  users: [
    {
      user: "$SYS"
      password: "$SYSTEM_PASSWORD"
    }
  ]
  
  # JWT-based auth for clients
  token: "$JWT_PUBLIC_KEY"
}

leaf_node {
  port: 7422
  authorization {
    users: [
      {
        user: "leaf"
        password: "$LEAF_PASSWORD"
        account: "$LEAF_ACCOUNT"
      }
    ]
  }
}

# System limits
max_connections: 10000
max_subscriptions: 100000
max_payload: 1MB
```

### 3.2 NATS-DynamoDB Bridge Service

#### 3.2.1 Rust Implementation
```rust
// backend/services/nats-bridge/src/main.rs
use async_nats::{Client, Subscriber, jetstream};
use aws_sdk_dynamodb::{Client as DynamoClient, model::AttributeValue};
use serde::{Deserialize, Serialize};
use tokio;
use tracing::{info, error};

#[derive(Debug, Serialize, Deserialize)]
struct LearningEvent {
    user_id: String,
    event_type: String,
    timestamp: i64,
    data: serde_json::Value,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt::init();
    
    // Connect to NATS
    let nats_client = async_nats::connect("nats://nats-cluster:4222").await?;
    let jetstream = jetstream::new(nats_client);
    
    // Setup AWS DynamoDB client
    let config = aws_config::load_from_env().await;
    let dynamodb = DynamoClient::new(&config);
    
    // Subscribe to all learning events
    let mut subscriber = jetstream
        .subscribe("learning.>")
        .await?;
    
    info!("NATS-DynamoDB bridge started");
    
    while let Some(msg) = subscriber.next().await {
        match process_message(&dynamodb, msg).await {
            Ok(_) => info!("Message processed successfully"),
            Err(e) => error!("Failed to process message: {}", e),
        }
    }
    
    Ok(())
}

async fn process_message(
    dynamodb: &DynamoClient,
    msg: async_nats::Message,
) -> Result<(), Box<dyn std::error::Error>> {
    let event: LearningEvent = serde_json::from_slice(&msg.payload)?;
    
    // Store in DynamoDB
    let item = vec![
        ("PK".to_string(), AttributeValue::S(format!("USER#{}", event.user_id))),
        ("SK".to_string(), AttributeValue::S(format!("EVENT#{}", event.timestamp))),
        ("event_type".to_string(), AttributeValue::S(event.event_type)),
        ("data".to_string(), AttributeValue::S(serde_json::to_string(&event.data)?)),
        ("ttl".to_string(), AttributeValue::N((event.timestamp + 31536000).to_string())), // 1 year TTL
    ];
    
    dynamodb
        .put_item()
        .table_name("TaiwanMandarinEvents")
        .set_item(Some(item.into_iter().collect()))
        .send()
        .await?;
    
    // Acknowledge message
    msg.ack().await?;
    
    Ok(())
}
```

### 3.3 LLM Proxy Service

#### 3.3.1 Rust Implementation
```rust
// backend/services/llm-proxy/src/main.rs
use axum::{
    extract::{State, Json, Header},
    http::StatusCode,
    response::{IntoResponse, Response, Sse},
    routing::post,
    Router,
};
use serde::{Deserialize, Serialize};
use reqwest;
use futures::stream::{Stream, StreamExt};
use jsonwebtoken::{decode, DecodingKey, Validation};

#[derive(Debug, Serialize, Deserialize)]
struct LLMRequest {
    model: String,
    prompt: String,
    max_tokens: Option<u32>,
    temperature: Option<f32>,
    stream: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
struct Claims {
    sub: String, // user_id
    exp: usize,
    quota: u32,
}

#[derive(Clone)]
struct AppState {
    claude_api_key: String,
    openai_api_key: String,
    jwt_secret: String,
    dynamodb_client: aws_sdk_dynamodb::Client,
}

#[tokio::main]
async fn main() {
    let state = AppState {
        claude_api_key: std::env::var("CLAUDE_API_KEY").expect("CLAUDE_API_KEY must be set"),
        openai_api_key: std::env::var("OPENAI_API_KEY").expect("OPENAI_API_KEY must be set"),
        jwt_secret: std::env::var("JWT_SECRET").expect("JWT_SECRET must be set"),
        dynamodb_client: aws_sdk_dynamodb::Client::new(&aws_config::load_from_env().await),
    };
    
    let app = Router::new()
        .route("/v1/completions", post(handle_completion))
        .route("/v1/chat/completions", post(handle_chat))
        .with_state(state);
    
    let listener = tokio::net::TcpListener::bind("0.0.0.0:3000").await.unwrap();
    axum::serve(listener, app).await.unwrap();
}

async fn handle_completion(
    State(state): State<AppState>,
    Header(authorization): Header<String>,
    Json(request): Json<LLMRequest>,
) -> Result<Response, StatusCode> {
    // Validate JWT token
    let token = authorization.strip_prefix("Bearer ").ok_or(StatusCode::UNAUTHORIZED)?;
    let claims = validate_token(&token, &state.jwt_secret)?;
    
    // Check user quota
    if !check_quota(&state.dynamodb_client, &claims.sub, request.max_tokens.unwrap_or(1000)).await? {
        return Err(StatusCode::PAYMENT_REQUIRED);
    }
    
    // Route to appropriate LLM provider
    let response = match request.model.as_str() {
        model if model.starts_with("claude") => {
            call_claude(&state.claude_api_key, request).await?
        }
        model if model.starts_with("gpt") => {
            call_openai(&state.openai_api_key, request).await?
        }
        _ => return Err(StatusCode::BAD_REQUEST),
    };
    
    // Log usage for billing
    log_usage(&state.dynamodb_client, &claims.sub, &request.model, request.max_tokens.unwrap_or(1000)).await?;
    
    Ok(response)
}

async fn validate_token(token: &str, secret: &str) -> Result<Claims, StatusCode> {
    let decoding_key = DecodingKey::from_secret(secret.as_bytes());
    let validation = Validation::default();
    
    decode::<Claims>(token, &decoding_key, &validation)
        .map(|data| data.claims)
        .map_err(|_| StatusCode::UNAUTHORIZED)
}

async fn check_quota(
    dynamodb: &aws_sdk_dynamodb::Client,
    user_id: &str,
    requested_tokens: u32,
) -> Result<bool, StatusCode> {
    // Query user's current usage from DynamoDB
    // Return true if within quota limits
    // Implementation details...
    Ok(true)
}

async fn log_usage(
    dynamodb: &aws_sdk_dynamodb::Client,
    user_id: &str,
    model: &str,
    tokens: u32,
) -> Result<(), StatusCode> {
    // Log usage to DynamoDB for billing
    // Implementation details...
    Ok(())
}
```

### 3.4 Leptos Web Application

#### 3.4.1 User Registration & Dashboard
```rust
// backend/web/leptos-app/src/app.rs
use leptos::*;
use leptos_router::*;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
struct User {
    id: String,
    email: String,
    subscription_tier: String,
    usage_quota: u32,
    current_usage: u32,
}

#[component]
pub fn App() -> impl IntoView {
    view! {
        <Router>
            <Routes>
                <Route path="/" view=HomePage/>
                <Route path="/register" view=RegisterPage/>
                <Route path="/login" view=LoginPage/>
                <Route path="/dashboard" view=DashboardPage/>
                <Route path="/pricing" view=PricingPage/>
                <Route path="/settings" view=SettingsPage/>
            </Routes>
        </Router>
    }
}

#[component]
fn RegisterPage() -> impl IntoView {
    let (email, set_email) = create_signal(String::new());
    let (password, set_password) = create_signal(String::new());
    let (source_languages, set_source_languages) = create_signal(vec![]);
    
    let register_action = create_action(|input: &(String, String, Vec<String>)| {
        let (email, password, languages) = input.clone();
        async move {
            register_user(email, password, languages).await
        }
    });
    
    view! {
        <div class="container mx-auto p-8">
            <h1 class="text-3xl font-bold mb-8">"註冊 Taiwan Mandarin Learning"</h1>
            
            <form on:submit=move |ev| {
                ev.prevent_default();
                register_action.dispatch((
                    email.get(),
                    password.get(),
                    source_languages.get()
                ));
            }>
                <div class="mb-4">
                    <label class="block text-sm font-medium mb-2">"Email"</label>
                    <input
                        type="email"
                        class="w-full px-3 py-2 border rounded"
                        on:input=move |ev| set_email(event_target_value(&ev))
                    />
                </div>
                
                <div class="mb-4">
                    <label class="block text-sm font-medium mb-2">"Password"</label>
                    <input
                        type="password"
                        class="w-full px-3 py-2 border rounded"
                        on:input=move |ev| set_password(event_target_value(&ev))
                    />
                </div>
                
                <div class="mb-4">
                    <label class="block text-sm font-medium mb-2">"Source Languages"</label>
                    <div class="space-y-2">
                        <label class="flex items-center">
                            <input type="checkbox" value="en" class="mr-2"/>
                            "English"
                        </label>
                        <label class="flex items-center">
                            <input type="checkbox" value="fr" class="mr-2"/>
                            "Français"
                        </label>
                        <label class="flex items-center">
                            <input type="checkbox" value="de" class="mr-2"/>
                            "Deutsch"
                        </label>
                        <label class="flex items-center">
                            <input type="checkbox" value="fa" class="mr-2"/>
                            "فارسی"
                        </label>
                    </div>
                </div>
                
                <button
                    type="submit"
                    class="bg-blue-500 text-white px-6 py-2 rounded hover:bg-blue-600"
                >
                    "Register"
                </button>
            </form>
        </div>
    }
}

#[component]
fn DashboardPage() -> impl IntoView {
    let user = use_context::<User>().expect("User context required");
    
    view! {
        <div class="container mx-auto p-8">
            <h1 class="text-3xl font-bold mb-8">"Dashboard"</h1>
            
            <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div class="bg-white p-6 rounded shadow">
                    <h2 class="text-xl font-semibold mb-4">"Usage"</h2>
                    <p>"Current: " {user.current_usage} " tokens"</p>
                    <p>"Quota: " {user.usage_quota} " tokens/month"</p>
                    <div class="w-full bg-gray-200 rounded-full h-2 mt-2">
                        <div
                            class="bg-blue-500 h-2 rounded-full"
                            style=move || format!("width: {}%", 
                                (user.current_usage as f32 / user.usage_quota as f32 * 100.0) as u32)
                        />
                    </div>
                </div>
                
                <div class="bg-white p-6 rounded shadow">
                    <h2 class="text-xl font-semibold mb-4">"Subscription"</h2>
                    <p>"Plan: " {user.subscription_tier}</p>
                    <button class="mt-4 text-blue-500 hover:underline">
                        "Upgrade Plan"
                    </button>
                </div>
                
                <div class="bg-white p-6 rounded shadow">
                    <h2 class="text-xl font-semibold mb-4">"API Keys"</h2>
                    <p class="text-sm text-gray-600">"Your JWT token for iOS app:"</p>
                    <code class="block mt-2 p-2 bg-gray-100 rounded text-xs break-all">
                        {generate_jwt_token(&user)}
                    </code>
                    <button class="mt-2 text-blue-500 hover:underline text-sm">
                        "Regenerate Token"
                    </button>
                </div>
            </div>
            
            <div class="mt-8 bg-white p-6 rounded shadow">
                <h2 class="text-xl font-semibold mb-4">"Learning Progress"</h2>
                <ProgressChart user_id=user.id.clone()/>
            </div>
        </div>
    }
}

#[component]
fn PricingPage() -> impl IntoView {
    view! {
        <div class="container mx-auto p-8">
            <h1 class="text-3xl font-bold mb-8 text-center">"Choose Your Plan"</h1>
            
            <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
                <PricingCard
                    name="Starter"
                    price="$9.99"
                    features=vec![
                        "10,000 tokens/month",
                        "Basic pronunciation analysis",
                        "1 device sync",
                        "Email support"
                    ]
                    paypal_plan_id="P-STARTER"
                />
                
                <PricingCard
                    name="Pro"
                    price="$19.99"
                    features=vec![
                        "50,000 tokens/month",
                        "Advanced pronunciation analysis",
                        "5 device sync",
                        "Priority support",
                        "Custom vocabulary lists"
                    ]
                    highlighted=true
                    paypal_plan_id="P-PRO"
                />
                
                <PricingCard
                    name="Premium"
                    price="$39.99"
                    features=vec![
                        "Unlimited tokens",
                        "All features included",
                        "Unlimited device sync",
                        "24/7 phone support",
                        "Personal learning coach AI"
                    ]
                    paypal_plan_id="P-PREMIUM"
                />
            </div>
        </div>
    }
}
```

### 3.5 PayPal Integration

#### 3.5.1 Payment Service
```rust
// backend/services/payment-service/src/main.rs
use paypal_rs::{Client, AccessToken, Subscription};
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
struct PayPalConfig {
    client_id: String,
    client_secret: String,
    environment: String, // "sandbox" or "production"
}

pub struct PaymentService {
    client: Client,
    plans: HashMap<String, String>, // tier -> plan_id mapping
}

impl PaymentService {
    pub async fn new(config: PayPalConfig) -> Result<Self, Box<dyn std::error::Error>> {
        let client = Client::new(
            config.client_id,
            config.client_secret,
            config.environment == "production",
        );
        
        let mut plans = HashMap::new();
        plans.insert("starter".to_string(), "P-STARTER123".to_string());
        plans.insert("pro".to_string(), "P-PRO456".to_string());
        plans.insert("premium".to_string(), "P-PREMIUM789".to_string());
        
        Ok(Self { client, plans })
    }
    
    pub async fn create_subscription(
        &self,
        user_email: &str,
        plan_tier: &str,
    ) -> Result<String, Box<dyn std::error::Error>> {
        let plan_id = self.plans.get(plan_tier)
            .ok_or("Invalid plan tier")?;
        
        let subscription = Subscription {
            plan_id: plan_id.clone(),
            subscriber: Subscriber {
                email_address: user_email.to_string(),
            },
            application_context: ApplicationContext {
                return_url: "https://app.taiwan-mandarin.com/payment/success",
                cancel_url: "https://app.taiwan-mandarin.com/payment/cancel",
            },
        };
        
        let response = self.client.create_subscription(subscription).await?;
        Ok(response.id)
    }
    
    pub async fn verify_webhook(
        &self,
        headers: &HeaderMap,
        body: &[u8],
    ) -> Result<WebhookEvent, Box<dyn std::error::Error>> {
        // Verify PayPal webhook signature
        // Process subscription events (activated, cancelled, etc.)
        // Update user subscription status in database
        Ok(WebhookEvent::SubscriptionActivated { user_id, plan_tier })
    }
}
```

## 4. DynamoDB Schema

### 4.1 Tables

#### 4.1.1 Users Table
```yaml
TableName: TaiwanMandarinUsers
PartitionKey: PK (String) # "USER#<user_id>"
SortKey: SK (String) # "PROFILE" | "SUBSCRIPTION" | "SETTINGS"
Attributes:
  - email: String
  - subscription_tier: String
  - subscription_status: String
  - usage_quota: Number
  - current_usage: Number
  - source_languages: List<String>
  - created_at: String
  - updated_at: String
GSI:
  - GSI1PK: email
  - GSI1SK: created_at
```

#### 4.1.2 Events Table
```yaml
TableName: TaiwanMandarinEvents
PartitionKey: PK (String) # "USER#<user_id>"
SortKey: SK (String) # "EVENT#<timestamp>"
Attributes:
  - event_type: String
  - data: String (JSON)
  - device_id: String
  - ttl: Number
GSI:
  - GSI1PK: event_type
  - GSI1SK: timestamp
```

#### 4.1.3 Usage Table
```yaml
TableName: TaiwanMandarinUsage
PartitionKey: PK (String) # "USER#<user_id>"
SortKey: SK (String) # "USAGE#<year-month>"
Attributes:
  - total_tokens: Number
  - claude_tokens: Number
  - gpt4_tokens: Number
  - total_requests: Number
  - cost_usd: Number
```

## 5. AWS CDK Infrastructure Updates

### 5.1 Backend Stack
```typescript
// infrastructure/cdk-backend/lib/backend-stack.ts
import * as cdk from 'aws-cdk-lib';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';

export class BackendStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);
    
    // VPC
    const vpc = new ec2.Vpc(this, 'BackendVPC', {
      maxAzs: 2,
      natGateways: 1,
    });
    
    // ECS Cluster
    const cluster = new ecs.Cluster(this, 'BackendCluster', {
      vpc,
      containerInsights: true,
    });
    
    // DynamoDB Tables
    const usersTable = new dynamodb.Table(this, 'UsersTable', {
      tableName: 'TaiwanMandarinUsers',
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
    });
    
    const eventsTable = new dynamodb.Table(this, 'EventsTable', {
      tableName: 'TaiwanMandarinEvents',
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'ttl',
    });
    
    // Cognito User Pool
    const userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: 'taiwan-mandarin-users',
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
      },
    });
    
    // NATS Cluster (using ECS)
    const natsTaskDef = new ecs.FargateTaskDefinition(this, 'NATSTaskDef', {
      memoryLimitMiB: 2048,
      cpu: 1024,
    });
    
    natsTaskDef.addContainer('nats', {
      image: ecs.ContainerImage.fromRegistry('nats:2.10-alpine'),
      memoryLimitMiB: 2048,
      portMappings: [
        { containerPort: 4222 }, // Client port
        { containerPort: 6222 }, // Cluster port
        { containerPort: 8222 }, // HTTP monitoring
        { containerPort: 7422 }, // Leaf node port
      ],
      environment: {
        NATS_CONFIG: '/etc/nats/nats.conf',
      },
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: 'nats',
      }),
    });
    
    const natsService = new ecs.FargateService(this, 'NATSService', {
      cluster,
      taskDefinition: natsTaskDef,
      desiredCount: 3, // 3-node cluster
      serviceName: 'nats-cluster',
    });
    
    // Application Load Balancer
    const alb = new elbv2.ApplicationLoadBalancer(this, 'BackendALB', {
      vpc,
      internetFacing: true,
    });
    
    // LLM Proxy Service
    const llmProxyTaskDef = new ecs.FargateTaskDefinition(this, 'LLMProxyTaskDef', {
      memoryLimitMiB: 1024,
      cpu: 512,
    });
    
    const llmProxyContainer = llmProxyTaskDef.addContainer('llm-proxy', {
      image: ecs.ContainerImage.fromAsset('../backend/services/llm-proxy'),
      memoryLimitMiB: 1024,
      environment: {
        JWT_SECRET: secretsmanager.Secret.fromSecretNameV2(this, 'JWTSecret', 'jwt-secret').secretValue.toString(),
      },
      secrets: {
        CLAUDE_API_KEY: ecs.Secret.fromSecretsManager(claudeApiKey),
        OPENAI_API_KEY: ecs.Secret.fromSecretsManager(openaiApiKey),
      },
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: 'llm-proxy',
      }),
    });
    
    llmProxyContainer.addPortMappings({
      containerPort: 3000,
      protocol: ecs.Protocol.TCP,
    });
    
    const llmProxyService = new ecs.FargateService(this, 'LLMProxyService', {
      cluster,
      taskDefinition: llmProxyTaskDef,
      desiredCount: 2,
      serviceName: 'llm-proxy',
    });
    
    // ALB Target Groups and Listeners
    const llmProxyTarget = new elbv2.ApplicationTargetGroup(this, 'LLMProxyTarget', {
      vpc,
      port: 3000,
      protocol: elbv2.ApplicationProtocol.HTTP,
      targets: [llmProxyService],
      healthCheck: {
        path: '/health',
      },
    });
    
    alb.addListener('HTTPListener', {
      port: 443,
      certificates: [certificate],
      defaultAction: elbv2.ListenerAction.forward([llmProxyTarget]),
    });
    
    // Grant permissions
    usersTable.grantReadWriteData(llmProxyTaskDef.taskRole);
    eventsTable.grantReadWriteData(natsTaskDef.taskRole);
    
    // Outputs
    new cdk.CfnOutput(this, 'ALBEndpoint', {
      value: alb.loadBalancerDnsName,
      description: 'ALB endpoint for backend services',
    });
    
    new cdk.CfnOutput(this, 'UserPoolId', {
      value: userPool.userPoolId,
      description: 'Cognito User Pool ID',
    });
  }
}
```

## 6. Security Considerations

### 6.1 Authentication & Authorization
- JWT tokens with 24-hour expiry
- Refresh tokens stored securely
- User-scoped NATS subjects
- Rate limiting per user tier

### 6.2 Data Protection
- All data encrypted at rest (DynamoDB)
- TLS for all network traffic
- API keys in Secrets Manager
- VPC isolation for services

### 6.3 Compliance
- GDPR-compliant data handling
- User data deletion on request
- Audit logging for all API calls
- Regular security scanning

## 7. Monitoring & Observability

### 7.1 Metrics
- CloudWatch metrics for all services
- Custom metrics for LLM usage
- DynamoDB read/write units
- ECS container metrics

### 7.2 Logging
- Structured logging with tracing
- CloudWatch Logs aggregation
- Request/response logging
- Error tracking with alerts

### 7.3 Dashboards
- Real-time usage dashboard
- Cost tracking dashboard
- Performance metrics dashboard
- User activity dashboard

## 8. Cost Optimization

### 8.1 Strategies
- DynamoDB on-demand pricing
- ECS Fargate Spot for non-critical services
- S3 lifecycle policies for logs
- Reserved capacity for predictable workloads

### 8.2 Per-User Cost Model
```yaml
Starter ($9.99/month):
  - 10,000 LLM tokens (~$0.15 cost)
  - Basic DynamoDB usage (~$0.50)
  - Shared infrastructure (~$2.00)
  - Margin: ~$7.34

Pro ($19.99/month):
  - 50,000 LLM tokens (~$0.75 cost)
  - Standard DynamoDB usage (~$1.00)
  - Shared infrastructure (~$2.00)
  - Margin: ~$16.24

Premium ($39.99/month):
  - Unlimited tokens (avg 200,000 ~$3.00)
  - Heavy DynamoDB usage (~$2.00)
  - Dedicated resources (~$5.00)
  - Margin: ~$29.99
```

## 9. Migration & Deployment

### 9.1 Deployment Steps
1. Deploy DynamoDB tables
2. Deploy Cognito User Pool
3. Deploy NATS cluster
4. Deploy backend services
5. Deploy Leptos web app
6. Update iOS app configuration
7. Run integration tests

### 9.2 iOS App Updates Required
- Update NATS connection to use cloud endpoint
- Add JWT authentication headers
- Remove local API key storage
- Update API endpoints to proxy

### 9.3 Data Migration
- Export existing local data
- Transform to DynamoDB format
- Bulk import via AWS DataPipeline
- Verify data integrity

## 10. Success Metrics

### 10.1 Technical Metrics
- API latency < 100ms p99
- 99.9% uptime SLA
- Zero data loss
- < 1% error rate

### 10.2 Business Metrics
- User registration conversion > 10%
- Monthly recurring revenue growth
- User retention > 80%
- Support ticket reduction

### 10.3 Performance Targets
- Handle 10,000 concurrent users
- Process 1M events/day
- Store 100GB of learning data
- Serve 10M API requests/month

---

*This PRD establishes the cloud backend infrastructure to support the Taiwan Mandarin Learning System with enterprise-grade security, scalability, and user management.*