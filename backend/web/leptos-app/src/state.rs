use leptos::*;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct AppState {
    pub user: Option<User>,
    pub trial_state: Option<TrialState>,
    pub session: Option<LearningSession>,
    pub garden: Option<GardenState>,
}

impl AppState {
    pub fn new() -> Self {
        Self::default()
    }
    
    pub fn is_authenticated(&self) -> bool {
        self.user.is_some()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    pub email: String,
    pub subscription_tier: String,
    pub access_token: String,
    pub refresh_token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrialState {
    pub trial_id: String,
    pub device_id: String,
    pub words_completed: u32,
    pub words_remaining: u32,
    pub accuracy_scores: Vec<f32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningSession {
    pub session_id: String,
    pub words: Vec<SessionWord>,
    pub current_index: usize,
    pub completed_words: Vec<String>,
    pub start_time: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionWord {
    pub word_id: String,
    pub traditional: String,
    pub simplified: String,
    pub bopomofo: String,
    pub pinyin: String,
    pub english: Vec<String>,
    pub category: String,
    pub audio_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GardenState {
    pub tree_height: f32,
    pub tree_branches: u32,
    pub leaf_density: f32,
    pub total_flowers: u32,
    pub flower_types: HashMap<String, u32>,
    pub last_updated: String,
}

// Local storage helpers
pub fn save_to_local_storage(key: &str, value: &str) {
    if let Some(window) = web_sys::window() {
        if let Ok(Some(storage)) = window.local_storage() {
            let _ = storage.set_item(key, value);
        }
    }
}

pub fn load_from_local_storage(key: &str) -> Option<String> {
    web_sys::window()?
        .local_storage()
        .ok()?
        .and_then(|storage| storage.get_item(key).ok())?
}

pub fn remove_from_local_storage(key: &str) {
    if let Some(window) = web_sys::window() {
        if let Ok(Some(storage)) = window.local_storage() {
            let _ = storage.remove_item(key);
        }
    }
}

// Session management
pub fn save_session(user: &User) {
    if let Ok(json) = serde_json::to_string(user) {
        save_to_local_storage("taiwan_garden_session", &json);
    }
}

pub fn load_session() -> Option<User> {
    let json = load_from_local_storage("taiwan_garden_session")?;
    serde_json::from_str(&json).ok()
}

pub fn clear_session() {
    remove_from_local_storage("taiwan_garden_session");
}

// Trial data management
pub fn save_trial_progress(trial_state: &TrialState) {
    if let Ok(json) = serde_json::to_string(trial_state) {
        save_to_local_storage("taiwan_garden_trial", &json);
    }
}

pub fn load_trial_progress() -> Option<TrialState> {
    let json = load_from_local_storage("taiwan_garden_trial")?;
    serde_json::from_str(&json).ok()
}

pub fn clear_trial_progress() {
    remove_from_local_storage("taiwan_garden_trial");
}