pub mod events {
    include!(concat!(env!("OUT_DIR"), "/taiwan_garden.events.rs"));
}

pub mod streams {
    include!(concat!(env!("OUT_DIR"), "/taiwan_garden.streams.rs"));
}

use prost::Message;
use serde::{Deserialize, Serialize};

// Re-export commonly used types
pub use events::{
    LearningEvent, ProgressEvent, GameEvent, MetricsEvent, SyncEvent, TrialEvent,
    UserContext, WordInfo, PronunciationAnalyzed, GardenUpdated, FlowerReward,
    SessionStarted, SessionCompleted, WordAttempted, WordCompleted,
};

pub use streams::{
    StreamConfig, ConsumerConfig, NATSMessage, EventBatch,
    StreamStats, ConsumerStats,
};

// ========================================
// Helper Functions
// ========================================

pub trait ProtoSerialize {
    fn to_bytes(&self) -> Result<Vec<u8>, prost::EncodeError>;
    fn from_bytes(bytes: &[u8]) -> Result<Self, prost::DecodeError>
    where
        Self: Sized;
}

impl<T> ProtoSerialize for T
where
    T: Message + Default,
{
    fn to_bytes(&self) -> Result<Vec<u8>, prost::EncodeError> {
        let mut buf = Vec::new();
        self.encode(&mut buf)?;
        Ok(buf)
    }

    fn from_bytes(bytes: &[u8]) -> Result<Self, prost::DecodeError> {
        T::decode(bytes)
    }
}

// ========================================
// Event Builders
// ========================================

pub struct EventBuilder;

impl EventBuilder {
    pub fn learning_event(
        user_id: String,
        device_id: String,
        session_id: String,
    ) -> LearningEventBuilder {
        LearningEventBuilder {
            context: UserContext {
                user_id,
                device_id,
                session_id,
                subscription_tier: String::new(),
            },
            timestamp: None,
        }
    }

    pub fn progress_event(
        user_id: String,
        device_id: String,
        session_id: String,
    ) -> ProgressEventBuilder {
        ProgressEventBuilder {
            context: UserContext {
                user_id,
                device_id,
                session_id,
                subscription_tier: String::new(),
            },
            timestamp: None,
        }
    }

    pub fn trial_event(trial_id: String, device_id: String) -> TrialEventBuilder {
        TrialEventBuilder {
            trial_id,
            device_id,
            timestamp: None,
        }
    }
}

pub struct LearningEventBuilder {
    context: UserContext,
    timestamp: Option<prost_types::Timestamp>,
}

impl LearningEventBuilder {
    pub fn with_tier(mut self, tier: String) -> Self {
        self.context.subscription_tier = tier;
        self
    }

    pub fn with_timestamp(mut self, timestamp: prost_types::Timestamp) -> Self {
        self.timestamp = Some(timestamp);
        self
    }

    pub fn session_started(
        self,
        session_id: String,
        word_count: u32,
        duration_minutes: u32,
    ) -> LearningEvent {
        LearningEvent {
            context: Some(self.context),
            timestamp: self.timestamp,
            event: Some(events::learning_event::Event::SessionStarted(
                events::SessionStarted {
                    session_id,
                    word_count,
                    duration_minutes,
                    theme: String::new(),
                    word_ids: vec![],
                },
            )),
        }
    }

    pub fn word_completed(
        self,
        word_id: String,
        accuracy: f32,
        attempts: u32,
        time_ms: u32,
    ) -> LearningEvent {
        LearningEvent {
            context: Some(self.context),
            timestamp: self.timestamp,
            event: Some(events::learning_event::Event::WordCompleted(
                events::WordCompleted {
                    word_id,
                    final_accuracy: accuracy,
                    total_attempts: attempts,
                    time_spent_ms: time_ms,
                    easiness_factor: 2.5,
                    next_review_days: 1,
                },
            )),
        }
    }
}

pub struct ProgressEventBuilder {
    context: UserContext,
    timestamp: Option<prost_types::Timestamp>,
}

impl ProgressEventBuilder {
    pub fn pronunciation_analyzed(
        self,
        word_id: String,
        accuracy: f32,
        tone_accuracy: f32,
    ) -> ProgressEvent {
        ProgressEvent {
            context: Some(self.context),
            timestamp: self.timestamp,
            event: Some(events::progress_event::Event::PronunciationAnalyzed(
                events::PronunciationAnalyzed {
                    word_id,
                    overall_accuracy: accuracy,
                    tone_accuracy,
                    consonant_accuracy: 0.0,
                    rhythm_score: 0.0,
                    feedback: vec![],
                    audio_data: vec![],
                },
            )),
        }
    }

    pub fn garden_updated(
        self,
        tree_height: f32,
        total_flowers: u32,
        new_flowers: Vec<FlowerReward>,
    ) -> ProgressEvent {
        ProgressEvent {
            context: Some(self.context),
            timestamp: self.timestamp,
            event: Some(events::progress_event::Event::GardenUpdated(
                events::GardenUpdated {
                    tree_height,
                    tree_branches: 0,
                    leaf_density: 0.0,
                    total_flowers,
                    new_flowers,
                    update_reason: String::new(),
                },
            )),
        }
    }
}

pub struct TrialEventBuilder {
    trial_id: String,
    device_id: String,
    timestamp: Option<prost_types::Timestamp>,
}

impl TrialEventBuilder {
    pub fn trial_started(self, source: String, languages: Vec<String>) -> TrialEvent {
        TrialEvent {
            trial_id: self.trial_id,
            device_id: self.device_id,
            timestamp: self.timestamp,
            event: Some(events::trial_event::Event::TrialStarted(
                events::TrialStarted {
                    source,
                    referrer: String::new(),
                    selected_languages: languages,
                },
            )),
        }
    }

    pub fn trial_word_completed(
        self,
        word_id: String,
        index: u32,
        accuracy: f32,
        attempts: u32,
    ) -> TrialEvent {
        TrialEvent {
            trial_id: self.trial_id,
            device_id: self.device_id,
            timestamp: self.timestamp,
            event: Some(events::trial_event::Event::TrialWordCompleted(
                events::TrialWordCompleted {
                    word_id,
                    word_index: index,
                    accuracy,
                    attempts,
                },
            )),
        }
    }
}

// ========================================
// NATS Subject Helpers
// ========================================

pub struct SubjectBuilder;

impl SubjectBuilder {
    pub fn learning(user_id: &str, event_type: &str) -> String {
        format!("learning.{}.{}", user_id, event_type)
    }

    pub fn progress(user_id: &str, event_type: &str) -> String {
        format!("progress.{}.{}", user_id, event_type)
    }

    pub fn metrics(user_id: &str, metric_type: &str) -> String {
        format!("metrics.{}.{}", user_id, metric_type)
    }

    pub fn game(user_id: &str, game_type: &str) -> String {
        format!("game.{}.{}", user_id, game_type)
    }

    pub fn trial(device_id: &str, event_type: &str) -> String {
        format!("trial.{}.{}", device_id, event_type)
    }

    pub fn sync(user_id: &str, direction: &str) -> String {
        format!("sync.{}.{}", user_id, direction)
    }
}

// ========================================
// Stream Configuration Helpers
// ========================================

pub fn learning_stream_config() -> StreamConfig {
    StreamConfig {
        name: "LEARNING".to_string(),
        subjects: vec!["learning.>".to_string()],
        max_msgs: 0, // unlimited
        max_bytes: 10_737_418_240, // 10GB
        max_age_seconds: 31_536_000, // 365 days
        max_msg_size: 1_048_576, // 1MB
        storage: streams::StorageType::File as i32,
        num_replicas: 3,
        discard_old_messages: true,
    }
}

pub fn progress_stream_config() -> StreamConfig {
    StreamConfig {
        name: "PROGRESS".to_string(),
        subjects: vec!["progress.>".to_string()],
        max_msgs: 0,
        max_bytes: 5_368_709_120, // 5GB
        max_age_seconds: 7_776_000, // 90 days
        max_msg_size: 1_048_576,
        storage: streams::StorageType::File as i32,
        num_replicas: 3,
        discard_old_messages: true,
    }
}

pub fn metrics_stream_config() -> StreamConfig {
    StreamConfig {
        name: "METRICS".to_string(),
        subjects: vec!["metrics.>".to_string()],
        max_msgs: 0,
        max_bytes: 1_073_741_824, // 1GB
        max_age_seconds: 2_592_000, // 30 days
        max_msg_size: 102_400, // 100KB
        storage: streams::StorageType::File as i32,
        num_replicas: 2,
        discard_old_messages: true,
    }
}

pub fn trial_stream_config() -> StreamConfig {
    StreamConfig {
        name: "TRIAL".to_string(),
        subjects: vec!["trial.>".to_string()],
        max_msgs: 10_000,
        max_bytes: 104_857_600, // 100MB
        max_age_seconds: 86_400, // 24 hours
        max_msg_size: 102_400,
        storage: streams::StorageType::Memory as i32,
        num_replicas: 1,
        discard_old_messages: true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_event_serialization() {
        let event = EventBuilder::learning_event(
            "user123".to_string(),
            "device456".to_string(),
            "session789".to_string(),
        )
        .session_started("session789".to_string(), 10, 5);

        let bytes = event.to_bytes().unwrap();
        let decoded = LearningEvent::from_bytes(&bytes).unwrap();

        assert_eq!(decoded.context.unwrap().user_id, "user123");
    }

    #[test]
    fn test_subject_builder() {
        assert_eq!(
            SubjectBuilder::learning("user123", "word.completed"),
            "learning.user123.word.completed"
        );
        
        assert_eq!(
            SubjectBuilder::trial("device456", "started"),
            "trial.device456.started"
        );
    }
}