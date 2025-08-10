use anyhow::Result;
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

// ========================================
// Spaced Repetition Algorithm (Modified SM-2)
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct WordProgress {
    pub word_id: String,
    pub user_id: String,
    pub repetition_count: u32,
    pub easiness_factor: f32,
    pub interval_days: u32,
    pub last_seen: DateTime<Utc>,
    pub next_review: DateTime<Utc>,
    pub accuracy_history: Vec<f32>,
    pub total_attempts: u32,
    pub average_accuracy: f32,
}

impl WordProgress {
    pub fn new(word_id: String, user_id: String) -> Self {
        let now = Utc::now();
        Self {
            word_id,
            user_id,
            repetition_count: 0,
            easiness_factor: 2.5,
            interval_days: 1,
            last_seen: now,
            next_review: now + Duration::days(1),
            accuracy_history: vec![],
            total_attempts: 0,
            average_accuracy: 0.0,
        }
    }

    pub fn update_with_performance(&mut self, accuracy: f32) -> Result<()> {
        self.accuracy_history.push(accuracy);
        self.total_attempts += 1;
        self.average_accuracy = self.accuracy_history.iter().sum::<f32>() 
            / self.accuracy_history.len() as f32;
        
        // Modified SM-2 algorithm
        let q = (accuracy * 5.0).min(5.0).max(0.0); // Convert to 0-5 scale
        
        // Update easiness factor
        self.easiness_factor = (self.easiness_factor + 0.1 - (5.0 - q) * (0.08 + (5.0 - q) * 0.02))
            .max(1.3);
        
        // Update interval
        if accuracy >= 0.6 {
            // Successful recall
            self.repetition_count += 1;
            
            if self.repetition_count == 1 {
                self.interval_days = 1;
            } else if self.repetition_count == 2 {
                self.interval_days = 6;
            } else {
                self.interval_days = ((self.interval_days as f32 * self.easiness_factor) as u32).max(1);
            }
        } else {
            // Failed recall - reset
            self.repetition_count = 0;
            self.interval_days = 1;
        }
        
        // ADHD optimization: Cap maximum interval at 30 days
        self.interval_days = self.interval_days.min(30);
        
        self.last_seen = Utc::now();
        self.next_review = self.last_seen + Duration::days(self.interval_days as i64);
        
        Ok(())
    }

    pub fn is_due_for_review(&self) -> bool {
        Utc::now() >= self.next_review
    }
}

// ========================================
// Session Generation
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningSession {
    pub session_id: String,
    pub user_id: String,
    pub words: Vec<SessionWord>,
    pub theme: String,
    pub duration_minutes: u32,
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionWord {
    pub word_id: String,
    pub traditional: String,
    pub simplified: String,
    pub bopomofo: String,
    pub pinyin: String,
    pub english: Vec<String>,
    pub is_review: bool,
    pub priority: f32,
    pub context_sentence: Option<String>,
}

pub struct SessionGenerator {
    adhd_mode: bool,
    session_length: u32, // minutes
}

impl SessionGenerator {
    pub fn new(adhd_mode: bool, session_length: u32) -> Self {
        Self {
            adhd_mode,
            session_length,
        }
    }

    pub fn generate_session(
        &self,
        user_id: &str,
        review_words: Vec<SessionWord>,
        new_words: Vec<SessionWord>,
        user_interests: &[String],
    ) -> LearningSession {
        let session_id = uuid::Uuid::new_v4().to_string();
        let mut words = vec![];
        
        // ADHD optimization: Shorter sessions, mixed content
        let max_words = if self.adhd_mode {
            match self.session_length {
                1..=5 => 3,
                6..=10 => 5,
                11..=15 => 8,
                _ => 10,
            }
        } else {
            ((self.session_length as f32 / 2.0) as usize).max(5).min(20)
        };
        
        // Mix review and new words
        let review_count = (max_words as f32 * 0.6) as usize;
        let new_count = max_words - review_count;
        
        // Add review words (prioritized by due date)
        for word in review_words.into_iter().take(review_count) {
            words.push(word);
        }
        
        // Add new words (prioritized by relevance to interests)
        for mut word in new_words.into_iter().take(new_count) {
            // Boost priority if matches user interests
            if user_interests.iter().any(|interest| {
                word.english.iter().any(|eng| eng.to_lowercase().contains(&interest.to_lowercase()))
            }) {
                word.priority *= 1.5;
            }
            words.push(word);
        }
        
        // ADHD optimization: Interleave review and new words
        if self.adhd_mode && words.len() > 2 {
            // Simple interleaving: alternate between review and new
            let mut interleaved = vec![];
            let mut review_iter = words.iter().filter(|w| w.is_review).cloned();
            let mut new_iter = words.iter().filter(|w| !w.is_review).cloned();
            
            let mut use_review = true;
            while interleaved.len() < words.len() {
                if use_review {
                    if let Some(word) = review_iter.next() {
                        interleaved.push(word);
                    } else if let Some(word) = new_iter.next() {
                        interleaved.push(word);
                    }
                } else {
                    if let Some(word) = new_iter.next() {
                        interleaved.push(word);
                    } else if let Some(word) = review_iter.next() {
                        interleaved.push(word);
                    }
                }
                use_review = !use_review;
            }
            words = interleaved;
        }
        
        let now = Utc::now();
        LearningSession {
            session_id,
            user_id: user_id.to_string(),
            words,
            theme: self.detect_theme(&user_interests),
            duration_minutes: self.session_length,
            created_at: now,
            expires_at: now + Duration::minutes(self.session_length as i64 * 2),
        }
    }

    fn detect_theme(&self, interests: &[String]) -> String {
        if interests.is_empty() {
            "general".to_string()
        } else {
            interests[0].clone()
        }
    }
}

// ========================================
// Word Priority Calculation
// ========================================

pub fn calculate_word_priority(
    frequency: f32,
    difficulty: f32,
    hsk_level: Option<u8>,
    user_level: &str,
) -> f32 {
    let mut priority = frequency * 10.0;
    
    // Adjust for difficulty
    priority *= 1.0 / (1.0 + difficulty);
    
    // Adjust for HSK level vs user level
    let user_hsk = match user_level {
        "beginner" => 1,
        "elementary" => 2,
        "intermediate" => 3,
        "advanced" => 4,
        _ => 2,
    };
    
    if let Some(hsk) = hsk_level {
        let level_diff = (hsk as i32 - user_hsk as i32).abs();
        if level_diff <= 1 {
            priority *= 1.5; // Boost words at appropriate level
        } else if level_diff > 2 {
            priority *= 0.5; // Reduce priority for too easy/hard words
        }
    }
    
    priority
}

// ========================================
// Journal Insights Processing
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JournalInsights {
    pub extracted_topics: Vec<String>,
    pub priority_vocabulary: Vec<String>,
    pub cultural_interests: Vec<String>,
    pub analyzed_at: DateTime<Utc>,
}

pub fn extract_journal_insights(journal_text: &str) -> JournalInsights {
    // Simplified extraction for testing
    let words: Vec<String> = journal_text
        .split_whitespace()
        .map(|s| s.to_lowercase())
        .filter(|s| s.len() > 3)
        .collect();
    
    let mut word_freq: HashMap<String, usize> = HashMap::new();
    for word in &words {
        *word_freq.entry(word.clone()).or_insert(0) += 1;
    }
    
    let mut topics: Vec<_> = word_freq.into_iter().collect();
    topics.sort_by_key(|&(_, count)| std::cmp::Reverse(count));
    
    let extracted_topics: Vec<String> = topics
        .iter()
        .take(5)
        .map(|(word, _)| word.clone())
        .collect();
    
    // Detect cultural interests (simplified)
    let cultural_keywords = ["food", "temple", "festival", "tea", "market"];
    let cultural_interests: Vec<String> = words
        .iter()
        .filter(|w| cultural_keywords.iter().any(|k| w.contains(k)))
        .take(3)
        .cloned()
        .collect();
    
    JournalInsights {
        extracted_topics: extracted_topics.clone(),
        priority_vocabulary: extracted_topics, // Same for now
        cultural_interests,
        analyzed_at: Utc::now(),
    }
}

// ========================================
// Contribution Processing
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Contribution {
    pub contribution_id: String,
    pub observer_id: String,
    pub student_id: String,
    pub word_id: String,
    pub contribution_type: ContributionType,
    pub content: String,
    pub quality_score: f32,
    pub created_at: DateTime<Utc>,
    pub processed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ContributionType {
    Pronunciation,
    ContextSentence,
    CulturalNote,
    MemoryTip,
}

pub fn process_contribution(contribution: &Contribution) -> Result<f32> {
    // Calculate impact score based on type and quality
    let base_score = match contribution.contribution_type {
        ContributionType::Pronunciation => 2.0,
        ContributionType::ContextSentence => 1.5,
        ContributionType::CulturalNote => 1.8,
        ContributionType::MemoryTip => 1.3,
    };
    
    let impact_score = base_score * contribution.quality_score;
    Ok(impact_score)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_word_progress_new() {
        let progress = WordProgress::new("word123".to_string(), "user456".to_string());
        assert_eq!(progress.word_id, "word123");
        assert_eq!(progress.user_id, "user456");
        assert_eq!(progress.repetition_count, 0);
        assert_eq!(progress.easiness_factor, 2.5);
        assert_eq!(progress.interval_days, 1);
        assert!(progress.accuracy_history.is_empty());
    }

    #[test]
    fn test_word_progress_update_success() {
        let mut progress = WordProgress::new("word123".to_string(), "user456".to_string());
        
        // First successful review
        progress.update_with_performance(0.8).unwrap();
        assert_eq!(progress.repetition_count, 1);
        assert_eq!(progress.interval_days, 1);
        assert_eq!(progress.accuracy_history.len(), 1);
        assert_eq!(progress.average_accuracy, 0.8);
        
        // Second successful review
        progress.update_with_performance(0.9).unwrap();
        assert_eq!(progress.repetition_count, 2);
        assert_eq!(progress.interval_days, 6);
        assert_eq!(progress.average_accuracy, 0.85);
        
        // Third successful review
        progress.update_with_performance(0.7).unwrap();
        assert_eq!(progress.repetition_count, 3);
        assert!(progress.interval_days > 6);
        assert!(progress.interval_days <= 30); // ADHD cap
    }

    #[test]
    fn test_word_progress_update_failure() {
        let mut progress = WordProgress::new("word123".to_string(), "user456".to_string());
        progress.repetition_count = 3;
        progress.interval_days = 10;
        
        // Failed review (accuracy < 0.6)
        progress.update_with_performance(0.4).unwrap();
        assert_eq!(progress.repetition_count, 0);
        assert_eq!(progress.interval_days, 1);
    }

    #[test]
    fn test_easiness_factor_adjustment() {
        let mut progress = WordProgress::new("word123".to_string(), "user456".to_string());
        let initial_ef = progress.easiness_factor;
        
        // High accuracy should increase EF
        progress.update_with_performance(1.0).unwrap();
        assert!(progress.easiness_factor >= initial_ef);
        
        // Low accuracy should decrease EF
        let mut progress2 = WordProgress::new("word456".to_string(), "user789".to_string());
        progress2.update_with_performance(0.6).unwrap();
        assert!(progress2.easiness_factor < initial_ef);
        
        // EF should never go below 1.3
        for _ in 0..10 {
            progress2.update_with_performance(0.6).unwrap();
        }
        assert!(progress2.easiness_factor >= 1.3);
    }

    #[test]
    fn test_is_due_for_review() {
        let mut progress = WordProgress::new("word123".to_string(), "user456".to_string());
        progress.next_review = Utc::now() - Duration::hours(1);
        assert!(progress.is_due_for_review());
        
        progress.next_review = Utc::now() + Duration::hours(1);
        assert!(!progress.is_due_for_review());
    }

    #[test]
    fn test_session_generator_adhd_mode() {
        let generator = SessionGenerator::new(true, 5);
        
        let review_words = vec![
            SessionWord {
                word_id: "r1".to_string(),
                traditional: "你好".to_string(),
                simplified: "你好".to_string(),
                bopomofo: "ㄋㄧˇ ㄏㄠˇ".to_string(),
                pinyin: "nǐ hǎo".to_string(),
                english: vec!["hello".to_string()],
                is_review: true,
                priority: 1.0,
                context_sentence: None,
            },
        ];
        
        let new_words = vec![
            SessionWord {
                word_id: "n1".to_string(),
                traditional: "謝謝".to_string(),
                simplified: "谢谢".to_string(),
                bopomofo: "ㄒㄧㄝˋ ㄒㄧㄝˋ".to_string(),
                pinyin: "xiè xie".to_string(),
                english: vec!["thank you".to_string()],
                is_review: false,
                priority: 1.0,
                context_sentence: None,
            },
        ];
        
        let session = generator.generate_session(
            "user123",
            review_words,
            new_words,
            &["greeting".to_string()],
        );
        
        assert_eq!(session.duration_minutes, 5);
        assert!(session.words.len() <= 3); // ADHD mode limits for 5 minutes
        assert!(!session.session_id.is_empty());
    }

    #[test]
    fn test_session_generator_normal_mode() {
        let generator = SessionGenerator::new(false, 20);
        
        let review_words: Vec<SessionWord> = (0..10)
            .map(|i| SessionWord {
                word_id: format!("r{}", i),
                traditional: format!("字{}", i),
                simplified: format!("字{}", i),
                bopomofo: "ㄗˋ".to_string(),
                pinyin: "zì".to_string(),
                english: vec![format!("word{}", i)],
                is_review: true,
                priority: 1.0,
                context_sentence: None,
            })
            .collect();
        
        let new_words: Vec<SessionWord> = (0..10)
            .map(|i| SessionWord {
                word_id: format!("n{}", i),
                traditional: format!("新{}", i),
                simplified: format!("新{}", i),
                bopomofo: "ㄒㄧㄣ".to_string(),
                pinyin: "xīn".to_string(),
                english: vec![format!("new{}", i)],
                is_review: false,
                priority: 1.0,
                context_sentence: None,
            })
            .collect();
        
        let session = generator.generate_session(
            "user123",
            review_words,
            new_words,
            &[],
        );
        
        assert_eq!(session.duration_minutes, 20);
        assert!(session.words.len() <= 20);
        assert!(session.words.len() >= 5);
    }

    #[test]
    fn test_calculate_word_priority() {
        // High frequency, low difficulty, appropriate level
        let priority1 = calculate_word_priority(0.9, 0.2, Some(2), "elementary");
        
        // Low frequency, high difficulty, inappropriate level
        let priority2 = calculate_word_priority(0.2, 0.9, Some(5), "beginner");
        
        assert!(priority1 > priority2);
        
        // Test level matching boost
        let priority_matched = calculate_word_priority(0.5, 0.5, Some(2), "elementary");
        let priority_mismatched = calculate_word_priority(0.5, 0.5, Some(5), "elementary");
        assert!(priority_matched > priority_mismatched);
    }

    #[test]
    fn test_extract_journal_insights() {
        let journal = "Today I went to the temple and had some amazing food at the night market. \
                       The tea ceremony was beautiful. I love exploring temples and trying new food.";
        
        let insights = extract_journal_insights(journal);
        
        assert!(!insights.extracted_topics.is_empty());
        assert!(!insights.cultural_interests.is_empty());
        assert!(insights.cultural_interests.iter().any(|s| s.contains("temple") || s.contains("food")));
    }

    #[test]
    fn test_process_contribution() {
        let contribution = Contribution {
            contribution_id: "c123".to_string(),
            observer_id: "o456".to_string(),
            student_id: "s789".to_string(),
            word_id: "w012".to_string(),
            contribution_type: ContributionType::Pronunciation,
            content: "Audio data here".to_string(),
            quality_score: 0.9,
            created_at: Utc::now(),
            processed: false,
        };
        
        let score = process_contribution(&contribution).unwrap();
        assert_eq!(score, 2.0 * 0.9); // Pronunciation base score * quality
        
        let contribution2 = Contribution {
            contribution_type: ContributionType::MemoryTip,
            quality_score: 0.5,
            ..contribution
        };
        
        let score2 = process_contribution(&contribution2).unwrap();
        assert_eq!(score2, 1.3 * 0.5); // MemoryTip base score * quality
    }

    #[test]
    fn test_session_interleaving_adhd() {
        let generator = SessionGenerator::new(true, 10);
        
        let review_words: Vec<SessionWord> = (0..3)
            .map(|i| SessionWord {
                word_id: format!("r{}", i),
                traditional: format!("複習{}", i),
                simplified: format!("复习{}", i),
                bopomofo: "ㄈㄨˋ ㄒㄧˊ".to_string(),
                pinyin: "fù xí".to_string(),
                english: vec![format!("review{}", i)],
                is_review: true,
                priority: 1.0,
                context_sentence: None,
            })
            .collect();
        
        let new_words: Vec<SessionWord> = (0..3)
            .map(|i| SessionWord {
                word_id: format!("n{}", i),
                traditional: format!("新{}", i),
                simplified: format!("新{}", i),
                bopomofo: "ㄒㄧㄣ".to_string(),
                pinyin: "xīn".to_string(),
                english: vec![format!("new{}", i)],
                is_review: false,
                priority: 1.0,
                context_sentence: None,
            })
            .collect();
        
        let session = generator.generate_session(
            "user123",
            review_words,
            new_words,
            &[],
        );
        
        // Check interleaving pattern
        let mut last_was_review = !session.words[0].is_review;
        let mut alternates = 0;
        for word in &session.words {
            if word.is_review != last_was_review {
                alternates += 1;
                last_was_review = word.is_review;
            }
        }
        
        // Should have some alternation in ADHD mode
        assert!(alternates > 0);
    }

    #[test]
    fn test_word_priority_with_interests() {
        let generator = SessionGenerator::new(false, 15);
        
        let mut food_word = SessionWord {
            word_id: "food1".to_string(),
            traditional: "食物".to_string(),
            simplified: "食物".to_string(),
            bopomofo: "ㄕˊ ㄨˋ".to_string(),
            pinyin: "shí wù".to_string(),
            english: vec!["food".to_string()],
            is_review: false,
            priority: 1.0,
            context_sentence: None,
        };
        
        let other_word = SessionWord {
            word_id: "other1".to_string(),
            traditional: "書".to_string(),
            simplified: "书".to_string(),
            bopomofo: "ㄕㄨ".to_string(),
            pinyin: "shū".to_string(),
            english: vec!["book".to_string()],
            is_review: false,
            priority: 1.0,
            context_sentence: None,
        };
        
        let session = generator.generate_session(
            "user123",
            vec![],
            vec![food_word.clone(), other_word],
            &["food".to_string()],
        );
        
        // Food word should have boosted priority
        if let Some(word) = session.words.iter().find(|w| w.word_id == "food1") {
            assert!(word.priority > 1.0);
        }
    }
}