use gloo_net::http::Request;
use serde::{Deserialize, Serialize};
use web_sys::File;

const API_BASE_URL: &str = "https://api.taiwan-mandarin.com";

#[derive(Clone)]
pub struct ObserverApiClient {
    base_url: String,
    invitation_code: String,
}

impl ObserverApiClient {
    pub fn new(invitation_code: String) -> Self {
        Self {
            base_url: API_BASE_URL.to_string(),
            invitation_code,
        }
    }
    
    pub async fn validate_invitation(&self) -> Result<InvitationValidation, String> {
        Request::get(&format!("{}/api/invite/validate/{}", self.base_url, self.invitation_code))
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
    
    pub async fn get_permissions(&self) -> Result<ObserverPermissions, String> {
        Request::get(&format!("{}/api/observe/permissions/{}", self.base_url, self.invitation_code))
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
    
    pub async fn contribute_word(&self, word: WordContribution) -> Result<ContributionResponse, String> {
        Request::post(&format!("{}/api/observe/contribute/word/{}", self.base_url, self.invitation_code))
            .json(&word)
            .map_err(|e| e.to_string())?
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
    
    pub async fn upload_photo(&self, file: File, context: String) -> Result<ContributionResponse, String> {
        // Convert file to base64
        let file_data = read_file_as_base64(file).await?;
        
        let request = PhotoUpload {
            image_base64: file_data,
            context,
            location: None,
        };
        
        Request::post(&format!("{}/api/observe/contribute/photo/{}", self.base_url, self.invitation_code))
            .json(&request)
            .map_err(|e| e.to_string())?
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
    
    pub async fn upload_video(&self, blob: web_sys::Blob, word: String) -> Result<ContributionResponse, String> {
        // Convert blob to base64
        let video_data = read_blob_as_base64(blob).await?;
        
        let request = VideoUpload {
            video_base64: video_data,
            word,
            dialect: Some("taiwan".to_string()),
        };
        
        Request::post(&format!("{}/api/observe/contribute/video/{}", self.base_url, self.invitation_code))
            .json(&request)
            .map_err(|e| e.to_string())?
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
    
    pub async fn get_student_garden(&self) -> Result<StudentGardenView, String> {
        Request::get(&format!("{}/api/observe/garden/{}", self.base_url, self.invitation_code))
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
    
    pub async fn get_contributions(&self) -> Result<Vec<Contribution>, String> {
        Request::get(&format!("{}/api/observe/contributions/{}", self.base_url, self.invitation_code))
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
    
    pub async fn get_student_progress(&self) -> Result<StudentProgress, String> {
        Request::get(&format!("{}/api/observe/progress/{}", self.base_url, self.invitation_code))
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())
    }
}

// Helper functions
async fn read_file_as_base64(file: File) -> Result<String, String> {
    use wasm_bindgen::JsCast;
    use wasm_bindgen_futures::JsFuture;
    
    let file_reader = web_sys::FileReader::new().map_err(|_| "Failed to create FileReader")?;
    file_reader.read_as_data_url(&file).map_err(|_| "Failed to read file")?;
    
    let promise = js_sys::Promise::new(&mut |resolve, _reject| {
        let reader_clone = file_reader.clone();
        let closure = wasm_bindgen::closure::Closure::once(move || {
            if let Ok(result) = reader_clone.result() {
                resolve.call1(&wasm_bindgen::JsValue::undefined(), &result).unwrap();
            }
        });
        
        file_reader
            .set_onloadend(Some(closure.as_ref().unchecked_ref()));
        closure.forget();
    });
    
    let result = JsFuture::from(promise).await.map_err(|_| "Failed to read file")?;
    let data_url = result.as_string().ok_or("Failed to get data URL")?;
    
    // Extract base64 from data URL
    let base64 = data_url
        .split(',')
        .nth(1)
        .ok_or("Invalid data URL")?
        .to_string();
    
    Ok(base64)
}

async fn read_blob_as_base64(blob: web_sys::Blob) -> Result<String, String> {
    use wasm_bindgen::JsCast;
    use wasm_bindgen_futures::JsFuture;
    
    let file_reader = web_sys::FileReader::new().map_err(|_| "Failed to create FileReader")?;
    file_reader.read_as_data_url(&blob).map_err(|_| "Failed to read blob")?;
    
    let promise = js_sys::Promise::new(&mut |resolve, _reject| {
        let reader_clone = file_reader.clone();
        let closure = wasm_bindgen::closure::Closure::once(move || {
            if let Ok(result) = reader_clone.result() {
                resolve.call1(&wasm_bindgen::JsValue::undefined(), &result).unwrap();
            }
        });
        
        file_reader
            .set_onloadend(Some(closure.as_ref().unchecked_ref()));
        closure.forget();
    });
    
    let result = JsFuture::from(promise).await.map_err(|_| "Failed to read blob")?;
    let data_url = result.as_string().ok_or("Failed to get data URL")?;
    
    // Extract base64 from data URL
    let base64 = data_url
        .split(',')
        .nth(1)
        .ok_or("Invalid data URL")?
        .to_string();
    
    Ok(base64)
}

// Request/Response types
#[derive(Debug, Serialize, Deserialize)]
pub struct InvitationValidation {
    pub valid: bool,
    pub student_name: String,
    pub observer_role: String,
    pub permissions: Vec<String>,
    pub expires_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ObserverPermissions {
    pub can_view_progress: bool,
    pub can_contribute_words: bool,
    pub can_upload_photos: bool,
    pub can_upload_videos: bool,
    pub can_view_garden: bool,
    pub daily_contribution_limit: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct WordContribution {
    pub traditional: String,
    pub simplified: String,
    pub english: Vec<String>,
    pub category: String,
    pub notes: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct PhotoUpload {
    image_base64: String,
    context: String,
    location: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct VideoUpload {
    video_base64: String,
    word: String,
    dialect: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ContributionResponse {
    pub contribution_id: String,
    pub status: String,
    pub message: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StudentGardenView {
    pub tree_height: f32,
    pub tree_branches: u32,
    pub total_flowers: u32,
    pub leaf_density: f32,
    pub last_watered: String,
    pub growth_rate: f32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Contribution {
    pub id: String,
    pub contribution_type: String,
    pub content: serde_json::Value,
    pub status: String,
    pub submitted_at: String,
    pub reviewed_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StudentProgress {
    pub words_learned: u32,
    pub current_streak: u32,
    pub total_practice_time: u32,
    pub average_accuracy: f32,
    pub last_session: Option<String>,
    pub weekly_goals_met: bool,
}