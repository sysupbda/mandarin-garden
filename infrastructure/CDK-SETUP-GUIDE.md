# CDK Infrastructure Setup Guide for Mandarin Garden

This guide walks you through setting up the complete AWS infrastructure for the Mandarin Garden application, including the domain setup (mandaringardenapp.com), TLS certificates, backend services, and CI/CD pipeline.

## Table of Contents
1. [Prerequisites](#prerequisites)
2. [AWS Account Setup](#aws-account-setup)
3. [Domain Configuration](#domain-configuration)
4. [Secrets Setup](#secrets-setup)
5. [CDK Deployment](#cdk-deployment)
6. [Post-Deployment Configuration](#post-deployment-configuration)
7. [Cost Estimation](#cost-estimation)
8. [Troubleshooting](#troubleshooting)

## Prerequisites

### Required Tools
```bash
# Check versions
node --version        # v20+ required
npm --version         # v10+ required
aws --version         # AWS CLI v2 required
cdk --version         # AWS CDK v2.115+ required
docker --version      # Docker 24+ required
```

### Install Missing Tools
```bash
# Install AWS CLI v2
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
unzip awscliv2.zip
sudo ./aws/install

# Install AWS CDK
npm install -g aws-cdk@latest

# Install Docker (if not present)
curl -fsSL https://get.docker.com -o get-docker.sh
sh get-docker.sh
```

### AWS Account Requirements
- AWS Account with billing enabled
- IAM user with AdministratorAccess (for initial setup)
- Access Key ID and Secret Access Key configured

## AWS Account Setup

### 1. Configure AWS CLI
```bash
aws configure
# Enter:
# - AWS Access Key ID
# - AWS Secret Access Key
# - Default region: us-east-1 (required for CloudFront certificates)
# - Default output format: json
```

### 2. Bootstrap CDK
```bash
cd infrastructure/cdk

# Bootstrap CDK in primary region (us-east-1 for CloudFront)
cdk bootstrap aws://ACCOUNT_ID/us-east-1

# Bootstrap CDK in deployment region if different (e.g., us-west-2)
cdk bootstrap aws://ACCOUNT_ID/us-west-2
```

### 3. Create GitHub Token
1. Go to GitHub → Settings → Developer settings → Personal access tokens
2. Generate new token (classic) with scopes:
   - `repo` (full control)
   - `admin:repo_hook` (for webhooks)
3. Save the token securely

## Domain Configuration

### 1. Register Domain (if not already owned)

#### Option A: Register with AWS Route53
```bash
aws route53domains register-domain \
  --domain-name mandaringardenapp.com \
  --duration-in-years 1 \
  --admin-contact file://admin-contact.json \
  --registrant-contact file://admin-contact.json \
  --tech-contact file://admin-contact.json
```

#### Option B: Transfer Existing Domain
If you already own the domain elsewhere:
1. Unlock domain at current registrar
2. Get authorization code
3. Transfer to Route53 or update nameservers

### 2. Create Route53 Hosted Zone
```bash
# Create hosted zone
aws route53 create-hosted-zone \
  --name mandaringardenapp.com \
  --caller-reference $(date +%s) \
  --hosted-zone-config Comment="Mandarin Garden App"

# Note the nameservers from the output
# Update your domain registrar with these nameservers if domain is external
```

### 3. Certificate Creation (Handled by CDK)

The TLS certificate is automatically created and validated by the CDK stack. No manual steps required!

The `MandarinGardenCertificateStack` will:
- Create an ACM certificate for mandaringardenapp.com
- Include wildcard (*.mandaringardenapp.com) and www subdomain
- Automatically create DNS validation records in Route53
- Wait for validation to complete

Note: If you're using an external domain registrar, you'll need to:
1. Update the nameservers to point to Route53 (see output from certificate stack)
2. Or manually create the DNS validation records at your registrar

## Secrets Setup

### 1. Create Secrets in AWS Secrets Manager
```bash
# Create secrets for LLM API keys
aws secretsmanager create-secret \
  --name mandarin-garden/claude-api-key \
  --description "Claude API key for LLM proxy" \
  --secret-string '{"api_key":"YOUR_CLAUDE_API_KEY"}'

aws secretsmanager create-secret \
  --name mandarin-garden/openai-api-key \
  --description "OpenAI API key for LLM proxy" \
  --secret-string '{"api_key":"YOUR_OPENAI_API_KEY"}'

# Create JWT secret for authentication
aws secretsmanager create-secret \
  --name mandarin-garden/jwt-secret \
  --description "JWT signing secret" \
  --secret-string '{"secret":"'$(openssl rand -base64 32)'"}'

# Create NATS credentials
aws secretsmanager create-secret \
  --name mandarin-garden/nats-credentials \
  --description "NATS cluster credentials" \
  --secret-string '{
    "user": "admin",
    "password": "'$(openssl rand -base64 16)'",
    "jwt_seed": "'$(openssl rand -base64 32)'"
  }'

# Create GitHub token for CI/CD
aws secretsmanager create-secret \
  --name mandarin-garden/github-token \
  --description "GitHub personal access token" \
  --secret-string '{"token":"YOUR_GITHUB_TOKEN"}'

# Create PayPal credentials (for payment processing)
aws secretsmanager create-secret \
  --name mandarin-garden/paypal-credentials \
  --description "PayPal API credentials" \
  --secret-string '{
    "client_id": "YOUR_PAYPAL_CLIENT_ID",
    "client_secret": "YOUR_PAYPAL_CLIENT_SECRET",
    "environment": "sandbox"
  }'
```

### 2. Create Environment Configuration
```bash
cd infrastructure/cdk
cp .env.example .env

# Edit .env file with your values:
cat > .env << EOF
# Domain Configuration
DOMAIN_NAME=mandaringardenapp.com
# Set to true if you want CDK to create the Route53 hosted zone
CREATE_HOSTED_ZONE=false  # Set to true if you don't have a hosted zone yet

# GitHub Configuration  
GITHUB_OWNER=sysupbda
GITHUB_REPO=mandarin-garden
GITHUB_BRANCH=main

# Notification
NOTIFICATION_EMAIL=your-email@example.com

# AWS Configuration
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
AWS_REGION=us-west-2
CDK_DEFAULT_ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
CDK_DEFAULT_REGION=us-west-2

# App Configuration
APP_NAME=mandarin-garden
ENVIRONMENT=production
EOF
```

## CDK Deployment

### 1. Install Dependencies
```bash
cd infrastructure/cdk
npm install
```

### 2. Build TypeScript
```bash
npm run build
```

### 3. Synthesize Stacks
```bash
# Synthesize all stacks to verify configuration
cdk synth --all
```

### 4. Deploy Infrastructure

Deploy stacks in order:

```bash
# 1. Deploy Certificate Stack (creates TLS certificate and validates via DNS)
cdk deploy MandarinGardenCertificateStack --require-approval never

# The certificate will be automatically validated via DNS records in Route53
# This usually takes 2-5 minutes

# 2. Deploy Backend Infrastructure Stack
cdk deploy MandarinGardenBackendStack --require-approval never

# 3. Deploy CI/CD Pipeline Stack  
cdk deploy MandarinGardenPipelineStack --require-approval never
```

### 5. Deploy All Stacks (Alternative)
```bash
# Deploy all stacks at once (will handle dependencies)
cdk deploy --all --require-approval never
```

## Post-Deployment Configuration

### 1. Verify Services
```bash
# Check ECS services
aws ecs list-services --cluster mandarin-garden-cluster

# Check service health
aws ecs describe-services \
  --cluster mandarin-garden-cluster \
  --services llm-proxy nats-bridge nats-cluster

# Check ALB health
aws elbv2 describe-target-health \
  --target-group-arn $(aws elbv2 describe-target-groups \
    --names mandarin-garden-llm-proxy \
    --query 'TargetGroups[0].TargetGroupArn' \
    --output text)
```

### 2. Test Endpoints
```bash
# Test health endpoint
curl https://api.mandaringardenapp.com/health

# Test NATS connectivity
nats --server nats://nats.mandaringardenapp.com:4222 server check

# Test authentication endpoint
curl -X POST https://api.mandaringardenapp.com/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"TestPass123!"}'
```

### 3. Configure iOS App
Update your iOS app configuration:

```swift
// Config.swift
struct AppConfig {
    static let apiBaseURL = "https://api.mandaringardenapp.com"
    static let natsURL = "nats://nats.mandaringardenapp.com:4222"
    static let websiteURL = "https://www.mandaringardenapp.com"
}
```

### 4. Setup Monitoring
```bash
# Create CloudWatch Dashboard
aws cloudwatch put-dashboard \
  --dashboard-name MandarinGarden \
  --dashboard-body file://cloudwatch-dashboard.json

# Create SNS topic for alerts
aws sns create-topic --name mandarin-garden-alerts
aws sns subscribe \
  --topic-arn arn:aws:sns:REGION:ACCOUNT:mandarin-garden-alerts \
  --protocol email \
  --notification-endpoint your-email@example.com
```

## Cost Estimation

### Monthly Cost Breakdown (Estimated)

| Service | Configuration | Est. Monthly Cost |
|---------|--------------|-------------------|
| **Route53** | 1 hosted zone + queries | $0.50 + $0.40/million queries |
| **ACM Certificate** | 1 certificate | Free |
| **ALB** | 1 ALB, 2 AZs | ~$25 |
| **ECS Fargate** | 3 tasks (0.5 vCPU, 1GB each) | ~$30 |
| **DynamoDB** | On-demand, <1GB storage | ~$5-10 |
| **Cognito** | First 50k MAUs free | $0-5 |
| **Secrets Manager** | 10 secrets | ~$4 |
| **CloudWatch** | Logs + metrics | ~$10 |
| **S3** | Artifacts, <10GB | ~$1 |
| **Data Transfer** | <100GB/month | ~$9 |
| **Total** | | **~$85-95/month** |

### Cost Optimization Tips
1. Use Fargate Spot for non-critical services (70% savings)
2. Enable S3 lifecycle policies for old artifacts
3. Use DynamoDB on-demand for variable workloads
4. Set up budget alerts in AWS Budgets
5. Review AWS Cost Explorer weekly

## Troubleshooting

### Common Issues and Solutions

#### Certificate Validation Issues
```bash
# Check certificate status
aws cloudformation describe-stacks \
  --stack-name MandarinGardenCertificateStack \
  --query 'Stacks[0].StackStatus'

# If stuck in CREATE_IN_PROGRESS, check certificate validation:
aws acm list-certificates --region us-east-1

# Check Route53 for validation records
aws route53 list-resource-record-sets \
  --hosted-zone-id YOUR_ZONE_ID \
  --query "ResourceRecordSets[?Type=='CNAME']"

# If using external DNS, manually create the CNAME records shown in the CDK output
```

#### ECS Service Not Starting
```bash
# Check task logs
aws logs tail /ecs/mandarin-garden/llm-proxy --follow

# Check task definition
aws ecs describe-task-definition \
  --task-definition mandarin-garden-llm-proxy

# Force new deployment
aws ecs update-service \
  --cluster mandarin-garden-cluster \
  --service llm-proxy \
  --force-new-deployment
```

#### Domain Not Resolving
```bash
# Check Route53 records
aws route53 list-resource-record-sets \
  --hosted-zone-id YOUR_ZONE_ID

# Test DNS resolution
dig mandaringardenapp.com
nslookup api.mandaringardenapp.com
```

#### Secrets Access Issues
```bash
# Check IAM role permissions
aws iam get-role-policy \
  --role-name mandarin-garden-task-role \
  --policy-name SecretsAccess

# Test secret retrieval
aws secretsmanager get-secret-value \
  --secret-id mandarin-garden/claude-api-key
```

### Getting Help

1. Check CloudWatch Logs: `/aws/ecs/mandarin-garden/*`
2. Review CDK output: `cdk diff` to see pending changes
3. AWS Support: Open a support case if on support plan
4. GitHub Issues: Report issues at github.com/sysupbda/mandarin-garden

## Next Steps

After successful deployment:

1. **Configure CI/CD Pipeline**
   - Push code to trigger automatic builds
   - Monitor CodePipeline for build status

2. **Setup User Accounts**
   - Create test users in Cognito
   - Configure subscription tiers

3. **Load Testing**
   - Use AWS Device Farm for iOS testing
   - Run load tests on API endpoints

4. **Enable Backups**
   - Configure DynamoDB backups
   - Setup S3 cross-region replication

5. **Security Hardening**
   - Enable AWS WAF on ALB
   - Configure AWS Shield for DDoS protection
   - Enable GuardDuty for threat detection

---

For questions or issues, please refer to the [main README](../../README.md) or open an issue on GitHub.