#!/bin/bash

# Create Observer Tables for Mandarin Garden Application
# This script creates DynamoDB tables for the observer/invitation system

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

# Check AWS CLI
if ! command -v aws &> /dev/null; then
    print_error "AWS CLI is not installed. Please install it first."
    exit 1
fi

# Get AWS region
AWS_REGION=${AWS_REGION:-$(aws configure get region)}
print_status "Using AWS Region: $AWS_REGION"

# Function to check if table exists
table_exists() {
    local table_name=$1
    aws dynamodb describe-table --table-name "$table_name" --region "$AWS_REGION" &> /dev/null
}

# Function to wait for table to be active
wait_for_table() {
    local table_name=$1
    print_status "Waiting for table $table_name to be active..."
    
    aws dynamodb wait table-exists --table-name "$table_name" --region "$AWS_REGION"
    print_status "Table $table_name is active"
}

# Create Observer Invitations Table
create_invitations_table() {
    print_section "Creating Observer Invitations Table"
    
    local table_name="TaiwanMandarinInvitations"
    
    if table_exists "$table_name"; then
        print_warning "Table $table_name already exists. Skipping..."
        return
    fi
    
    print_status "Creating table $table_name..."
    
    aws dynamodb create-table \
        --table-name "$table_name" \
        --region "$AWS_REGION" \
        --attribute-definitions \
            AttributeName=PK,AttributeType=S \
            AttributeName=SK,AttributeType=S \
            AttributeName=GSI1PK,AttributeType=S \
            AttributeName=GSI1SK,AttributeType=S \
            AttributeName=GSI2PK,AttributeType=S \
            AttributeName=GSI2SK,AttributeType=S \
        --key-schema \
            AttributeName=PK,KeyType=HASH \
            AttributeName=SK,KeyType=RANGE \
        --global-secondary-indexes \
            '[
                {
                    "IndexName": "GSI1",
                    "Keys": [
                        {"AttributeName": "GSI1PK", "KeyType": "HASH"},
                        {"AttributeName": "GSI1SK", "KeyType": "RANGE"}
                    ],
                    "Projection": {"ProjectionType": "ALL"},
                    "ProvisionedThroughput": {"ReadCapacityUnits": 5, "WriteCapacityUnits": 5}
                },
                {
                    "IndexName": "GSI2",
                    "Keys": [
                        {"AttributeName": "GSI2PK", "KeyType": "HASH"},
                        {"AttributeName": "GSI2SK", "KeyType": "RANGE"}
                    ],
                    "Projection": {"ProjectionType": "ALL"},
                    "ProvisionedThroughput": {"ReadCapacityUnits": 5, "WriteCapacityUnits": 5}
                }
            ]' \
        --billing-mode PAY_PER_REQUEST \
        --stream-specification StreamEnabled=true,StreamViewType=NEW_AND_OLD_IMAGES \
        --tags Key=Project,Value=MandarinGarden Key=Service,Value=Observer
    
    wait_for_table "$table_name"
    
    # Enable TTL for automatic expiration
    print_status "Enabling TTL on expires_at attribute..."
    aws dynamodb update-time-to-live \
        --table-name "$table_name" \
        --region "$AWS_REGION" \
        --time-to-live-specification \
            "Enabled=true,AttributeName=expires_at" || true
    
    print_status "Table $table_name created successfully!"
}

# Create Observer Contributions Table
create_contributions_table() {
    print_section "Creating Observer Contributions Table"
    
    local table_name="TaiwanMandarinContributions"
    
    if table_exists "$table_name"; then
        print_warning "Table $table_name already exists. Skipping..."
        return
    fi
    
    print_status "Creating table $table_name..."
    
    aws dynamodb create-table \
        --table-name "$table_name" \
        --region "$AWS_REGION" \
        --attribute-definitions \
            AttributeName=PK,AttributeType=S \
            AttributeName=SK,AttributeType=S \
            AttributeName=GSI1PK,AttributeType=S \
            AttributeName=GSI1SK,AttributeType=S \
            AttributeName=GSI2PK,AttributeType=S \
            AttributeName=GSI2SK,AttributeType=S \
        --key-schema \
            AttributeName=PK,KeyType=HASH \
            AttributeName=SK,KeyType=RANGE \
        --global-secondary-indexes \
            '[
                {
                    "IndexName": "GSI1",
                    "Keys": [
                        {"AttributeName": "GSI1PK", "KeyType": "HASH"},
                        {"AttributeName": "GSI1SK", "KeyType": "RANGE"}
                    ],
                    "Projection": {"ProjectionType": "ALL"},
                    "ProvisionedThroughput": {"ReadCapacityUnits": 5, "WriteCapacityUnits": 5}
                },
                {
                    "IndexName": "GSI2",
                    "Keys": [
                        {"AttributeName": "GSI2PK", "KeyType": "HASH"},
                        {"AttributeName": "GSI2SK", "KeyType": "RANGE"}
                    ],
                    "Projection": {"ProjectionType": "ALL"},
                    "ProvisionedThroughput": {"ReadCapacityUnits": 5, "WriteCapacityUnits": 5}
                }
            ]' \
        --billing-mode PAY_PER_REQUEST \
        --stream-specification StreamEnabled=true,StreamViewType=NEW_AND_OLD_IMAGES \
        --tags Key=Project,Value=MandarinGarden Key=Service,Value=Observer
    
    wait_for_table "$table_name"
    print_status "Table $table_name created successfully!"
}

# Create Observer Sessions Table (for tracking observer activity)
create_observer_sessions_table() {
    print_section "Creating Observer Sessions Table"
    
    local table_name="TaiwanMandarinObserverSessions"
    
    if table_exists "$table_name"; then
        print_warning "Table $table_name already exists. Skipping..."
        return
    fi
    
    print_status "Creating table $table_name..."
    
    aws dynamodb create-table \
        --table-name "$table_name" \
        --region "$AWS_REGION" \
        --attribute-definitions \
            AttributeName=PK,AttributeType=S \
            AttributeName=SK,AttributeType=S \
            AttributeName=GSI1PK,AttributeType=S \
            AttributeName=GSI1SK,AttributeType=S \
        --key-schema \
            AttributeName=PK,KeyType=HASH \
            AttributeName=SK,KeyType=RANGE \
        --global-secondary-indexes \
            '[
                {
                    "IndexName": "GSI1",
                    "Keys": [
                        {"AttributeName": "GSI1PK", "KeyType": "HASH"},
                        {"AttributeName": "GSI1SK", "KeyType": "RANGE"}
                    ],
                    "Projection": {"ProjectionType": "ALL"},
                    "ProvisionedThroughput": {"ReadCapacityUnits": 5, "WriteCapacityUnits": 5}
                }
            ]' \
        --billing-mode PAY_PER_REQUEST \
        --tags Key=Project,Value=MandarinGarden Key=Service,Value=Observer
    
    wait_for_table "$table_name"
    
    # Enable TTL for automatic session cleanup
    print_status "Enabling TTL on expires_at attribute..."
    aws dynamodb update-time-to-live \
        --table-name "$table_name" \
        --region "$AWS_REGION" \
        --time-to-live-specification \
            "Enabled=true,AttributeName=expires_at" || true
    
    print_status "Table $table_name created successfully!"
}

# Seed sample data
seed_sample_data() {
    print_section "Seeding Sample Data (Optional)"
    
    read -p "Do you want to add sample invitation data? (y/N) " -n 1 -r
    echo ""
    
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_status "Skipping sample data"
        return
    fi
    
    local table_name="TaiwanMandarinInvitations"
    local invitation_code=$(openssl rand -hex 16)
    local expires_at=$(($(date +%s) + 604800)) # 7 days from now
    
    # Create sample invitation
    aws dynamodb put-item \
        --table-name "$table_name" \
        --region "$AWS_REGION" \
        --item "{
            \"PK\": {\"S\": \"INVITE#$invitation_code\"},
            \"SK\": {\"S\": \"METADATA\"},
            \"GSI1PK\": {\"S\": \"STUDENT#sample-student-123\"},
            \"GSI1SK\": {\"S\": \"INVITE#$(date -u +%Y-%m-%dT%H:%M:%SZ)\"},
            \"GSI2PK\": {\"S\": \"ACTIVE\"},
            \"GSI2SK\": {\"S\": \"INVITE#$invitation_code\"},
            \"invitation_code\": {\"S\": \"$invitation_code\"},
            \"student_id\": {\"S\": \"sample-student-123\"},
            \"student_name\": {\"S\": \"Sample Student\"},
            \"invitation_type\": {\"S\": \"teacher\"},
            \"permissions\": {\"L\": [
                {\"S\": \"view_progress\"},
                {\"S\": \"contribute_words\"},
                {\"S\": \"upload_media\"}
            ]},
            \"max_uses\": {\"N\": \"10\"},
            \"current_uses\": {\"N\": \"0\"},
            \"created_at\": {\"S\": \"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"},
            \"expires_at\": {\"N\": \"$expires_at\"},
            \"created_by\": {\"S\": \"sample-student-123\"},
            \"status\": {\"S\": \"active\"}
        }" \
        --return-consumed-capacity TOTAL || true
    
    print_status "Sample invitation created with code: $invitation_code"
    print_status "Invitation URL: https://app.mandaringardenapp.com/observe/$invitation_code"
}

# Show table schema documentation
show_schema_documentation() {
    print_section "Table Schema Documentation"
    
    cat << EOF
=== TaiwanMandarinInvitations Table ===
Primary Key: PK (INVITE#<code>), SK (METADATA | OBSERVER#<id>)
GSI1: Student view - GSI1PK (STUDENT#<id>), GSI1SK (INVITE#<timestamp>)
GSI2: Active invites - GSI2PK (ACTIVE | EXPIRED), GSI2SK (INVITE#<code>)

Access Patterns:
- Get invitation by code: PK = INVITE#<code>, SK = METADATA
- List student's invitations: GSI1PK = STUDENT#<id>
- List active invitations: GSI2PK = ACTIVE
- List observers for invitation: PK = INVITE#<code>, SK begins_with OBSERVER#

=== TaiwanMandarinContributions Table ===
Primary Key: PK (CONTRIB#<id>), SK (METADATA | VERSION#<n>)
GSI1: Student view - GSI1PK (STUDENT#<id>), GSI1SK (CONTRIB#<timestamp>)
GSI2: Observer view - GSI2PK (OBSERVER#<id>), GSI2SK (CONTRIB#<timestamp>)

Access Patterns:
- Get contribution: PK = CONTRIB#<id>, SK = METADATA
- List student's contributions: GSI1PK = STUDENT#<id>
- List observer's contributions: GSI2PK = OBSERVER#<id>
- Get contribution history: PK = CONTRIB#<id>, SK begins_with VERSION#

=== TaiwanMandarinObserverSessions Table ===
Primary Key: PK (SESSION#<id>), SK (METADATA)
GSI1: Observer sessions - GSI1PK (OBSERVER#<id>), GSI1SK (SESSION#<timestamp>)

Access Patterns:
- Get session: PK = SESSION#<id>, SK = METADATA
- List observer's sessions: GSI1PK = OBSERVER#<id>

Contribution Types:
- WORD: New vocabulary word suggestion
- PHOTO: Photo of sign/text to learn
- VIDEO: Video of pronunciation example
- AUDIO: Audio recording example

Permission Levels:
- view_progress: Can view student's learning progress
- contribute_words: Can suggest new words
- upload_media: Can upload photos/videos
- moderate_content: Can approve/reject other contributions
EOF
}

# Main function
main() {
    print_section "Mandarin Garden Observer Tables Setup"
    
    # Check prerequisites
    if ! aws sts get-caller-identity &> /dev/null; then
        print_error "AWS credentials not configured. Please run 'aws configure' first."
        exit 1
    fi
    
    # Create tables
    create_invitations_table
    create_contributions_table
    create_observer_sessions_table
    
    # Optional: seed data
    seed_sample_data
    
    # Show documentation
    show_schema_documentation
    
    print_section "Setup Complete!"
    
    print_status "Tables created:"
    echo "  - TaiwanMandarinInvitations"
    echo "  - TaiwanMandarinContributions"
    echo "  - TaiwanMandarinObserverSessions"
    echo ""
    print_status "Next steps:"
    echo "  1. Update CDK infrastructure to include new tables"
    echo "  2. Create Observer Service"
    echo "  3. Implement invitation API endpoints"
    echo "  4. Build observer portal UI"
}

# Run main function
main "$@"