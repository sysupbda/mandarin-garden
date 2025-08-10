use anyhow::Result;
use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

// ========================================
// JWT Claims and Token Management
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct JWTClaims {
    pub sub: String,        // user_id
    pub email: String,
    pub tier: String,       // subscription tier
    pub quota: u32,         // monthly quota
    pub permissions: Vec<String>,
    pub exp: usize,
    pub iat: usize,
    pub iss: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ObserverClaims {
    pub sub: String,        // observer_id
    pub student_id: String, // student being observed
    pub invitation_code: String,
    pub permissions: Vec<String>,
    pub role: String,       // teacher, friend, parent, tutor
    pub exp: usize,
    pub iat: usize,
    pub iss: String,
}

pub struct TokenManager {
    jwt_secret: String,
}

impl TokenManager {
    pub fn new(jwt_secret: String) -> Self {
        Self { jwt_secret }
    }

    pub fn generate_jwt(&self, user_id: &str, email: &str, tier: &str) -> Result<String> {
        let now = Utc::now();
        let exp = now + Duration::hours(24);

        let claims = JWTClaims {
            sub: user_id.to_string(),
            email: email.to_string(),
            tier: tier.to_string(),
            quota: get_quota_for_tier(tier),
            permissions: get_permissions_for_tier(tier),
            exp: exp.timestamp() as usize,
            iat: now.timestamp() as usize,
            iss: "mandarin-garden-auth".to_string(),
        };

        let token = encode(
            &Header::new(Algorithm::HS256),
            &claims,
            &EncodingKey::from_secret(self.jwt_secret.as_bytes()),
        )?;

        Ok(token)
    }

    pub fn generate_jwt_with_expiry(
        &self,
        user_id: &str,
        email: &str,
        tier: &str,
        duration: Duration,
    ) -> Result<String> {
        let now = Utc::now();
        let exp = now + duration;

        let claims = JWTClaims {
            sub: user_id.to_string(),
            email: email.to_string(),
            tier: tier.to_string(),
            quota: get_quota_for_tier(tier),
            permissions: get_permissions_for_tier(tier),
            exp: exp.timestamp() as usize,
            iat: now.timestamp() as usize,
            iss: "mandarin-garden-auth".to_string(),
        };

        let token = encode(
            &Header::new(Algorithm::HS256),
            &claims,
            &EncodingKey::from_secret(self.jwt_secret.as_bytes()),
        )?;

        Ok(token)
    }

    pub fn validate_jwt(&self, token: &str) -> Result<JWTClaims> {
        let validation = Validation::new(Algorithm::HS256);
        let token_data = decode::<JWTClaims>(
            token,
            &DecodingKey::from_secret(self.jwt_secret.as_bytes()),
            &validation,
        )?;
        
        // Manual expiry check
        let now = Utc::now().timestamp() as usize;
        if token_data.claims.exp < now {
            return Err(anyhow::anyhow!("Token has expired"));
        }

        Ok(token_data.claims)
    }

    pub fn generate_observer_jwt(
        &self,
        observer_id: &str,
        student_id: &str,
        invitation_code: &str,
        role: &str,
        permissions: Vec<String>,
    ) -> Result<String> {
        let now = Utc::now();
        let exp = now + Duration::days(30);

        let claims = ObserverClaims {
            sub: observer_id.to_string(),
            student_id: student_id.to_string(),
            invitation_code: invitation_code.to_string(),
            permissions,
            role: role.to_string(),
            exp: exp.timestamp() as usize,
            iat: now.timestamp() as usize,
            iss: "mandarin-garden-auth".to_string(),
        };

        let token = encode(
            &Header::new(Algorithm::HS256),
            &claims,
            &EncodingKey::from_secret(self.jwt_secret.as_bytes()),
        )?;

        Ok(token)
    }

    pub fn validate_observer_jwt(&self, token: &str) -> Result<ObserverClaims> {
        let validation = Validation::new(Algorithm::HS256);
        let token_data = decode::<ObserverClaims>(
            token,
            &DecodingKey::from_secret(self.jwt_secret.as_bytes()),
            &validation,
        )?;
        
        // Manual expiry check
        let now = Utc::now().timestamp() as usize;
        if token_data.claims.exp < now {
            return Err(anyhow::anyhow!("Token has expired"));
        }

        Ok(token_data.claims)
    }
}

// ========================================
// Subscription Management
// ========================================

pub fn get_quota_for_tier(tier: &str) -> u32 {
    match tier {
        "starter" => 10_000,
        "pro" => 50_000,
        "premium" => 1_000_000,
        "trial" => 100,
        _ => 5_000,
    }
}

pub fn get_permissions_for_tier(tier: &str) -> Vec<String> {
    match tier {
        "premium" => vec![
            "llm.claude".to_string(),
            "llm.gpt4".to_string(),
            "tts.premium".to_string(),
            "analysis.advanced".to_string(),
            "offline.sync".to_string(),
            "export.data".to_string(),
        ],
        "pro" => vec![
            "llm.claude".to_string(),
            "tts.standard".to_string(),
            "analysis.standard".to_string(),
            "offline.sync".to_string(),
        ],
        "starter" => vec![
            "llm.basic".to_string(),
            "tts.basic".to_string(),
            "analysis.basic".to_string(),
        ],
        "trial" => vec![
            "llm.basic".to_string(),
            "tts.basic".to_string(),
        ],
        _ => vec!["llm.basic".to_string()],
    }
}

// ========================================
// NATS Account Configuration
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct NATSAccountConfig {
    pub account_id: String,
    pub user_id: String,
    pub max_connections: u32,
    pub max_subscriptions: u32,
    pub max_payload_size: u64,
    pub max_storage: u64,
    pub subjects: SubjectPermissions,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SubjectPermissions {
    pub publish: Vec<String>,
    pub subscribe: Vec<String>,
}

pub fn create_nats_account_config(user_id: &str, tier: &str) -> NATSAccountConfig {
    let account_id = format!("USER_{}", user_id);

    NATSAccountConfig {
        account_id: account_id.clone(),
        user_id: user_id.to_string(),
        max_connections: match tier {
            "premium" => 10,
            "pro" => 5,
            "starter" => 3,
            "trial" => 1,
            _ => 2,
        },
        max_subscriptions: match tier {
            "premium" => 1000,
            "pro" => 500,
            "starter" => 200,
            "trial" => 50,
            _ => 100,
        },
        max_payload_size: 1_048_576, // 1MB
        max_storage: match tier {
            "premium" => 10_737_418_240, // 10GB
            "pro" => 5_368_709_120,      // 5GB
            "starter" => 2_147_483_648,  // 2GB
            "trial" => 104_857_600,       // 100MB
            _ => 1_073_741_824,          // 1GB
        },
        subjects: SubjectPermissions {
            publish: vec![
                format!("learning.{}.>", user_id),
                format!("progress.{}.>", user_id),
                format!("metrics.{}.>", user_id),
            ],
            subscribe: vec![
                format!("learning.{}.>", user_id),
                format!("progress.{}.>", user_id),
                format!("metrics.{}.>", user_id),
                "system.announcements".to_string(),
            ],
        },
    }
}

// ========================================
// Trial User Management
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct TrialUser {
    pub trial_id: String,
    pub device_id: String,
    pub created_at: String,
    pub expires_at: String,
    pub words_completed: u32,
    pub source_languages: Vec<String>,
    pub converted: bool,
}

impl TrialUser {
    pub fn new(device_id: String, languages: Vec<String>) -> Self {
        let trial_id = format!("TRIAL_{}", Uuid::new_v4());
        let now = Utc::now();
        let expires_at = now + Duration::hours(1);

        Self {
            trial_id,
            device_id,
            created_at: now.to_rfc3339(),
            expires_at: expires_at.to_rfc3339(),
            words_completed: 0,
            source_languages: languages,
            converted: false,
        }
    }

    pub fn is_expired(&self) -> bool {
        if let Ok(expires) = chrono::DateTime::parse_from_rfc3339(&self.expires_at) {
            expires < Utc::now()
        } else {
            true
        }
    }

    pub fn can_continue(&self) -> bool {
        !self.is_expired() && self.words_completed < 5 && !self.converted
    }
}

// ========================================
// Password Management
// ========================================

use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};

pub fn hash_password(password: &str) -> Result<String> {
    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();
    let password_hash = argon2
        .hash_password(password.as_bytes(), &salt)
        .map_err(|e| anyhow::anyhow!("Failed to hash password: {}", e))?;
    Ok(password_hash.to_string())
}

pub fn verify_password(password: &str, hash: &str) -> Result<bool> {
    let parsed_hash = PasswordHash::new(hash)
        .map_err(|e| anyhow::anyhow!("Failed to parse password hash: {}", e))?;
    let argon2 = Argon2::default();
    Ok(argon2.verify_password(password.as_bytes(), &parsed_hash).is_ok())
}

// ========================================
// Validation Helpers
// ========================================

pub fn validate_email(email: &str) -> bool {
    // Basic email validation
    let parts: Vec<&str> = email.split('@').collect();
    if parts.len() != 2 {
        return false;
    }
    
    let local = parts[0];
    let domain = parts[1];
    
    if local.is_empty() || domain.is_empty() {
        return false;
    }
    
    // Check domain has at least one dot
    if !domain.contains('.') {
        return false;
    }
    
    // Check no consecutive dots
    if email.contains("..") {
        return false;
    }
    
    true
}

pub fn validate_password(password: &str) -> Result<()> {
    if password.len() < 8 {
        return Err(anyhow::anyhow!("Password must be at least 8 characters"));
    }
    
    let has_upper = password.chars().any(|c| c.is_ascii_uppercase());
    let has_lower = password.chars().any(|c| c.is_ascii_lowercase());
    let has_digit = password.chars().any(|c| c.is_ascii_digit());
    let has_special = password.chars().any(|c| !c.is_ascii_alphanumeric());
    
    if !has_upper {
        return Err(anyhow::anyhow!("Password must contain at least one uppercase letter"));
    }
    if !has_lower {
        return Err(anyhow::anyhow!("Password must contain at least one lowercase letter"));
    }
    if !has_digit {
        return Err(anyhow::anyhow!("Password must contain at least one digit"));
    }
    if !has_special {
        return Err(anyhow::anyhow!("Password must contain at least one special character"));
    }
    
    Ok(())
}

pub fn generate_invitation_code() -> String {
    // Generate a readable 8-character code
    let chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut code = String::new();
    let mut rng = rand::thread_rng();
    
    for _ in 0..8 {
        let idx = rand::Rng::gen_range(&mut rng, 0..chars.len());
        code.push(chars.chars().nth(idx).unwrap());
    }
    
    // Format as XXXX-XXXX
    format!("{}-{}", &code[0..4], &code[4..8])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_jwt_generation_and_validation() {
        let manager = TokenManager::new("test_secret_key_123".to_string());
        
        let token = manager.generate_jwt("user123", "test@example.com", "pro").unwrap();
        assert!(!token.is_empty());
        
        let claims = manager.validate_jwt(&token).unwrap();
        assert_eq!(claims.sub, "user123");
        assert_eq!(claims.email, "test@example.com");
        assert_eq!(claims.tier, "pro");
        assert_eq!(claims.quota, 50_000);
        assert!(claims.permissions.contains(&"llm.claude".to_string()));
    }

    #[test]
    fn test_jwt_expiry() {
        let manager = TokenManager::new("test_secret_key_123".to_string());
        
        // Generate token with very short expiry
        let token = manager.generate_jwt_with_expiry(
            "user123",
            "test@example.com",
            "starter",
            Duration::milliseconds(-1000), // Already expired by 1 second
        ).unwrap();
        
        // Should fail validation due to expiry
        let result = manager.validate_jwt(&token);
        match &result {
            Ok(_) => panic!("Expected token validation to fail for expired token"),
            Err(e) => {
                // Expected error, check it's about expiry
                let error_msg = e.to_string();
                assert!(error_msg.contains("exp") || error_msg.contains("expired"), 
                    "Expected expiry error but got: {}", error_msg);
            }
        }
    }

    #[test]
    fn test_observer_jwt() {
        let manager = TokenManager::new("test_secret_key_123".to_string());
        
        let permissions = vec!["view_progress".to_string(), "contribute_words".to_string()];
        let token = manager.generate_observer_jwt(
            "observer123",
            "student456",
            "ABCD-1234",
            "teacher",
            permissions.clone(),
        ).unwrap();
        
        let claims = manager.validate_observer_jwt(&token).unwrap();
        assert_eq!(claims.sub, "observer123");
        assert_eq!(claims.student_id, "student456");
        assert_eq!(claims.invitation_code, "ABCD-1234");
        assert_eq!(claims.role, "teacher");
        assert_eq!(claims.permissions, permissions);
    }

    #[test]
    fn test_quota_for_tiers() {
        assert_eq!(get_quota_for_tier("starter"), 10_000);
        assert_eq!(get_quota_for_tier("pro"), 50_000);
        assert_eq!(get_quota_for_tier("premium"), 1_000_000);
        assert_eq!(get_quota_for_tier("trial"), 100);
        assert_eq!(get_quota_for_tier("unknown"), 5_000);
    }

    #[test]
    fn test_permissions_for_tiers() {
        let premium_perms = get_permissions_for_tier("premium");
        assert!(premium_perms.contains(&"llm.claude".to_string()));
        assert!(premium_perms.contains(&"llm.gpt4".to_string()));
        assert!(premium_perms.contains(&"export.data".to_string()));
        
        let pro_perms = get_permissions_for_tier("pro");
        assert!(pro_perms.contains(&"llm.claude".to_string()));
        assert!(!pro_perms.contains(&"llm.gpt4".to_string()));
        
        let trial_perms = get_permissions_for_tier("trial");
        assert_eq!(trial_perms.len(), 2);
    }

    #[test]
    fn test_nats_account_config() {
        let config = create_nats_account_config("user123", "premium");
        
        assert_eq!(config.account_id, "USER_user123");
        assert_eq!(config.user_id, "user123");
        assert_eq!(config.max_connections, 10);
        assert_eq!(config.max_subscriptions, 1000);
        assert_eq!(config.max_storage, 10_737_418_240);
        
        assert!(config.subjects.publish.contains(&"learning.user123.>".to_string()));
        assert!(config.subjects.subscribe.contains(&"system.announcements".to_string()));
    }

    #[test]
    fn test_trial_user_creation() {
        let trial = TrialUser::new(
            "device123".to_string(),
            vec!["en".to_string(), "fr".to_string()],
        );
        
        assert!(trial.trial_id.starts_with("TRIAL_"));
        assert_eq!(trial.device_id, "device123");
        assert_eq!(trial.source_languages, vec!["en", "fr"]);
        assert_eq!(trial.words_completed, 0);
        assert!(!trial.converted);
        assert!(!trial.is_expired());
        assert!(trial.can_continue());
    }

    #[test]
    fn test_trial_user_limits() {
        let mut trial = TrialUser::new("device123".to_string(), vec!["en".to_string()]);
        
        // Test word limit
        trial.words_completed = 5;
        assert!(!trial.can_continue());
        
        // Test conversion flag
        trial.words_completed = 3;
        trial.converted = true;
        assert!(!trial.can_continue());
    }

    #[test]
    fn test_password_hashing() {
        let password = "MySecurePassword123!";
        let hash = hash_password(password).unwrap();
        
        assert!(!hash.is_empty());
        assert_ne!(hash, password); // Should not store plain text
        
        // Verify correct password
        assert!(verify_password(password, &hash).unwrap());
        
        // Verify incorrect password
        assert!(!verify_password("WrongPassword", &hash).unwrap());
    }

    #[test]
    fn test_email_validation() {
        assert!(validate_email("test@example.com"));
        assert!(validate_email("user.name@company.co.uk"));
        assert!(validate_email("user+tag@example.com"));
        
        assert!(!validate_email("invalid"));
        assert!(!validate_email("@example.com"));
        assert!(!validate_email("test@"));
        assert!(!validate_email("test@domain"));
        assert!(!validate_email("test..user@example.com"));
    }

    #[test]
    fn test_password_validation() {
        assert!(validate_password("ValidPass123!").is_ok());
        assert!(validate_password("Another$ecure1").is_ok());
        
        assert!(validate_password("short").is_err()); // Too short
        assert!(validate_password("nouppercase123!").is_err()); // No uppercase
        assert!(validate_password("NOLOWERCASE123!").is_err()); // No lowercase
        assert!(validate_password("NoDigitsHere!").is_err()); // No digits
        assert!(validate_password("NoSpecialChar123").is_err()); // No special chars
    }

    #[test]
    fn test_invitation_code_generation() {
        let code1 = generate_invitation_code();
        let code2 = generate_invitation_code();
        
        assert_eq!(code1.len(), 9); // XXXX-XXXX format
        assert!(code1.contains('-'));
        assert_ne!(code1, code2); // Should be unique
        
        // Check format
        let parts: Vec<&str> = code1.split('-').collect();
        assert_eq!(parts.len(), 2);
        assert_eq!(parts[0].len(), 4);
        assert_eq!(parts[1].len(), 4);
    }

    #[test]
    fn test_jwt_invalid_secret() {
        let manager1 = TokenManager::new("secret1".to_string());
        let manager2 = TokenManager::new("secret2".to_string());
        
        let token = manager1.generate_jwt("user123", "test@example.com", "pro").unwrap();
        
        // Should fail with different secret
        let result = manager2.validate_jwt(&token);
        assert!(result.is_err());
    }

    #[test]
    fn test_nats_config_for_all_tiers() {
        let tiers = vec!["trial", "starter", "pro", "premium", "unknown"];
        
        for tier in tiers {
            let config = create_nats_account_config("user123", tier);
            assert!(config.max_connections > 0);
            assert!(config.max_subscriptions > 0);
            assert!(config.max_storage > 0);
            assert!(!config.subjects.publish.is_empty());
            assert!(!config.subjects.subscribe.is_empty());
        }
    }
}