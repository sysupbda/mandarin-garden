use anyhow::Result;
use aws_sdk_dynamodb::{types::AttributeValue, Client as DynamoClient};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use tracing::{info, warn, error};

// ========================================
// Contribution Models
// ========================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ObserverContribution {
    pub id: String,
    pub student_id: String,
    pub observer_id: String,
    pub observer_role: String,
    pub contribution_type: String,
    pub content: ContributionContent,
    pub status: ContributionStatus,
    pub priority_weight: f32,
    pub submitted_at: DateTime<Utc>,
    pub reviewed_at: Option<DateTime<Utc>>,
    pub processed_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ContributionContent {
    Word {
        traditional: String,
        simplified: String,
        english: Vec<String>,
        category: String,
        notes: Option<String>,
    },
    Photo {
        image_url: String,
        context: String,
        extracted_text: Option<Vec<String>>,
    },
    Video {
        video_url: String,
        word: String,
        dialect: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum ContributionStatus {
    Pending,
    Approved,
    Rejected,
    Processed,
}

// ========================================
// Contribution Processor
// ========================================

pub struct ContributionProcessor {
    dynamo_client: DynamoClient,
    contributions_table: String,
    words_table: String,
}

impl ContributionProcessor {
    pub fn new(dynamo_client: DynamoClient) -> Self {
        Self {
            dynamo_client,
            contributions_table: std::env::var("CONTRIBUTIONS_TABLE")
                .unwrap_or_else(|_| "Contributions".to_string()),
            words_table: std::env::var("WORDS_TABLE")
                .unwrap_or_else(|_| "Words".to_string()),
        }
    }

    /// Fetch all approved contributions for a student that haven't been processed
    pub async fn fetch_pending_contributions(
        &self,
        student_id: &str,
    ) -> Result<Vec<ObserverContribution>> {
        let query = self.dynamo_client
            .query()
            .table_name(&self.contributions_table)
            .index_name("StudentStatusIndex")
            .key_condition_expression("student_id = :sid AND #status = :status")
            .expression_attribute_names("#status", "status")
            .expression_attribute_values(":sid", AttributeValue::S(student_id.to_string()))
            .expression_attribute_values(":status", AttributeValue::S("approved".to_string()));

        let result = query.send().await?;
        let mut contributions = Vec::new();

        if let Some(items) = result.items {
            for item in items {
                if let Ok(contribution) = self.parse_contribution(item) {
                    if contribution.processed_at.is_none() {
                        contributions.push(contribution);
                    }
                }
            }
        }

        info!("Found {} pending contributions for student {}", contributions.len(), student_id);
        Ok(contributions)
    }

    /// Process approved contributions into learning words
    pub async fn process_contributions(
        &self,
        student_id: &str,
    ) -> Result<ProcessingResult> {
        let contributions = self.fetch_pending_contributions(student_id).await?;
        let mut processed_count = 0;
        let mut word_count = 0;
        let mut errors = Vec::new();

        for contribution in contributions {
            match self.process_single_contribution(&contribution).await {
                Ok(words_added) => {
                    processed_count += 1;
                    word_count += words_added;
                    
                    // Mark contribution as processed
                    if let Err(e) = self.mark_as_processed(&contribution.id).await {
                        error!("Failed to mark contribution {} as processed: {}", contribution.id, e);
                    }
                }
                Err(e) => {
                    error!("Failed to process contribution {}: {}", contribution.id, e);
                    errors.push(format!("Contribution {}: {}", contribution.id, e));
                }
            }
        }

        Ok(ProcessingResult {
            total_contributions: contributions.len(),
            processed_count,
            words_added: word_count,
            errors,
        })
    }

    /// Process a single contribution based on its type
    async fn process_single_contribution(
        &self,
        contribution: &ObserverContribution,
    ) -> Result<usize> {
        let weight = self.calculate_priority_weight(&contribution.observer_role);
        
        match &contribution.content {
            ContributionContent::Word { traditional, simplified, english, category, notes } => {
                // Create word entry with priority weighting
                let word = self.create_word_from_contribution(
                    &contribution.student_id,
                    traditional,
                    simplified,
                    english,
                    category,
                    notes.as_deref(),
                    weight,
                ).await?;
                
                info!("Added word '{}' from {} contribution", traditional, contribution.observer_role);
                Ok(1)
            }
            
            ContributionContent::Photo { extracted_text, .. } => {
                // Process extracted text into words if available
                if let Some(texts) = extracted_text {
                    let mut count = 0;
                    for text in texts {
                        if text.len() >= 2 {  // Filter out single characters
                            if let Ok(_) = self.create_word_from_text(
                                &contribution.student_id,
                                text,
                                weight,
                            ).await {
                                count += 1;
                            }
                        }
                    }
                    info!("Extracted {} words from photo contribution", count);
                    Ok(count)
                } else {
                    Ok(0)
                }
            }
            
            ContributionContent::Video { word, .. } => {
                // Videos primarily serve as pronunciation examples
                // Add the word if it doesn't exist
                if let Ok(_) = self.create_word_from_text(
                    &contribution.student_id,
                    word,
                    weight,
                ).await {
                    info!("Added word '{}' from video contribution", word);
                    Ok(1)
                } else {
                    Ok(0)
                }
            }
        }
    }

    /// Calculate priority weight based on observer role
    fn calculate_priority_weight(&self, role: &str) -> f32 {
        match role.to_lowercase().as_str() {
            "teacher" => 2.0,
            "tutor" => 1.5,
            "parent" => 1.2,
            "friend" => 1.0,
            _ => 1.0,
        }
    }

    /// Create a word entry from contribution data
    async fn create_word_from_contribution(
        &self,
        student_id: &str,
        traditional: &str,
        simplified: &str,
        english: &[String],
        category: &str,
        notes: Option<&str>,
        priority_weight: f32,
    ) -> Result<()> {
        let word_id = format!("word_{}", uuid::Uuid::new_v4());
        
        let mut item = HashMap::new();
        item.insert("id".to_string(), AttributeValue::S(word_id.clone()));
        item.insert("student_id".to_string(), AttributeValue::S(student_id.to_string()));
        item.insert("traditional".to_string(), AttributeValue::S(traditional.to_string()));
        item.insert("simplified".to_string(), AttributeValue::S(simplified.to_string()));
        item.insert("english".to_string(), AttributeValue::L(
            english.iter().map(|e| AttributeValue::S(e.clone())).collect()
        ));
        item.insert("category".to_string(), AttributeValue::S(category.to_string()));
        item.insert("priority_weight".to_string(), AttributeValue::N(priority_weight.to_string()));
        item.insert("source".to_string(), AttributeValue::S("observer_contribution".to_string()));
        item.insert("created_at".to_string(), AttributeValue::S(Utc::now().to_rfc3339()));
        
        if let Some(notes) = notes {
            item.insert("notes".to_string(), AttributeValue::S(notes.to_string()));
        }

        // Calculate initial difficulty based on character count
        let difficulty = (traditional.chars().count() as f32 / 10.0).min(1.0).max(0.1);
        item.insert("difficulty".to_string(), AttributeValue::N(difficulty.to_string()));
        
        // Set default frequency (will be updated based on usage)
        item.insert("frequency".to_string(), AttributeValue::N("0.5".to_string()));
        
        self.dynamo_client
            .put_item()
            .table_name(&self.words_table)
            .set_item(Some(item))
            .send()
            .await?;

        Ok(())
    }

    /// Create a word entry from extracted text
    async fn create_word_from_text(
        &self,
        student_id: &str,
        text: &str,
        priority_weight: f32,
    ) -> Result<()> {
        // For extracted text, we'll need to use LLM service to get translations
        // For now, create a basic entry that can be enriched later
        self.create_word_from_contribution(
            student_id,
            text,
            text,  // Same as traditional for now
            &[format!("[To be translated: {}]", text)],
            "extracted",
            Some("Extracted from photo - needs translation"),
            priority_weight,
        ).await
    }

    /// Mark a contribution as processed
    async fn mark_as_processed(&self, contribution_id: &str) -> Result<()> {
        self.dynamo_client
            .update_item()
            .table_name(&self.contributions_table)
            .key("id", AttributeValue::S(contribution_id.to_string()))
            .update_expression("SET #status = :status, processed_at = :now")
            .expression_attribute_names("#status", "status")
            .expression_attribute_values(":status", AttributeValue::S("processed".to_string()))
            .expression_attribute_values(":now", AttributeValue::S(Utc::now().to_rfc3339()))
            .send()
            .await?;

        Ok(())
    }

    /// Parse DynamoDB item into ObserverContribution
    fn parse_contribution(&self, item: HashMap<String, AttributeValue>) -> Result<ObserverContribution> {
        // Parse the contribution from DynamoDB item
        // This is a simplified version - you'd want proper error handling
        let id = item.get("id")
            .and_then(|v| v.as_s().ok())
            .ok_or_else(|| anyhow::anyhow!("Missing id"))?
            .clone();

        let student_id = item.get("student_id")
            .and_then(|v| v.as_s().ok())
            .ok_or_else(|| anyhow::anyhow!("Missing student_id"))?
            .clone();

        let status = item.get("status")
            .and_then(|v| v.as_s().ok())
            .and_then(|s| serde_json::from_str(&format!("\"{}\"", s)).ok())
            .unwrap_or(ContributionStatus::Pending);

        // Parse other fields...
        // This is simplified - implement full parsing logic
        
        Ok(ObserverContribution {
            id,
            student_id,
            observer_id: "".to_string(),
            observer_role: item.get("observer_role")
                .and_then(|v| v.as_s().ok())
                .unwrap_or(&"friend".to_string())
                .clone(),
            contribution_type: "word".to_string(),
            content: ContributionContent::Word {
                traditional: "你好".to_string(),
                simplified: "你好".to_string(),
                english: vec!["hello".to_string()],
                category: "general".to_string(),
                notes: None,
            },
            status,
            priority_weight: 1.0,
            submitted_at: Utc::now(),
            reviewed_at: None,
            processed_at: None,
        })
    }
}

// ========================================
// Processing Result
// ========================================

#[derive(Debug, Serialize, Deserialize)]
pub struct ProcessingResult {
    pub total_contributions: usize,
    pub processed_count: usize,
    pub words_added: usize,
    pub errors: Vec<String>,
}

// ========================================
// Contribution Statistics
// ========================================

pub struct ContributionStats {
    dynamo_client: DynamoClient,
    contributions_table: String,
}

impl ContributionStats {
    pub fn new(dynamo_client: DynamoClient) -> Self {
        Self {
            dynamo_client,
            contributions_table: std::env::var("CONTRIBUTIONS_TABLE")
                .unwrap_or_else(|_| "Contributions".to_string()),
        }
    }

    /// Get contribution statistics for a student
    pub async fn get_stats(&self, student_id: &str) -> Result<StudentContributionStats> {
        let query = self.dynamo_client
            .query()
            .table_name(&self.contributions_table)
            .key_condition_expression("student_id = :sid")
            .expression_attribute_values(":sid", AttributeValue::S(student_id.to_string()));

        let result = query.send().await?;
        
        let mut total = 0;
        let mut by_status = HashMap::new();
        let mut by_type = HashMap::new();
        let mut by_role = HashMap::new();

        if let Some(items) = result.items {
            total = items.len();
            
            for item in items {
                // Count by status
                if let Some(status) = item.get("status").and_then(|v| v.as_s().ok()) {
                    *by_status.entry(status.clone()).or_insert(0) += 1;
                }
                
                // Count by type
                if let Some(ctype) = item.get("contribution_type").and_then(|v| v.as_s().ok()) {
                    *by_type.entry(ctype.clone()).or_insert(0) += 1;
                }
                
                // Count by role
                if let Some(role) = item.get("observer_role").and_then(|v| v.as_s().ok()) {
                    *by_role.entry(role.clone()).or_insert(0) += 1;
                }
            }
        }

        Ok(StudentContributionStats {
            total_contributions: total,
            contributions_by_status: by_status,
            contributions_by_type: by_type,
            contributions_by_role: by_role,
        })
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StudentContributionStats {
    pub total_contributions: usize,
    pub contributions_by_status: HashMap<String, usize>,
    pub contributions_by_type: HashMap<String, usize>,
    pub contributions_by_role: HashMap<String, usize>,
}