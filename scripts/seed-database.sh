#!/bin/bash

# Seed Database for Mandarin Garden Application
# This script initializes DynamoDB tables with default data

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
    
    while true; do
        status=$(aws dynamodb describe-table \
            --table-name "$table_name" \
            --region "$AWS_REGION" \
            --query 'Table.TableStatus' \
            --output text 2>/dev/null || echo "CREATING")
        
        if [ "$status" = "ACTIVE" ]; then
            print_status "Table $table_name is active"
            break
        fi
        
        sleep 2
    done
}

# Seed trial words
seed_trial_words() {
    print_section "Seeding Trial Words"
    
    local table_name="TaiwanMandarinEvents"
    
    if ! table_exists "$table_name"; then
        print_warning "Table $table_name does not exist. Skipping trial words seeding."
        return
    fi
    
    wait_for_table "$table_name"
    
    # Trial word 1: 你好
    aws dynamodb put-item \
        --table-name "$table_name" \
        --region "$AWS_REGION" \
        --item '{
            "PK": {"S": "TRIAL#WORDS"},
            "SK": {"S": "WORD#trial_1"},
            "GSI1PK": {"S": "TRIAL"},
            "GSI1SK": {"S": "ORDER#001"},
            "word_id": {"S": "trial_1"},
            "traditional": {"S": "你好"},
            "simplified": {"S": "你好"},
            "bopomofo": {"S": "ㄋㄧˇ ㄏㄠˇ"},
            "pinyin": {"S": "nǐ hǎo"},
            "taiwan_pinyin": {"S": "ni3 hao3"},
            "english": {"S": "Hello"},
            "french": {"S": "Bonjour"},
            "german": {"S": "Hallo"},
            "persian": {"S": "سلام"},
            "audio_url": {"S": "/audio/ni-hao.mp3"},
            "difficulty": {"N": "1"},
            "hsk_level": {"N": "1"},
            "frequency_rank": {"N": "1"},
            "created_at": {"S": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"},
            "ttl": {"N": "'$(($(date +%s) + 31536000))'"}
        }' \
        --return-consumed-capacity TOTAL || true
    
    # Trial word 2: 謝謝
    aws dynamodb put-item \
        --table-name "$table_name" \
        --region "$AWS_REGION" \
        --item '{
            "PK": {"S": "TRIAL#WORDS"},
            "SK": {"S": "WORD#trial_2"},
            "GSI1PK": {"S": "TRIAL"},
            "GSI1SK": {"S": "ORDER#002"},
            "word_id": {"S": "trial_2"},
            "traditional": {"S": "謝謝"},
            "simplified": {"S": "谢谢"},
            "bopomofo": {"S": "ㄒㄧㄝˋ ㄒㄧㄝˋ"},
            "pinyin": {"S": "xiè xiè"},
            "taiwan_pinyin": {"S": "xie4 xie4"},
            "english": {"S": "Thank you"},
            "french": {"S": "Merci"},
            "german": {"S": "Danke"},
            "persian": {"S": "متشکرم"},
            "audio_url": {"S": "/audio/xie-xie.mp3"},
            "difficulty": {"N": "1"},
            "hsk_level": {"N": "1"},
            "frequency_rank": {"N": "2"},
            "created_at": {"S": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"},
            "ttl": {"N": "'$(($(date +%s) + 31536000))'"}
        }' \
        --return-consumed-capacity TOTAL || true
    
    # Trial word 3: 對不起
    aws dynamodb put-item \
        --table-name "$table_name" \
        --region "$AWS_REGION" \
        --item '{
            "PK": {"S": "TRIAL#WORDS"},
            "SK": {"S": "WORD#trial_3"},
            "GSI1PK": {"S": "TRIAL"},
            "GSI1SK": {"S": "ORDER#003"},
            "word_id": {"S": "trial_3"},
            "traditional": {"S": "對不起"},
            "simplified": {"S": "对不起"},
            "bopomofo": {"S": "ㄉㄨㄟˋ ㄅㄨˋ ㄑㄧˇ"},
            "pinyin": {"S": "duì bù qǐ"},
            "taiwan_pinyin": {"S": "dui4 bu4 qi3"},
            "english": {"S": "Sorry"},
            "french": {"S": "Désolé"},
            "german": {"S": "Entschuldigung"},
            "persian": {"S": "متاسفم"},
            "audio_url": {"S": "/audio/dui-bu-qi.mp3"},
            "difficulty": {"N": "1"},
            "hsk_level": {"N": "1"},
            "frequency_rank": {"N": "5"},
            "created_at": {"S": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"},
            "ttl": {"N": "'$(($(date +%s) + 31536000))'"}
        }' \
        --return-consumed-capacity TOTAL || true
    
    # Trial word 4: 再見
    aws dynamodb put-item \
        --table-name "$table_name" \
        --region "$AWS_REGION" \
        --item '{
            "PK": {"S": "TRIAL#WORDS"},
            "SK": {"S": "WORD#trial_4"},
            "GSI1PK": {"S": "TRIAL"},
            "GSI1SK": {"S": "ORDER#004"},
            "word_id": {"S": "trial_4"},
            "traditional": {"S": "再見"},
            "simplified": {"S": "再见"},
            "bopomofo": {"S": "ㄗㄞˋ ㄐㄧㄢˋ"},
            "pinyin": {"S": "zài jiàn"},
            "taiwan_pinyin": {"S": "zai4 jian4"},
            "english": {"S": "Goodbye"},
            "french": {"S": "Au revoir"},
            "german": {"S": "Auf Wiedersehen"},
            "persian": {"S": "خداحافظ"},
            "audio_url": {"S": "/audio/zai-jian.mp3"},
            "difficulty": {"N": "1"},
            "hsk_level": {"N": "1"},
            "frequency_rank": {"N": "8"},
            "created_at": {"S": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"},
            "ttl": {"N": "'$(($(date +%s) + 31536000))'"}
        }' \
        --return-consumed-capacity TOTAL || true
    
    # Trial word 5: 請
    aws dynamodb put-item \
        --table-name "$table_name" \
        --region "$AWS_REGION" \
        --item '{
            "PK": {"S": "TRIAL#WORDS"},
            "SK": {"S": "WORD#trial_5"},
            "GSI1PK": {"S": "TRIAL"},
            "GSI1SK": {"S": "ORDER#005"},
            "word_id": {"S": "trial_5"},
            "traditional": {"S": "請"},
            "simplified": {"S": "请"},
            "bopomofo": {"S": "ㄑㄧㄥˇ"},
            "pinyin": {"S": "qǐng"},
            "taiwan_pinyin": {"S": "qing3"},
            "english": {"S": "Please"},
            "french": {"S": "S'\''il vous plaît"},
            "german": {"S": "Bitte"},
            "persian": {"S": "لطفا"},
            "audio_url": {"S": "/audio/qing.mp3"},
            "difficulty": {"N": "1"},
            "hsk_level": {"N": "1"},
            "frequency_rank": {"N": "12"},
            "created_at": {"S": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"},
            "ttl": {"N": "'$(($(date +%s) + 31536000))'"}
        }' \
        --return-consumed-capacity TOTAL || true
    
    print_status "Trial words seeded successfully"
}

# Seed system configuration
seed_system_config() {
    print_section "Seeding System Configuration"
    
    local table_name="TaiwanMandarinUsers"
    
    if ! table_exists "$table_name"; then
        print_warning "Table $table_name does not exist. Skipping system config seeding."
        return
    fi
    
    wait_for_table "$table_name"
    
    # System configuration
    aws dynamodb put-item \
        --table-name "$table_name" \
        --region "$AWS_REGION" \
        --item '{
            "PK": {"S": "SYSTEM#CONFIG"},
            "SK": {"S": "SETTINGS#v1"},
            "GSI1PK": {"S": "CONFIG"},
            "GSI1SK": {"S": "ACTIVE"},
            "trial_duration_hours": {"N": "1"},
            "trial_word_limit": {"N": "5"},
            "session_duration_minutes": {"N": "15"},
            "spaced_repetition": {"M": {
                "initial_interval": {"N": "1"},
                "easy_multiplier": {"N": "2.5"},
                "good_multiplier": {"N": "2.0"},
                "hard_multiplier": {"N": "1.3"},
                "again_multiplier": {"N": "0.6"}
            }},
            "subscription_tiers": {"M": {
                "trial": {"M": {
                    "rate_limit": {"N": "10"},
                    "max_words": {"N": "5"},
                    "features": {"L": [{"S": "basic_pronunciation"}]}
                }},
                "starter": {"M": {
                    "rate_limit": {"N": "60"},
                    "max_words": {"N": "100"},
                    "price_monthly": {"N": "4.99"},
                    "features": {"L": [
                        {"S": "pronunciation_analysis"},
                        {"S": "basic_games"},
                        {"S": "progress_tracking"}
                    ]}
                }},
                "pro": {"M": {
                    "rate_limit": {"N": "300"},
                    "max_words": {"N": "1000"},
                    "price_monthly": {"N": "9.99"},
                    "features": {"L": [
                        {"S": "pronunciation_analysis"},
                        {"S": "all_games"},
                        {"S": "progress_tracking"},
                        {"S": "custom_content"},
                        {"S": "offline_sync"}
                    ]}
                }},
                "premium": {"M": {
                    "rate_limit": {"N": "1000"},
                    "max_words": {"N": "10000"},
                    "price_monthly": {"N": "19.99"},
                    "features": {"L": [
                        {"S": "pronunciation_analysis"},
                        {"S": "all_games"},
                        {"S": "progress_tracking"},
                        {"S": "custom_content"},
                        {"S": "offline_sync"},
                        {"S": "ai_tutor"},
                        {"S": "priority_support"}
                    ]}
                }}
            }},
            "created_at": {"S": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"},
            "updated_at": {"S": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"}
        }' \
        --return-consumed-capacity TOTAL || true
    
    print_status "System configuration seeded successfully"
}

# Seed admin user (optional)
seed_admin_user() {
    print_section "Creating Admin User (Optional)"
    
    read -p "Do you want to create an admin user? (y/N) " -n 1 -r
    echo ""
    
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_status "Skipping admin user creation"
        return
    fi
    
    local table_name="TaiwanMandarinUsers"
    
    if ! table_exists "$table_name"; then
        print_warning "Table $table_name does not exist. Skipping admin user creation."
        return
    fi
    
    wait_for_table "$table_name"
    
    read -p "Enter admin email: " admin_email
    admin_id="USER#$(uuidgen | tr '[:upper:]' '[:lower:]')"
    
    aws dynamodb put-item \
        --table-name "$table_name" \
        --region "$AWS_REGION" \
        --item '{
            "PK": {"S": "'"$admin_id"'"},
            "SK": {"S": "PROFILE"},
            "GSI1PK": {"S": "EMAIL#'"$admin_email"'"},
            "GSI1SK": {"S": "USER"},
            "email": {"S": "'"$admin_email"'"},
            "role": {"S": "admin"},
            "subscription_tier": {"S": "premium"},
            "source_languages": {"L": [{"S": "en"}, {"S": "fr"}, {"S": "de"}, {"S": "fa"}]},
            "created_at": {"S": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"},
            "updated_at": {"S": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"}
        }' \
        --return-consumed-capacity TOTAL || true
    
    print_status "Admin user created with email: $admin_email"
}

# Verify seeding
verify_seeding() {
    print_section "Verifying Database Seeding"
    
    # Check trial words
    print_status "Checking trial words..."
    word_count=$(aws dynamodb query \
        --table-name "TaiwanMandarinEvents" \
        --region "$AWS_REGION" \
        --key-condition-expression "PK = :pk" \
        --expression-attribute-values '{":pk":{"S":"TRIAL#WORDS"}}' \
        --select COUNT \
        --query 'Count' \
        --output text 2>/dev/null || echo "0")
    
    print_status "Trial words in database: $word_count"
    
    # Check system config
    print_status "Checking system configuration..."
    config_exists=$(aws dynamodb get-item \
        --table-name "TaiwanMandarinUsers" \
        --region "$AWS_REGION" \
        --key '{"PK":{"S":"SYSTEM#CONFIG"},"SK":{"S":"SETTINGS#v1"}}' \
        --query 'Item.PK.S' \
        --output text 2>/dev/null || echo "NOT_FOUND")
    
    if [ "$config_exists" != "NOT_FOUND" ]; then
        print_status "System configuration exists"
    else
        print_warning "System configuration not found"
    fi
}

# Main function
main() {
    print_section "Mandarin Garden Database Seeding"
    
    # Check prerequisites
    if ! aws sts get-caller-identity &> /dev/null; then
        print_error "AWS credentials not configured. Please run 'aws configure' first."
        exit 1
    fi
    
    # Seed data
    seed_trial_words
    seed_system_config
    seed_admin_user
    verify_seeding
    
    print_section "Database Seeding Complete!"
    
    print_status "Next steps:"
    echo "  1. Test the trial word endpoints"
    echo "  2. Verify system configuration is loaded correctly"
    echo "  3. Test user registration and authentication"
}

# Run main function
main "$@"