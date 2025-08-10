use gloo_net::http::Request;
use serde::{Deserialize, Serialize};
use leptos::*;

const API_BASE_URL: &str = "https://api.taiwan-mandarin.com";

#[derive(Clone)]
pub struct ApiClient {
    base_url: String,
    token: Option<String>,
}

impl ApiClient {
    pub fn new() -> Self {
        Self {
            base_url: API_BASE_URL.to_string(),
            token: None,
        }
    }
    
    pub fn with_token(mut self, token: String) -> Self {
        self.token = Some(token);
        self
    }
    
    pub async fn start_trial(&self, device_id: String, languages: Vec<String>) -> Result<TrialResponse, String> {
        let request = TrialStartRequest {
            device_id,
            source_languages: languages,
            referrer: None,
        };
        
        Request::post(&format!("{}/auth/trial/start", self.base_url))
            .json(&request)
            .map_err(|e| e.to_string())?
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
    
    pub async fn convert_trial(&self, trial_id: String, email: String, password: String) -> Result<AuthResponse, String> {
        let request = TrialConvertRequest {
            trial_id,
            email,
            password,
            subscription_tier: Some("starter".to_string()),
        };
        
        Request::post(&format!("{}/auth/trial/convert", self.base_url))
            .json(&request)
            .map_err(|e| e.to_string())?
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
    
    pub async fn register(&self, email: String, password: String, languages: Vec<String>) -> Result<AuthResponse, String> {
        let request = RegisterRequest {
            email,
            password,
            source_languages: languages,
            subscription_tier: Some("starter".to_string()),
        };
        
        Request::post(&format!("{}/auth/register", self.base_url))
            .json(&request)
            .map_err(|e| e.to_string())?
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
    
    pub async fn login(&self, email: String, password: String) -> Result<AuthResponse, String> {
        let request = LoginRequest {
            email,
            password,
            device_id: Some(get_device_id()),
        };
        
        Request::post(&format!("{}/auth/login", self.base_url))
            .json(&request)
            .map_err(|e| e.to_string())?
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
    
    pub async fn get_next_session(&self) -> Result<SessionResponse, String> {
        let token = self.token.as_ref().ok_or("No auth token")?;
        
        Request::get(&format!("{}/api/session/next", self.base_url))
            .header("Authorization", &format!("Bearer {}", token))
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
    
    pub async fn complete_word(&self, word_id: String, accuracy: f32, time_ms: u32, attempts: u32) -> Result<(), String> {
        let token = self.token.as_ref().ok_or("No auth token")?;
        
        let request = WordCompletion {
            word_id,
            accuracy,
            time_spent_ms: time_ms,
            attempts,
        };
        
        Request::post(&format!("{}/api/word/complete", self.base_url))
            .header("Authorization", &format!("Bearer {}", token))
            .json(&request)
            .map_err(|e| e.to_string())?
            .send()
            .await
            .map_err(|e| e.to_string())?;
        
        Ok(())
    }
    
    pub async fn analyze_pronunciation(&self, audio_base64: String, word_id: String, expected: String) -> Result<PronunciationAnalysis, String> {
        let token = self.token.as_ref().ok_or("No auth token")?;
        
        let request = AnalyzeAudioRequest {
            audio_base64,
            word_id,
            expected_pronunciation: expected,
        };
        
        Request::post(&format!("{}/api/pronunciation/analyze", self.base_url))
            .header("Authorization", &format!("Bearer {}", token))
            .json(&request)
            .map_err(|e| e.to_string())?
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
    
    pub async fn get_garden_state(&self) -> Result<GardenState, String> {
        let token = self.token.as_ref().ok_or("No auth token")?;
        
        Request::get(&format!("{}/api/garden/state", self.base_url))
            .header("Authorization", &format!("Bearer {}", token))
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
}

// Request/Response types
#[derive(Debug, Serialize, Deserialize)]
struct TrialStartRequest {
    device_id: String,
    source_languages: Vec<String>,
    referrer: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TrialResponse {
    pub trial_id: String,
    pub access_token: String,
    pub expires_in: i64,
    pub words_remaining: u32,
}

#[derive(Debug, Serialize, Deserialize)]
struct TrialConvertRequest {
    trial_id: String,
    email: String,
    password: String,
    subscription_tier: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct RegisterRequest {
    email: String,
    password: String,
    source_languages: Vec<String>,
    subscription_tier: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct LoginRequest {
    email: String,
    password: String,
    device_id: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AuthResponse {
    pub access_token: String,
    pub refresh_token: String,
    pub expires_in: i64,
    pub user_id: String,
    pub email: String,
    pub subscription_tier: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SessionResponse {
    pub session: LearningSession,
    pub next_session_time: String,
    pub daily_progress: DailyProgress,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LearningSession {
    pub session_id: String,
    pub words: Vec<SessionWord>,
    pub theme: String,
    pub duration_minutes: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SessionWord {
    pub word: Word,
    pub is_review: bool,
    pub priority: f32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Word {
    pub id: String,
    pub traditional: String,
    pub simplified: String,
    pub bopomofo: String,
    pub pinyin: String,
    pub english: Vec<String>,
    pub category: String,
    pub audio_url: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DailyProgress {
    pub words_today: u32,
    pub goal: u32,
    pub streak_days: u32,
    pub accuracy_trend: f32,
}

#[derive(Debug, Serialize, Deserialize)]
struct WordCompletion {
    word_id: String,
    accuracy: f32,
    time_spent_ms: u32,
    attempts: u32,
}

#[derive(Debug, Serialize, Deserialize)]
struct AnalyzeAudioRequest {
    audio_base64: String,
    word_id: String,
    expected_pronunciation: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct PronunciationAnalysis {
    pub overall_accuracy: f32,
    pub tone_accuracy: f32,
    pub consonant_accuracy: f32,
    pub rhythm_score: f32,
    pub feedback: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GardenState {
    pub tree_height: f32,
    pub tree_branches: u32,
    pub leaf_density: f32,
    pub total_flowers: u32,
}

// Helper functions
fn get_device_id() -> String {
    use uuid::Uuid;
    
    // Try to get existing device ID from local storage
    if let Some(window) = web_sys::window() {
        if let Ok(Some(storage)) = window.local_storage() {
            if let Ok(Some(device_id)) = storage.get_item("device_id") {
                return device_id;
            }
            
            // Generate new device ID
            let device_id = Uuid::new_v4().to_string();
            let _ = storage.set_item("device_id", &device_id);
            return device_id;
        }
    }
    
    // Fallback
    Uuid::new_v4().to_string()
}