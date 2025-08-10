# Taiwan Mandarin Garden - AWS Deployment Guide

## Prerequisites

Before deploying, ensure you have:

1. **AWS Account**: With appropriate permissions
2. **AWS CLI**: Version 2.x installed and configured
3. **Node.js**: Version 20.x or higher
4. **Docker**: For building container images
5. **Git**: For version control
6. **Domain Name**: Registered domain for the application

## Quick Start Deployment

### 1. Clone and Setup

```bash
git clone https://github.com/sysupbda/taiwan-garden.git
cd taiwan-garden
```

### 2. Configure AWS Credentials

```bash
aws configure
# Enter your AWS Access Key ID
# Enter your AWS Secret Access Key
# Enter your default region (e.g., us-west-2)
# Enter output format (json)
```

### 3. Setup Secrets (Phase 1)

Run the secrets setup script to create all required API keys in AWS Secrets Manager:

```bash
./scripts/setup-secrets.sh
```

You will be prompted for:
- **Claude API Key** (required) - Get from https://console.anthropic.com
- **OpenAI API Key** (required) - Get from https://platform.openai.com
- **GitHub Personal Access Token** (required) - Create at https://github.com/settings/tokens
- **PayPal Client ID/Secret** (optional) - Can use placeholders

### 4. Configure Domain (Phase 2)

Edit the environment configuration:

```bash
cd infrastructure/cdk
cp .env.example .env
nano .env  # or use your preferred editor
```

Update these values:
```bash
DOMAIN_NAME=your-domain.com
CREATE_HOSTED_ZONE=true  # Set to false if you already have a Route53 hosted zone
NOTIFICATION_EMAIL=admin@your-domain.com
```

### 5. Deploy Infrastructure (Phase 4)

Run the automated deployment script:

```bash
cd ../..  # Return to project root
./scripts/deploy-backend.sh
```

This script will:
1. Bootstrap CDK in your AWS account
2. Install dependencies
3. Deploy Certificate Stack (TLS/DNS)
4. Deploy Backend Stack (ECS, ALB, DynamoDB, Cognito)
5. Deploy Pipeline Stack (CI/CD)
6. Deploy Monitoring Stack (CloudWatch)

**Note**: The deployment process takes approximately 30-45 minutes.

### 6. Seed Database (Phase 3 - Optional)

After infrastructure is deployed, optionally seed the database:

```bash
./scripts/seed-database.sh
```

This will:
- Add 5 trial words (你好, 謝謝, 對不起, 再見, 請)
- Create system configuration
- Optionally create an admin user

### 7. Verify Deployment

After deployment completes, verify everything is working:

```bash
# Check ECS services
aws ecs list-services --cluster mandarin-garden-cluster

# Test API endpoint
curl https://api.your-domain.com/health

# View CloudWatch dashboard
# URL will be output at the end of deployment
```

## Domain Configuration

If you created a new Route53 hosted zone (`CREATE_HOSTED_ZONE=true`), you need to update your domain registrar:

1. Note the nameservers output during deployment
2. Go to your domain registrar (e.g., GoDaddy, Namecheap)
3. Update the nameservers to the Route53 nameservers
4. Wait 24-48 hours for DNS propagation

## Manual Deployment Steps

If you prefer to deploy manually or need to customize:

### Step 1: Create Secrets

```bash
# Create each secret manually
aws secretsmanager create-secret \
  --name mandarin-garden/claude-api-key \
  --secret-string '{"api_key":"your-claude-api-key"}'

aws secretsmanager create-secret \
  --name mandarin-garden/openai-api-key \
  --secret-string '{"api_key":"your-openai-api-key"}'

# Generate JWT secret
JWT_SECRET=$(openssl rand -base64 32)
aws secretsmanager create-secret \
  --name mandarin-garden/jwt-secret \
  --secret-string "{\"secret\":\"$JWT_SECRET\"}"
```

### Step 2: Deploy CDK Stacks

```bash
cd infrastructure/cdk
npm install
npm install -g aws-cdk

# Bootstrap CDK
cdk bootstrap

# Deploy stacks in order
cdk deploy MandarinGardenCertificateStack
cdk deploy MandarinGardenBackendStack
cdk deploy MandarinGardenPipelineStack
cdk deploy MandarinGardenMonitoringStack
```

### Step 3: Build and Push Docker Images

```bash
# Login to ECR
aws ecr get-login-password --region us-west-2 | \
  docker login --username AWS --password-stdin \
  $AWS_ACCOUNT_ID.dkr.ecr.us-west-2.amazonaws.com

# Build and push each service
cd backend/services/auth-service
docker build -t mandarin-garden-auth-service .
docker tag mandarin-garden-auth-service:latest \
  $AWS_ACCOUNT_ID.dkr.ecr.us-west-2.amazonaws.com/mandarin-garden-auth-service:latest
docker push $AWS_ACCOUNT_ID.dkr.ecr.us-west-2.amazonaws.com/mandarin-garden-auth-service:latest
```

## Post-Deployment Configuration

### 1. Update iOS App

Update your iOS app configuration with the new endpoints:

```swift
let apiBaseURL = "https://api.your-domain.com"
let natsURL = "nats://nats.your-domain.com:4222"
```

### 2. Configure Monitoring Alerts

The monitoring stack creates CloudWatch alarms. To receive notifications:

1. Check your email for SNS subscription confirmation
2. Click the confirmation link
3. You'll now receive alerts for:
   - High error rates (>1% 5XX errors)
   - High latency (p99 > 2 seconds)
   - ECS task failures
   - DynamoDB throttling

### 3. Setup CloudWatch Dashboard

Access your monitoring dashboard:

```bash
# Get dashboard URL
aws cloudwatch get-dashboard \
  --dashboard-name mandarin-garden-dashboard \
  --query 'DashboardArn' --output text
```

## Updating the Application

To deploy updates after making code changes:

### Automatic (via GitHub Actions)

Simply push to the main branch:

```bash
git add .
git commit -m "feat: your changes"
git push origin main
```

GitHub Actions will automatically:
1. Run tests
2. Build Docker images
3. Push to ECR
4. Update ECS services

### Manual Update

Force a new deployment of a service:

```bash
aws ecs update-service \
  --cluster mandarin-garden-cluster \
  --service auth-service \
  --force-new-deployment
```

## Scaling Configuration

### Auto-Scaling

Services are configured with auto-scaling:
- **Min instances**: 2
- **Max instances**: 10
- **Target CPU**: 70%
- **Target Memory**: 80%

To adjust scaling:

```bash
aws application-autoscaling put-scaling-policy \
  --service-namespace ecs \
  --resource-id service/mandarin-garden-cluster/llm-proxy \
  --scalable-dimension ecs:service:DesiredCount \
  --policy-name cpu-scaling \
  --policy-type TargetTrackingScaling \
  --target-tracking-scaling-policy-configuration file://scaling-policy.json
```

### Manual Scaling

To manually scale a service:

```bash
aws ecs update-service \
  --cluster mandarin-garden-cluster \
  --service llm-proxy \
  --desired-count 5
```

## Cost Optimization

### Estimated Monthly Costs

- **ECS Fargate**: ~$100-200 (depends on usage)
- **ALB**: ~$25
- **DynamoDB**: ~$10-50 (pay-per-request)
- **CloudWatch**: ~$10-20
- **Route53**: ~$1
- **Secrets Manager**: ~$5
- **Total**: ~$150-300/month

### Cost Saving Tips

1. **Use Spot Instances** for non-critical services
2. **Implement request caching** to reduce LLM API calls
3. **Set appropriate log retention** (7 days default)
4. **Use DynamoDB on-demand** for variable workloads
5. **Monitor unused resources** in Cost Explorer

## Troubleshooting

### Common Issues

#### 1. Deployment Fails

```bash
# Check CloudFormation events
aws cloudformation describe-stack-events \
  --stack-name MandarinGardenBackendStack \
  --query 'StackEvents[?ResourceStatus==`CREATE_FAILED`]'
```

#### 2. Services Not Starting

```bash
# Check ECS service events
aws ecs describe-services \
  --cluster mandarin-garden-cluster \
  --services auth-service \
  --query 'services[0].events[:5]'

# Check task logs
aws logs tail /ecs/mandarin-garden-cluster --follow
```

#### 3. API Returns 503

```bash
# Check target health
aws elbv2 describe-target-health \
  --target-group-arn $(aws elbv2 describe-target-groups \
    --names mandarin-garden-llm-proxy \
    --query 'TargetGroups[0].TargetGroupArn' --output text)
```

#### 4. High Costs

```bash
# Review cost breakdown
aws ce get-cost-and-usage \
  --time-period Start=2024-01-01,End=2024-01-31 \
  --granularity MONTHLY \
  --metrics "UnblendedCost" \
  --group-by Type=DIMENSION,Key=SERVICE
```

## Cleanup

To remove all deployed resources:

```bash
cd infrastructure/cdk

# Delete stacks in reverse order
cdk destroy MandarinGardenMonitoringStack
cdk destroy MandarinGardenPipelineStack
cdk destroy MandarinGardenBackendStack
cdk destroy MandarinGardenCertificateStack

# Delete secrets
aws secretsmanager list-secrets --query 'SecretList[?contains(Name, `mandarin-garden`)].Name' --output text | \
  xargs -I {} aws secretsmanager delete-secret --secret-id {} --force-delete-without-recovery

# Delete ECR repositories
aws ecr describe-repositories --query 'repositories[?contains(repositoryName, `mandarin-garden`)].repositoryName' --output text | \
  xargs -I {} aws ecr delete-repository --repository-name {} --force
```

## Support

For issues or questions:
1. Check CloudWatch logs: `/ecs/mandarin-garden-cluster`
2. Review CloudFormation events in AWS Console
3. Open an issue on GitHub: https://github.com/sysupbda/taiwan-garden/issues

## Security Best Practices

1. **Never commit secrets** to the repository
2. **Use IAM roles** for service permissions
3. **Enable MFA** on your AWS account
4. **Rotate API keys** regularly
5. **Monitor CloudTrail** for unauthorized access
6. **Use VPC endpoints** for AWS services
7. **Enable GuardDuty** for threat detection

## Next Steps

After successful deployment:

1. Test the trial user flow
2. Configure payment processing (PayPal/Stripe)
3. Set up Apple App Store integration
4. Implement backup strategy
5. Configure CDN for static assets
6. Add custom domain email (SES)
7. Set up staging environment
8. Implement blue-green deployments