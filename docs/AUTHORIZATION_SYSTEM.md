# Taiwan Mandarin Learning System - Authorization Architecture

## Overview

The Taiwan Mandarin Learning System implements a comprehensive multi-tenant authorization system that provides secure access control for iOS clients, cloud services, and API resources. The system uses AWS Cognito for user authentication, JWT tokens for API authorization, and NATS multi-tenancy for data isolation.

## Architecture Components

### 1. User Authentication (AWS Cognito)

**Purpose**: Centralized user identity management

**Components**:
- User Pool: `mandarin-garden-users`
- Client Application: iOS app client
- Custom Attributes:
  - `user_id`: Unique identifier
  - `subscription_tier`: User's subscription level
  - `source_languages`: Languages the user speaks

**Flow**:
1. User registers via web app or API
2. Cognito creates user account with email verification
3. Custom attributes store subscription and language preferences
4. Password policies enforce security requirements

### 2. JWT Token System

**Purpose**: Stateless API authentication and authorization

**Token Structure**:
```json
{
  "sub": "user_123",
  "email": "user@example.com",
  "tier": "pro",
  "quota": 50000,
  "permissions": ["llm.claude", "tts.standard"],
  "exp": 1234567890,
  "iat": 1234567800,
  "iss": "mandarin-garden-auth"
}
```

**Token Lifecycle**:
- Access Token: 24 hours validity
- Refresh Token: 30 days validity
- Automatic refresh before expiration
- Revocation on logout or account deletion

### 3. NATS Multi-Tenancy

**Purpose**: Data isolation and resource management per user

**Account Structure**:
```yaml
Account: USER_<user_id>
Limits:
  - Max Connections: tier-based (2-10)
  - Max Subscriptions: tier-based (100-1000)
  - Max Storage: tier-based (1GB-10GB)
  - Max Payload: 1MB
Permissions:
  Publish:
    - learning.<user_id>.>
    - progress.<user_id>.>
    - metrics.<user_id>.>
  Subscribe:
    - learning.<user_id>.>
    - progress.<user_id>.>
    - metrics.<user_id>.>
    - system.announcements
```

**Device Authentication**:
- Each device gets unique NATS credentials
- Credentials bound to user account
- Automatic rotation every 90 days

### 4. API Gateway Authorization

**Purpose**: Validate and route authenticated requests

**Authorization Flow**:
```mermaid
sequenceDiagram
    participant iOS as iOS App
    participant ALB as Load Balancer
    participant Auth as Auth Service
    participant API as API Service
    participant NATS as NATS Cluster
    
    iOS->>Auth: Login (email, password)
    Auth->>Auth: Validate with Cognito
    Auth->>Auth: Generate JWT
    Auth->>iOS: JWT + NATS Credentials
    
    iOS->>ALB: API Request + JWT
    ALB->>API: Forward Request
    API->>API: Validate JWT
    API->>API: Check Quota
    API->>iOS: Response
    
    iOS->>NATS: Connect with Credentials
    NATS->>NATS: Validate Account
    NATS->>iOS: Connection Established
```

## User Registration Flow

### Step 1: Account Creation
```http
POST /auth/register
{
  "email": "user@example.com",
  "password": "SecurePass123!",
  "source_languages": ["en", "fr", "de"],
  "subscription_tier": "pro"
}
```

### Step 2: Backend Processing
1. **Cognito User Creation**
   - Create user with email
   - Set custom attributes
   - Send verification email

2. **NATS Account Provisioning**
   - Create account `USER_<user_id>`
   - Set tier-based limits
   - Configure subject permissions

3. **DynamoDB Records**
   - Store user profile
   - Initialize usage tracking
   - Create device registry

### Step 3: Response
```json
{
  "access_token": "eyJhbGc...",
  "refresh_token": "refresh_token_here",
  "expires_in": 86400,
  "user_id": "user_123",
  "email": "user@example.com",
  "subscription_tier": "pro",
  "nats_credentials": {
    "url": "nats://nats.taiwan-mandarin.com:4222",
    "user": "user_123_device_456",
    "password": "secure_password",
    "jwt": "nats_jwt_token",
    "account": "USER_user_123"
  }
}
```

## Login Flow

### Step 1: Authentication
```http
POST /auth/login
{
  "email": "user@example.com",
  "password": "SecurePass123!",
  "device_id": "ipad_pro_m1"
}
```

### Step 2: Validation
1. Authenticate with Cognito
2. Retrieve user attributes
3. Generate JWT with claims
4. Create device-specific NATS credentials

### Step 3: iOS App Configuration
```swift
// Store tokens securely
KeychainService.store("access_token", response.accessToken)
KeychainService.store("refresh_token", response.refreshToken)

// Configure NATS connection
let natsConfig = NATSConfiguration(
    url: response.natsCredentials.url,
    user: response.natsCredentials.user,
    password: response.natsCredentials.password,
    account: response.natsCredentials.account
)

// Connect NATS leaf node
natsService.connectAsLeafNode(config: natsConfig)
```

## Token Refresh Flow

### Automatic Refresh
```swift
// iOS Token Manager
class TokenManager {
    func ensureValidToken() async throws -> String {
        let token = KeychainService.get("access_token")
        
        if isExpiringSoon(token) {
            let refreshToken = KeychainService.get("refresh_token")
            let response = try await authAPI.refresh(refreshToken)
            KeychainService.store("access_token", response.accessToken)
            return response.accessToken
        }
        
        return token
    }
}
```

## NATS Synchronization

### Leaf Node Configuration
```yaml
# iOS App NATS Configuration
leaf {
  remotes: [
    {
      url: "nats://nats.taiwan-mandarin.com:7422"
      credentials: "/path/to/device/creds.json"
      account: "USER_123"
    }
  ]
}

jetstream {
  max_memory_store: 256MB
  max_file_store: 2GB
  store_dir: "/app/data/nats"
}
```

### Data Synchronization Process
1. **Offline Mode**
   - iOS app publishes to local NATS leaf node
   - Data stored in local JetStream
   - Learning continues without interruption

2. **Reconnection**
   - Leaf node detects network availability
   - Establishes connection to cloud cluster
   - Bidirectional sync of queued messages

3. **Conflict Resolution**
   - Timestamp-based ordering
   - User's latest action wins
   - Audit log for all changes

## API Access Control

### LLM Proxy Authorization
```rust
// Validate JWT and check quota
async fn authorize_request(token: &str, tokens_needed: u32) -> Result<Claims> {
    let claims = validate_jwt(token)?;
    
    // Check tier permissions
    if !claims.permissions.contains(&"llm.claude") {
        return Err(StatusCode::FORBIDDEN);
    }
    
    // Check quota
    let usage = get_current_usage(&claims.sub).await?;
    if usage + tokens_needed > claims.quota {
        return Err(StatusCode::PAYMENT_REQUIRED);
    }
    
    Ok(claims)
}
```

### Subscription Tiers

| Feature | Starter | Pro | Premium |
|---------|---------|-----|---------|
| Monthly Tokens | 10,000 | 50,000 | Unlimited |
| NATS Connections | 2 | 5 | 10 |
| NATS Storage | 1GB | 5GB | 10GB |
| Device Sync | 1 | 5 | Unlimited |
| LLM Access | Basic | Claude | Claude + GPT-4 |
| TTS Quality | Basic | Standard | Premium |
| Support | Email | Priority | 24/7 Phone |

## Security Measures

### 1. Token Security
- JWT signed with HS256
- Secrets stored in AWS Secrets Manager
- Token rotation on security events
- Blacklist for revoked tokens

### 2. NATS Security
- TLS encryption for all connections
- Account isolation per user
- Subject-based permissions
- Rate limiting per account

### 3. Data Protection
- Encryption at rest (DynamoDB)
- Encryption in transit (TLS)
- PII data masking in logs
- GDPR-compliant deletion

### 4. Audit Logging
- All authentication events logged
- API access tracked per user
- NATS connection monitoring
- Security alerts for anomalies

## User Approval Process

### New User Onboarding
1. **Registration**: User signs up
2. **Email Verification**: Confirm email address
3. **Trial Activation**: 7-day free trial begins
4. **Payment Setup**: Add payment method
5. **Full Activation**: Subscribe to plan

### API Access Approval
1. **Automatic Approval**: Starter and Pro tiers
2. **Manual Review**: Premium features requiring review
3. **Usage Monitoring**: Automatic suspension for abuse
4. **Graduated Limits**: Increase limits based on history

## Monitoring & Alerts

### Key Metrics
- Authentication success/failure rates
- Token refresh patterns
- NATS connection stability
- API quota utilization
- User activity patterns

### Alert Conditions
- Failed login attempts > 5 in 5 minutes
- Token refresh failures
- NATS disconnection > 30 seconds
- Quota exceeded events
- Suspicious access patterns

## Implementation Status

### Completed ✅
- Auth Service with all endpoints
- JWT token generation and validation
- Cognito integration
- NATS account provisioning
- Device credential generation
- DynamoDB user storage
- Profile management
- GDPR-compliant deletion

### In Progress 🚧
- NATS JWT authentication
- Real-time quota tracking
- Audit logging system
- Admin dashboard

### Planned 📋
- WebAuthn/Passkeys support
- Social login (Apple, Google)
- 2FA/MFA implementation
- Advanced threat detection
- ML-based anomaly detection

## Testing

### Unit Tests
```bash
cd backend/services/auth-service
cargo test
```

### Integration Tests
```python
pytest tests/test_backend_integration.py::TestAuthService
```

### Load Testing
```bash
# Test auth service under load
artillery run tests/load/auth-service.yml
```

## Deployment

### Environment Variables
```env
# AWS Configuration
AWS_REGION=us-west-2
AWS_ACCOUNT_ID=123456789012

# Cognito
USER_POOL_ID=us-west-2_xxxxxxxxx
CLIENT_ID=1234567890abcdef
CLIENT_SECRET=secret_here

# Secrets
JWT_SECRET=mandarin-garden/jwt-secret
NATS_CREDENTIALS=mandarin-garden/nats-credentials

# NATS
NATS_URL=nats://nats-cluster:4222
NATS_LEAF_PORT=7422

# DynamoDB Tables
USERS_TABLE=TaiwanMandarinUsers
EVENTS_TABLE=TaiwanMandarinEvents
USAGE_TABLE=TaiwanMandarinUsage
```

### Docker Deployment
```bash
# Build auth service
docker build -t auth-service backend/services/auth-service/

# Run locally
docker run -p 3000:3000 --env-file .env auth-service

# Deploy to ECS
aws ecs update-service --cluster mandarin-garden --service auth-service --force-new-deployment
```

## Troubleshooting

### Common Issues

1. **"Invalid token" errors**
   - Check token expiration
   - Verify JWT secret matches
   - Ensure correct token format

2. **NATS connection failures**
   - Verify credentials are valid
   - Check network connectivity
   - Confirm account exists

3. **Quota exceeded**
   - Check current usage in DynamoDB
   - Verify tier limits
   - Consider upgrade prompt

4. **Cognito errors**
   - Verify user pool configuration
   - Check IAM permissions
   - Review CloudWatch logs

## Support

For technical support or questions about the authorization system:
- Internal: #platform-auth Slack channel
- External: support@taiwan-mandarin.com
- Documentation: https://docs.taiwan-mandarin.com/auth

---

*Last Updated: 2024*
*Version: 1.0.0*