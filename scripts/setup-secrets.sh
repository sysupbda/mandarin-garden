#!/bin/bash

# Setup Secrets for Mandarin Garden Application
# This script creates all required secrets in AWS Secrets Manager

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

# Check if AWS CLI is installed
if ! command -v aws &> /dev/null; then
    print_error "AWS CLI is not installed. Please install it first."
    exit 1
fi

# Check AWS credentials
if ! aws sts get-caller-identity &> /dev/null; then
    print_error "AWS credentials not configured. Please run 'aws configure' first."
    exit 1
fi

# Get AWS account ID and region
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
AWS_REGION=${AWS_REGION:-$(aws configure get region)}

print_status "Using AWS Account: $AWS_ACCOUNT_ID"
print_status "Using AWS Region: $AWS_REGION"

# Function to create or update secret
create_or_update_secret() {
    local secret_name=$1
    local secret_value=$2
    local description=$3
    
    if aws secretsmanager describe-secret --secret-id "$secret_name" &> /dev/null; then
        print_warning "Secret $secret_name already exists. Updating..."
        aws secretsmanager update-secret \
            --secret-id "$secret_name" \
            --secret-string "$secret_value" \
            --description "$description" \
            --region "$AWS_REGION"
    else
        print_status "Creating secret $secret_name..."
        aws secretsmanager create-secret \
            --name "$secret_name" \
            --description "$description" \
            --secret-string "$secret_value" \
            --region "$AWS_REGION"
    fi
}

# Prompt for API keys if not provided as environment variables
if [ -z "$CLAUDE_API_KEY" ]; then
    read -p "Enter Claude API Key: " CLAUDE_API_KEY
fi

if [ -z "$OPENAI_API_KEY" ]; then
    read -p "Enter OpenAI API Key: " OPENAI_API_KEY
fi

if [ -z "$GITHUB_TOKEN" ]; then
    read -p "Enter GitHub Personal Access Token: " GITHUB_TOKEN
fi

if [ -z "$PAYPAL_CLIENT_ID" ]; then
    read -p "Enter PayPal Client ID (or press Enter to skip): " PAYPAL_CLIENT_ID
    PAYPAL_CLIENT_ID=${PAYPAL_CLIENT_ID:-"PLACEHOLDER"}
fi

if [ -z "$PAYPAL_CLIENT_SECRET" ]; then
    read -p "Enter PayPal Client Secret (or press Enter to skip): " PAYPAL_CLIENT_SECRET
    PAYPAL_CLIENT_SECRET=${PAYPAL_CLIENT_SECRET:-"PLACEHOLDER"}
fi

# Generate random secrets
JWT_SECRET=$(openssl rand -base64 32)
NATS_PASSWORD=$(openssl rand -base64 16)
NATS_JWT_SEED=$(openssl rand -base64 32)

print_status "Creating secrets in AWS Secrets Manager..."

# Create Claude API Key secret
create_or_update_secret \
    "mandarin-garden/claude-api-key" \
    "{\"api_key\":\"$CLAUDE_API_KEY\"}" \
    "Claude API key for LLM proxy service"

# Create OpenAI API Key secret
create_or_update_secret \
    "mandarin-garden/openai-api-key" \
    "{\"api_key\":\"$OPENAI_API_KEY\"}" \
    "OpenAI API key for LLM proxy service"

# Create JWT Secret
create_or_update_secret \
    "mandarin-garden/jwt-secret" \
    "{\"secret\":\"$JWT_SECRET\"}" \
    "JWT signing secret for authentication"

# Create NATS Credentials
create_or_update_secret \
    "mandarin-garden/nats-credentials" \
    "{\"user\":\"admin\",\"password\":\"$NATS_PASSWORD\",\"jwt_seed\":\"$NATS_JWT_SEED\"}" \
    "NATS cluster authentication credentials"

# Create GitHub Token
create_or_update_secret \
    "mandarin-garden/github-token" \
    "{\"token\":\"$GITHUB_TOKEN\"}" \
    "GitHub personal access token for CI/CD"

# Create PayPal Credentials
create_or_update_secret \
    "mandarin-garden/paypal-credentials" \
    "{\"client_id\":\"$PAYPAL_CLIENT_ID\",\"client_secret\":\"$PAYPAL_CLIENT_SECRET\",\"environment\":\"sandbox\"}" \
    "PayPal API credentials for payment processing"

# Create Apple Developer Credentials placeholder
create_or_update_secret \
    "mandarin-garden/apple-credentials" \
    "{\"username\":\"REPLACE_ME\",\"password\":\"REPLACE_ME\",\"team_id\":\"REPLACE_ME\",\"match_password\":\"REPLACE_ME\"}" \
    "Apple Developer credentials for iOS builds"

print_status "All secrets have been created successfully!"
print_status ""
print_status "Summary of created secrets:"
echo "  - mandarin-garden/claude-api-key"
echo "  - mandarin-garden/openai-api-key"
echo "  - mandarin-garden/jwt-secret"
echo "  - mandarin-garden/nats-credentials"
echo "  - mandarin-garden/github-token"
echo "  - mandarin-garden/paypal-credentials"
echo "  - mandarin-garden/apple-credentials (placeholder)"

print_warning ""
print_warning "Important: Remember to update the Apple credentials when you have them."
print_warning "You can update any secret using:"
echo "  aws secretsmanager update-secret --secret-id SECRET_NAME --secret-string 'NEW_VALUE'"

print_status ""
print_status "To verify secrets, run:"
echo "  aws secretsmanager list-secrets --filters Key=name,Values=mandarin-garden/"