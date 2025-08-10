use anyhow::Result;
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};

// ========================================
// Invitation Management
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Invitation {
    pub invitation_code: String,
    pub student_id: String,
    pub student_name: String,
    pub invitation_type: InvitationType,
    pub permissions: Vec<Permission>,
    pub max_uses: Option<u32>,
    pub current_uses: u32,
    pub expires_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub created_by: String,
    pub status: InvitationStatus,
    pub custom_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum InvitationType {
    Teacher,
    Friend,
    Parent,
    Tutor,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Permission {
    ViewProgress,
    ContributeWords,
    UploadMedia,
    ModerateContent,
    ViewAnalytics,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum InvitationStatus {
    Active,
    Expired,
    Revoked,
    Exhausted,
}

impl Invitation {
    pub fn new(
        student_id: String,
        student_name: String,
        invitation_type: InvitationType,
        created_by: String,
        duration_days: i64,
    ) -> Self {
        let now = Utc::now();
        let permissions = Self::default_permissions_for_type(&invitation_type);
        
        Self {
            invitation_code: generate_invitation_code(),
            student_id,
            student_name,
            invitation_type,
            permissions,
            max_uses: Some(10), // Default max uses
            current_uses: 0,
            expires_at: now + Duration::days(duration_days),
            created_at: now,
            created_by,
            status: InvitationStatus::Active,
            custom_message: None,
        }
    }

    fn default_permissions_for_type(invitation_type: &InvitationType) -> Vec<Permission> {
        match invitation_type {
            InvitationType::Teacher => vec![
                Permission::ViewProgress,
                Permission::ContributeWords,
                Permission::UploadMedia,
                Permission::ModerateContent,
                Permission::ViewAnalytics,
            ],
            InvitationType::Parent => vec![
                Permission::ViewProgress,
                Permission::ViewAnalytics,
            ],
            InvitationType::Friend => vec![
                Permission::ViewProgress,
                Permission::ContributeWords,
            ],
            InvitationType::Tutor => vec![
                Permission::ViewProgress,
                Permission::ContributeWords,
                Permission::UploadMedia,
                Permission::ViewAnalytics,
            ],
        }
    }

    pub fn is_valid(&self) -> bool {
        match self.status {
            InvitationStatus::Active => {
                let not_expired = Utc::now() < self.expires_at;
                let has_uses = self.max_uses.map_or(true, |max| self.current_uses < max);
                not_expired && has_uses
            }
            _ => false,
        }
    }

    pub fn use_invitation(&mut self) -> Result<()> {
        if !self.is_valid() {
            return Err(anyhow::anyhow!("Invitation is no longer valid"));
        }

        self.current_uses += 1;
        
        if let Some(max) = self.max_uses {
            if self.current_uses >= max {
                self.status = InvitationStatus::Exhausted;
            }
        }
        
        Ok(())
    }

    pub fn revoke(&mut self) {
        self.status = InvitationStatus::Revoked;
    }

    pub fn update_expiry_if_needed(&mut self) {
        if Utc::now() >= self.expires_at && self.status == InvitationStatus::Active {
            self.status = InvitationStatus::Expired;
        }
    }
}

// ========================================
// Observer Management
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Observer {
    pub observer_id: String,
    pub name: String,
    pub email: Option<String>,
    pub invitation_code: String,
    pub student_id: String,
    pub role: InvitationType,
    pub permissions: Vec<Permission>,
    pub joined_at: DateTime<Utc>,
    pub last_active: DateTime<Utc>,
    pub contributions_count: u32,
}

impl Observer {
    pub fn from_invitation(
        invitation: &Invitation,
        name: String,
        email: Option<String>,
    ) -> Self {
        let observer_id = uuid::Uuid::new_v4().to_string();
        let now = Utc::now();
        
        Self {
            observer_id,
            name,
            email,
            invitation_code: invitation.invitation_code.clone(),
            student_id: invitation.student_id.clone(),
            role: invitation.invitation_type.clone(),
            permissions: invitation.permissions.clone(),
            joined_at: now,
            last_active: now,
            contributions_count: 0,
        }
    }

    pub fn has_permission(&self, permission: &Permission) -> bool {
        self.permissions.contains(permission)
    }

    pub fn record_activity(&mut self) {
        self.last_active = Utc::now();
    }

    pub fn increment_contributions(&mut self) {
        self.contributions_count += 1;
        self.record_activity();
    }
}

// ========================================
// Contribution Management
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Contribution {
    pub contribution_id: String,
    pub observer_id: String,
    pub student_id: String,
    pub word_id: String,
    pub contribution_type: ContributionType,
    pub content: ContributionContent,
    pub quality_score: Option<f32>,
    pub status: ContributionStatus,
    pub created_at: DateTime<Utc>,
    pub reviewed_at: Option<DateTime<Utc>>,
    pub reviewed_by: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ContributionType {
    PronunciationRecording,
    ContextSentence,
    CulturalNote,
    MemoryTip,
    Image,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ContributionContent {
    Audio(Vec<u8>),
    Text(String),
    Image(Vec<u8>),
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ContributionStatus {
    Pending,
    Approved,
    Rejected,
    AutoApproved,
}

impl Contribution {
    pub fn new(
        observer_id: String,
        student_id: String,
        word_id: String,
        contribution_type: ContributionType,
        content: ContributionContent,
    ) -> Self {
        Self {
            contribution_id: uuid::Uuid::new_v4().to_string(),
            observer_id,
            student_id,
            word_id,
            contribution_type,
            content,
            quality_score: None,
            status: ContributionStatus::Pending,
            created_at: Utc::now(),
            reviewed_at: None,
            reviewed_by: None,
        }
    }

    pub fn validate(&self) -> Result<()> {
        match &self.content {
            ContributionContent::Text(text) => {
                if text.is_empty() {
                    return Err(anyhow::anyhow!("Text content cannot be empty"));
                }
                if text.len() > 1000 {
                    return Err(anyhow::anyhow!("Text content too long (max 1000 chars)"));
                }
            }
            ContributionContent::Audio(data) => {
                if data.is_empty() {
                    return Err(anyhow::anyhow!("Audio content cannot be empty"));
                }
                if data.len() > 10_485_760 { // 10MB
                    return Err(anyhow::anyhow!("Audio file too large (max 10MB)"));
                }
            }
            ContributionContent::Image(data) => {
                if data.is_empty() {
                    return Err(anyhow::anyhow!("Image content cannot be empty"));
                }
                if data.len() > 5_242_880 { // 5MB
                    return Err(anyhow::anyhow!("Image file too large (max 5MB)"));
                }
            }
        }
        Ok(())
    }

    pub fn auto_approve_if_eligible(&mut self, observer: &Observer) -> bool {
        // Auto-approve for teachers and high-contribution observers
        let should_auto_approve = observer.role == InvitationType::Teacher 
            || observer.contributions_count >= 50;
        
        if should_auto_approve && self.status == ContributionStatus::Pending {
            self.status = ContributionStatus::AutoApproved;
            self.reviewed_at = Some(Utc::now());
            self.quality_score = Some(0.8); // Default quality for auto-approved
            true
        } else {
            false
        }
    }

    pub fn review(
        &mut self,
        approved: bool,
        quality_score: Option<f32>,
        reviewer_id: String,
    ) -> Result<()> {
        if self.status != ContributionStatus::Pending {
            return Err(anyhow::anyhow!("Contribution already reviewed"));
        }

        self.status = if approved {
            ContributionStatus::Approved
        } else {
            ContributionStatus::Rejected
        };
        
        self.quality_score = quality_score;
        self.reviewed_at = Some(Utc::now());
        self.reviewed_by = Some(reviewer_id);
        
        Ok(())
    }
}

// ========================================
// Session Management
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ObserverSession {
    pub session_id: String,
    pub observer_id: String,
    pub student_id: String,
    pub invitation_code: String,
    pub permissions: Vec<Permission>,
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
}

impl ObserverSession {
    pub fn new(
        observer: &Observer,
        duration_hours: i64,
        ip_address: Option<String>,
        user_agent: Option<String>,
    ) -> Self {
        let now = Utc::now();
        
        Self {
            session_id: uuid::Uuid::new_v4().to_string(),
            observer_id: observer.observer_id.clone(),
            student_id: observer.student_id.clone(),
            invitation_code: observer.invitation_code.clone(),
            permissions: observer.permissions.clone(),
            created_at: now,
            expires_at: now + Duration::hours(duration_hours),
            ip_address,
            user_agent,
        }
    }

    pub fn is_valid(&self) -> bool {
        Utc::now() < self.expires_at
    }
}

// ========================================
// Helper Functions
// ========================================

pub fn generate_invitation_code() -> String {
    use rand::Rng;
    
    const CHARS: &str = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut rng = rand::thread_rng();
    let code: String = (0..8)
        .map(|_| {
            let idx = rng.gen_range(0..CHARS.len());
            CHARS.chars().nth(idx).unwrap()
        })
        .collect();
    
    format!("{}-{}", &code[0..4], &code[4..8])
}

pub fn validate_invitation_code(code: &str) -> bool {
    // Format: XXXX-XXXX where X is alphanumeric (excluding confusing chars)
    if code.len() != 9 {
        return false;
    }
    
    let parts: Vec<&str> = code.split('-').collect();
    if parts.len() != 2 || parts[0].len() != 4 || parts[1].len() != 4 {
        return false;
    }
    
    const VALID_CHARS: &str = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    code.chars()
        .filter(|c| *c != '-')
        .all(|c| VALID_CHARS.contains(c))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_invitation_creation() {
        let invitation = Invitation::new(
            "student123".to_string(),
            "John Doe".to_string(),
            InvitationType::Teacher,
            "admin".to_string(),
            30,
        );
        
        assert!(!invitation.invitation_code.is_empty());
        assert_eq!(invitation.student_id, "student123");
        assert_eq!(invitation.invitation_type, InvitationType::Teacher);
        assert_eq!(invitation.status, InvitationStatus::Active);
        assert_eq!(invitation.current_uses, 0);
        assert!(invitation.is_valid());
    }

    #[test]
    fn test_invitation_permissions() {
        let teacher_inv = Invitation::new(
            "s1".to_string(),
            "Student".to_string(),
            InvitationType::Teacher,
            "admin".to_string(),
            30,
        );
        assert_eq!(teacher_inv.permissions.len(), 5);
        assert!(teacher_inv.permissions.contains(&Permission::ModerateContent));
        
        let parent_inv = Invitation::new(
            "s2".to_string(),
            "Student".to_string(),
            InvitationType::Parent,
            "admin".to_string(),
            30,
        );
        assert_eq!(parent_inv.permissions.len(), 2);
        assert!(!parent_inv.permissions.contains(&Permission::ModerateContent));
    }

    #[test]
    fn test_invitation_usage() {
        let mut invitation = Invitation::new(
            "s1".to_string(),
            "Student".to_string(),
            InvitationType::Friend,
            "admin".to_string(),
            30,
        );
        invitation.max_uses = Some(2);
        
        assert!(invitation.is_valid());
        
        // First use
        invitation.use_invitation().unwrap();
        assert_eq!(invitation.current_uses, 1);
        assert!(invitation.is_valid());
        
        // Second use (exhausts invitation)
        invitation.use_invitation().unwrap();
        assert_eq!(invitation.current_uses, 2);
        assert_eq!(invitation.status, InvitationStatus::Exhausted);
        assert!(!invitation.is_valid());
        
        // Third use should fail
        assert!(invitation.use_invitation().is_err());
    }

    #[test]
    fn test_invitation_expiry() {
        let mut invitation = Invitation::new(
            "s1".to_string(),
            "Student".to_string(),
            InvitationType::Tutor,
            "admin".to_string(),
            -1, // Already expired
        );
        
        invitation.update_expiry_if_needed();
        assert_eq!(invitation.status, InvitationStatus::Expired);
        assert!(!invitation.is_valid());
    }

    #[test]
    fn test_invitation_revoke() {
        let mut invitation = Invitation::new(
            "s1".to_string(),
            "Student".to_string(),
            InvitationType::Friend,
            "admin".to_string(),
            30,
        );
        
        assert!(invitation.is_valid());
        invitation.revoke();
        assert_eq!(invitation.status, InvitationStatus::Revoked);
        assert!(!invitation.is_valid());
    }

    #[test]
    fn test_observer_creation() {
        let invitation = Invitation::new(
            "s1".to_string(),
            "Student".to_string(),
            InvitationType::Teacher,
            "admin".to_string(),
            30,
        );
        
        let observer = Observer::from_invitation(
            &invitation,
            "Ms. Smith".to_string(),
            Some("smith@school.com".to_string()),
        );
        
        assert!(!observer.observer_id.is_empty());
        assert_eq!(observer.name, "Ms. Smith");
        assert_eq!(observer.student_id, "s1");
        assert_eq!(observer.role, InvitationType::Teacher);
        assert_eq!(observer.permissions, invitation.permissions);
        assert_eq!(observer.contributions_count, 0);
    }

    #[test]
    fn test_observer_permissions() {
        let invitation = Invitation::new(
            "s1".to_string(),
            "Student".to_string(),
            InvitationType::Teacher,
            "admin".to_string(),
            30,
        );
        
        let observer = Observer::from_invitation(
            &invitation,
            "Teacher".to_string(),
            None,
        );
        
        assert!(observer.has_permission(&Permission::ModerateContent));
        assert!(observer.has_permission(&Permission::ViewProgress));
    }

    #[test]
    fn test_observer_activity() {
        let invitation = Invitation::new(
            "s1".to_string(),
            "Student".to_string(),
            InvitationType::Friend,
            "admin".to_string(),
            30,
        );
        
        let mut observer = Observer::from_invitation(
            &invitation,
            "Friend".to_string(),
            None,
        );
        
        let initial_active = observer.last_active;
        
        // Simulate time passing
        std::thread::sleep(std::time::Duration::from_millis(10));
        
        observer.record_activity();
        assert!(observer.last_active > initial_active);
        
        observer.increment_contributions();
        assert_eq!(observer.contributions_count, 1);
    }

    #[test]
    fn test_contribution_creation() {
        let contribution = Contribution::new(
            "observer123".to_string(),
            "student456".to_string(),
            "word789".to_string(),
            ContributionType::ContextSentence,
            ContributionContent::Text("这是一个例句。".to_string()),
        );
        
        assert!(!contribution.contribution_id.is_empty());
        assert_eq!(contribution.status, ContributionStatus::Pending);
        assert!(contribution.quality_score.is_none());
        assert!(contribution.reviewed_at.is_none());
    }

    #[test]
    fn test_contribution_validation() {
        // Valid text contribution
        let valid_text = Contribution::new(
            "o1".to_string(),
            "s1".to_string(),
            "w1".to_string(),
            ContributionType::ContextSentence,
            ContributionContent::Text("Valid sentence".to_string()),
        );
        assert!(valid_text.validate().is_ok());
        
        // Empty text
        let empty_text = Contribution::new(
            "o1".to_string(),
            "s1".to_string(),
            "w1".to_string(),
            ContributionType::ContextSentence,
            ContributionContent::Text("".to_string()),
        );
        assert!(empty_text.validate().is_err());
        
        // Too long text
        let long_text = Contribution::new(
            "o1".to_string(),
            "s1".to_string(),
            "w1".to_string(),
            ContributionType::ContextSentence,
            ContributionContent::Text("x".repeat(1001)),
        );
        assert!(long_text.validate().is_err());
        
        // Valid audio
        let valid_audio = Contribution::new(
            "o1".to_string(),
            "s1".to_string(),
            "w1".to_string(),
            ContributionType::PronunciationRecording,
            ContributionContent::Audio(vec![1, 2, 3, 4]),
        );
        assert!(valid_audio.validate().is_ok());
        
        // Too large audio
        let large_audio = Contribution::new(
            "o1".to_string(),
            "s1".to_string(),
            "w1".to_string(),
            ContributionType::PronunciationRecording,
            ContributionContent::Audio(vec![0; 11_000_000]),
        );
        assert!(large_audio.validate().is_err());
    }

    #[test]
    fn test_contribution_auto_approve() {
        let invitation = Invitation::new(
            "s1".to_string(),
            "Student".to_string(),
            InvitationType::Teacher,
            "admin".to_string(),
            30,
        );
        
        let observer = Observer::from_invitation(
            &invitation,
            "Teacher".to_string(),
            None,
        );
        
        let mut contribution = Contribution::new(
            observer.observer_id.clone(),
            "s1".to_string(),
            "w1".to_string(),
            ContributionType::MemoryTip,
            ContributionContent::Text("Remember this!".to_string()),
        );
        
        // Teacher should auto-approve
        assert!(contribution.auto_approve_if_eligible(&observer));
        assert_eq!(contribution.status, ContributionStatus::AutoApproved);
        assert!(contribution.quality_score.is_some());
        
        // Friend should not auto-approve
        let friend_inv = Invitation::new(
            "s2".to_string(),
            "Student".to_string(),
            InvitationType::Friend,
            "admin".to_string(),
            30,
        );
        let friend = Observer::from_invitation(&friend_inv, "Friend".to_string(), None);
        
        let mut friend_contrib = Contribution::new(
            friend.observer_id.clone(),
            "s2".to_string(),
            "w2".to_string(),
            ContributionType::MemoryTip,
            ContributionContent::Text("Tip".to_string()),
        );
        
        assert!(!friend_contrib.auto_approve_if_eligible(&friend));
        assert_eq!(friend_contrib.status, ContributionStatus::Pending);
    }

    #[test]
    fn test_contribution_review() {
        let mut contribution = Contribution::new(
            "o1".to_string(),
            "s1".to_string(),
            "w1".to_string(),
            ContributionType::CulturalNote,
            ContributionContent::Text("Cultural context".to_string()),
        );
        
        // Approve
        contribution.review(true, Some(0.9), "reviewer1".to_string()).unwrap();
        assert_eq!(contribution.status, ContributionStatus::Approved);
        assert_eq!(contribution.quality_score, Some(0.9));
        assert!(contribution.reviewed_at.is_some());
        assert_eq!(contribution.reviewed_by, Some("reviewer1".to_string()));
        
        // Cannot review again
        assert!(contribution.review(false, None, "reviewer2".to_string()).is_err());
    }

    #[test]
    fn test_session_creation() {
        let invitation = Invitation::new(
            "s1".to_string(),
            "Student".to_string(),
            InvitationType::Parent,
            "admin".to_string(),
            30,
        );
        
        let observer = Observer::from_invitation(
            &invitation,
            "Parent".to_string(),
            None,
        );
        
        let session = ObserverSession::new(
            &observer,
            24,
            Some("192.168.1.1".to_string()),
            Some("Mozilla/5.0".to_string()),
        );
        
        assert!(!session.session_id.is_empty());
        assert_eq!(session.observer_id, observer.observer_id);
        assert_eq!(session.student_id, "s1");
        assert!(session.is_valid());
    }

    #[test]
    fn test_session_expiry() {
        let invitation = Invitation::new(
            "s1".to_string(),
            "Student".to_string(),
            InvitationType::Friend,
            "admin".to_string(),
            30,
        );
        
        let observer = Observer::from_invitation(&invitation, "Friend".to_string(), None);
        
        let session = ObserverSession::new(
            &observer,
            -1, // Already expired
            None,
            None,
        );
        
        assert!(!session.is_valid());
    }

    #[test]
    fn test_invitation_code_generation() {
        let code1 = generate_invitation_code();
        let code2 = generate_invitation_code();
        
        assert_eq!(code1.len(), 9);
        assert!(code1.contains('-'));
        assert_ne!(code1, code2); // Should be unique
        assert!(validate_invitation_code(&code1));
    }

    #[test]
    fn test_invitation_code_validation() {
        assert!(validate_invitation_code("ABCD-2345"));
        assert!(validate_invitation_code("WXYZ-9876"));
        
        assert!(!validate_invitation_code("ABCD2345")); // Missing dash
        assert!(!validate_invitation_code("ABC-2345")); // Too short
        assert!(!validate_invitation_code("ABCD-23456")); // Too long
        assert!(!validate_invitation_code("ABCD-234O")); // Contains 'O' (excluded)
        assert!(!validate_invitation_code("ABCD-2341")); // Contains '1' (excluded)
        assert!(!validate_invitation_code("abcd-2345")); // Lowercase
    }

    #[test]
    fn test_high_contribution_auto_approve() {
        let invitation = Invitation::new(
            "s1".to_string(),
            "Student".to_string(),
            InvitationType::Friend,
            "admin".to_string(),
            30,
        );
        
        let mut observer = Observer::from_invitation(&invitation, "Friend".to_string(), None);
        observer.contributions_count = 50; // High contributor
        
        let mut contribution = Contribution::new(
            observer.observer_id.clone(),
            "s1".to_string(),
            "w1".to_string(),
            ContributionType::MemoryTip,
            ContributionContent::Text("Tip".to_string()),
        );
        
        assert!(contribution.auto_approve_if_eligible(&observer));
        assert_eq!(contribution.status, ContributionStatus::AutoApproved);
    }
}