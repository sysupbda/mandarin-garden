#!/bin/bash

# Deploy Backend Infrastructure for Mandarin Garden
# This script deploys the CDK stacks in the correct order

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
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

print_section() {
    echo -e "\n${BLUE}===================================================${NC}"
    echo -e "${BLUE}  $1${NC}"
    echo -e "${BLUE}===================================================${NC}\n"
}

# Check prerequisites
check_prerequisites() {
    print_section "Checking Prerequisites"
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        print_error "Node.js is not installed. Please install Node.js v20+"
        exit 1
    fi
    print_status "Node.js version: $(node --version)"
    
    # Check AWS CLI
    if ! command -v aws &> /dev/null; then
        print_error "AWS CLI is not installed. Please install AWS CLI v2"
        exit 1
    fi
    print_status "AWS CLI version: $(aws --version)"
    
    # Check CDK
    if ! command -v cdk &> /dev/null; then
        print_error "AWS CDK is not installed. Installing..."
        npm install -g aws-cdk@latest
    fi
    print_status "CDK version: $(cdk --version)"
    
    # Check Docker
    if ! command -v docker &> /dev/null; then
        print_error "Docker is not installed. Please install Docker"
        exit 1
    fi
    print_status "Docker version: $(docker --version)"
    
    # Check AWS credentials
    if ! aws sts get-caller-identity &> /dev/null; then
        print_error "AWS credentials not configured. Please run 'aws configure'"
        exit 1
    fi
    
    AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
    AWS_REGION=${AWS_REGION:-$(aws configure get region)}
    
    print_status "AWS Account ID: $AWS_ACCOUNT_ID"
    print_status "AWS Region: $AWS_REGION"
}

# Load environment variables
load_environment() {
    print_section "Loading Environment Configuration"
    
    # Check if .env file exists
    if [ -f "infrastructure/cdk/.env" ]; then
        print_status "Loading environment from infrastructure/cdk/.env"
        export $(cat infrastructure/cdk/.env | grep -v '^#' | xargs)
    else
        print_warning ".env file not found. Using defaults..."
        export DOMAIN_NAME="mandaringardenapp.com"
        export GITHUB_OWNER="sysupbda"
        export GITHUB_REPO="mandarin-garden"
        export GITHUB_BRANCH="main"
    fi
    
    print_status "Domain: $DOMAIN_NAME"
    print_status "GitHub Repo: $GITHUB_OWNER/$GITHUB_REPO"
}

# Bootstrap CDK
bootstrap_cdk() {
    print_section "Bootstrapping CDK"
    
    cd infrastructure/cdk
    
    # Check if already bootstrapped
    if aws cloudformation describe-stacks --stack-name CDKToolkit &> /dev/null; then
        print_status "CDK already bootstrapped in $AWS_REGION"
    else
        print_status "Bootstrapping CDK in $AWS_REGION..."
        cdk bootstrap aws://$AWS_ACCOUNT_ID/$AWS_REGION
    fi
    
    # Bootstrap us-east-1 for CloudFront certificates
    if [ "$AWS_REGION" != "us-east-1" ]; then
        if aws cloudformation describe-stacks --stack-name CDKToolkit --region us-east-1 &> /dev/null; then
            print_status "CDK already bootstrapped in us-east-1"
        else
            print_status "Bootstrapping CDK in us-east-1 for CloudFront..."
            cdk bootstrap aws://$AWS_ACCOUNT_ID/us-east-1
        fi
    fi
}

# Install dependencies
install_dependencies() {
    print_section "Installing Dependencies"
    
    cd infrastructure/cdk
    print_status "Installing npm packages..."
    npm install
    
    print_status "Building TypeScript..."
    npm run build
}

# Synthesize stacks
synthesize_stacks() {
    print_section "Synthesizing CDK Stacks"
    
    cd infrastructure/cdk
    print_status "Running cdk synth..."
    cdk synth --all
    
    if [ $? -eq 0 ]; then
        print_status "Stack synthesis successful!"
    else
        print_error "Stack synthesis failed. Please check your configuration."
        exit 1
    fi
}

# Deploy certificate stack
deploy_certificate_stack() {
    print_section "Deploying Certificate Stack"
    
    cd infrastructure/cdk
    
    print_status "Deploying MandarinGardenCertificateStack..."
    cdk deploy MandarinGardenCertificateStack \
        --require-approval never \
        --outputs-file certificate-outputs.json
    
    if [ $? -eq 0 ]; then
        print_status "Certificate stack deployed successfully!"
        
        # Display outputs
        if [ -f certificate-outputs.json ]; then
            print_status "Stack Outputs:"
            cat certificate-outputs.json | jq '.'
        fi
    else
        print_error "Certificate stack deployment failed."
        exit 1
    fi
}

# Deploy backend stack
deploy_backend_stack() {
    print_section "Deploying Backend Infrastructure Stack"
    
    cd infrastructure/cdk
    
    print_status "Deploying MandarinGardenBackendStack..."
    cdk deploy MandarinGardenBackendStack \
        --require-approval never \
        --outputs-file backend-outputs.json
    
    if [ $? -eq 0 ]; then
        print_status "Backend stack deployed successfully!"
        
        # Display outputs
        if [ -f backend-outputs.json ]; then
            print_status "Stack Outputs:"
            cat backend-outputs.json | jq '.'
        fi
    else
        print_error "Backend stack deployment failed."
        exit 1
    fi
}

# Deploy pipeline stack
deploy_pipeline_stack() {
    print_section "Deploying CI/CD Pipeline Stack"
    
    cd infrastructure/cdk
    
    print_status "Deploying MandarinGardenPipelineStack..."
    cdk deploy MandarinGardenPipelineStack \
        --require-approval never \
        --outputs-file pipeline-outputs.json
    
    if [ $? -eq 0 ]; then
        print_status "Pipeline stack deployed successfully!"
        
        # Display outputs
        if [ -f pipeline-outputs.json ]; then
            print_status "Stack Outputs:"
            cat pipeline-outputs.json | jq '.'
        fi
    else
        print_error "Pipeline stack deployment failed."
        exit 1
    fi
}

# Verify deployment
verify_deployment() {
    print_section "Verifying Deployment"
    
    # Check ECS services
    print_status "Checking ECS services..."
    aws ecs list-services --cluster mandarin-garden-cluster --output table
    
    # Check ALB health
    print_status "Checking ALB target health..."
    ALB_ARN=$(aws elbv2 describe-load-balancers \
        --names mandarin-garden-alb \
        --query 'LoadBalancers[0].LoadBalancerArn' \
        --output text 2>/dev/null)
    
    if [ ! -z "$ALB_ARN" ]; then
        TARGET_GROUPS=$(aws elbv2 describe-target-groups \
            --load-balancer-arn $ALB_ARN \
            --query 'TargetGroups[*].TargetGroupArn' \
            --output text)
        
        for TG_ARN in $TARGET_GROUPS; do
            echo "Target Group: $TG_ARN"
            aws elbv2 describe-target-health --target-group-arn $TG_ARN --output table
        done
    fi
    
    # Test endpoints
    print_status "Testing endpoints..."
    
    API_ENDPOINT="https://api.$DOMAIN_NAME/health"
    print_status "Testing $API_ENDPOINT..."
    
    if curl -s -o /dev/null -w "%{http_code}" $API_ENDPOINT | grep -q "200\|404"; then
        print_status "API endpoint is responding"
    else
        print_warning "API endpoint not yet available. It may take a few minutes for DNS to propagate."
    fi
}

# Main deployment flow
main() {
    print_section "Mandarin Garden Backend Deployment"
    
    # Change to project root
    SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
    cd "$SCRIPT_DIR/.."
    
    check_prerequisites
    load_environment
    
    # Ask for confirmation
    echo ""
    print_warning "This will deploy the following stacks:"
    echo "  1. MandarinGardenCertificateStack (TLS Certificate and DNS)"
    echo "  2. MandarinGardenBackendStack (ECS, ALB, DynamoDB, Cognito)"
    echo "  3. MandarinGardenPipelineStack (CodeBuild, CodePipeline)"
    echo ""
    read -p "Do you want to continue? (y/N) " -n 1 -r
    echo ""
    
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_status "Deployment cancelled."
        exit 0
    fi
    
    bootstrap_cdk
    install_dependencies
    synthesize_stacks
    deploy_certificate_stack
    deploy_backend_stack
    deploy_pipeline_stack
    verify_deployment
    
    print_section "Deployment Complete!"
    
    print_status "Next steps:"
    echo "  1. Update your iOS app configuration with the new endpoints"
    echo "  2. Configure your domain DNS if not using Route53"
    echo "  3. Monitor the services in CloudWatch"
    echo "  4. Test the API endpoints"
    echo ""
    print_status "Useful commands:"
    echo "  View logs: aws logs tail /ecs/mandarin-garden --follow"
    echo "  Check services: aws ecs list-services --cluster mandarin-garden-cluster"
    echo "  Update service: aws ecs update-service --cluster mandarin-garden-cluster --service SERVICE_NAME --force-new-deployment"
}

# Run main function
main "$@"