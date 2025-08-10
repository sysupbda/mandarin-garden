use anyhow::Result;
use async_nats::{jetstream, Client, Message};
use aws_sdk_dynamodb::{types::AttributeValue, Client as DynamoClient};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_dynamo::to_item;
use std::collections::HashMap;
use tracing::{error, info, warn};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct LearningEvent {
    user_id: String,
    event_id: String,
    event_type: String,
    timestamp: i64,
    device_id: Option<String>,
    data: serde_json::Value,
}

#[derive(Clone)]
struct BridgeService {
    nats_client: Client,
    dynamodb: DynamoClient,
    table_name: String,
}

impl BridgeService {
    async fn new() -> Result<Self> {
        // Initialize AWS SDK
        let config = aws_config::load_from_env().await;
        let dynamodb = DynamoClient::new(&config);
        
        // Connect to NATS cluster
        let nats_url = std::env::var("NATS_URL").unwrap_or_else(|_| "nats://nats-cluster:4222".to_string());
        let nats_client = async_nats::connect(&nats_url).await?;
        
        info!("Connected to NATS at {}", nats_url);
        
        Ok(Self {
            nats_client,
            dynamodb,
            table_name: std::env::var("EVENTS_TABLE").unwrap_or_else(|_| "TaiwanMandarinEvents".to_string()),
        })
    }
    
    async fn run(&self) -> Result<()> {
        let jetstream = jetstream::new(self.nats_client.clone());
        
        // Create or get stream
        let stream = jetstream
            .get_or_create_stream(jetstream::stream::Config {
                name: "LEARNING_EVENTS".to_string(),
                subjects: vec![
                    "learning.>".to_string(),
                    "progress.>".to_string(),
                    "metrics.>".to_string(),
                ],
                retention: jetstream::stream::RetentionPolicy::Limits,
                max_age: std::time::Duration::from_secs(365 * 24 * 60 * 60), // 1 year
                storage: jetstream::stream::StorageType::File,
                ..Default::default()
            })
            .await?;
        
        info!("Stream configured: {}", stream.info().config.name);
        
        // Create durable consumer
        let consumer = stream
            .get_or_create_consumer(
                "dynamodb-bridge",
                jetstream::consumer::pull::Config {
                    durable_name: Some("dynamodb-bridge".to_string()),
                    deliver_policy: jetstream::consumer::DeliverPolicy::All,
                    ack_policy: jetstream::consumer::AckPolicy::Explicit,
                    ..Default::default()
                },
            )
            .await?;
        
        info!("Consumer created: dynamodb-bridge");
        
        // Process messages
        loop {
            match consumer.fetch().max_messages(100).messages().await {
                Ok(mut messages) => {
                    while let Some(Ok(msg)) = messages.next().await {
                        if let Err(e) = self.process_message(msg).await {
                            error!("Failed to process message: {}", e);
                        }
                    }
                }
                Err(e) => {
                    error!("Failed to fetch messages: {}", e);
                    tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;
                }
            }
        }
    }
    
    async fn process_message(&self, msg: jetstream::Message) -> Result<()> {
        // Parse message
        let mut event: LearningEvent = serde_json::from_slice(&msg.message.payload)?;
        
        // Add metadata
        if event.event_id.is_empty() {
            event.event_id = Uuid::new_v4().to_string();
        }
        if event.timestamp == 0 {
            event.timestamp = Utc::now().timestamp();
        }
        
        // Extract subject parts for categorization
        let subject_parts: Vec<&str> = msg.message.subject.split('.').collect();
        let category = subject_parts.get(0).unwrap_or(&"unknown");
        let subcategory = subject_parts.get(1).unwrap_or(&"general");
        
        // Prepare DynamoDB item
        let mut item = HashMap::new();
        
        // Partition and sort keys
        item.insert(
            "PK".to_string(),
            AttributeValue::S(format!("USER#{}", event.user_id)),
        );
        item.insert(
            "SK".to_string(),
            AttributeValue::S(format!("EVENT#{}#{}", event.timestamp, event.event_id)),
        );
        
        // Event data
        item.insert("event_id".to_string(), AttributeValue::S(event.event_id.clone()));
        item.insert("event_type".to_string(), AttributeValue::S(event.event_type.clone()));
        item.insert("category".to_string(), AttributeValue::S(category.to_string()));
        item.insert("subcategory".to_string(), AttributeValue::S(subcategory.to_string()));
        item.insert("timestamp".to_string(), AttributeValue::N(event.timestamp.to_string()));
        item.insert("data".to_string(), AttributeValue::S(serde_json::to_string(&event.data)?));
        
        if let Some(device_id) = &event.device_id {
            item.insert("device_id".to_string(), AttributeValue::S(device_id.clone()));
        }
        
        // TTL (1 year)
        let ttl = event.timestamp + (365 * 24 * 60 * 60);
        item.insert("ttl".to_string(), AttributeValue::N(ttl.to_string()));
        
        // GSI attributes
        item.insert("GSI1PK".to_string(), AttributeValue::S(format!("TYPE#{}", event.event_type)));
        item.insert("GSI1SK".to_string(), AttributeValue::S(format!("TIME#{}", event.timestamp)));
        
        // Write to DynamoDB
        self.dynamodb
            .put_item()
            .table_name(&self.table_name)
            .set_item(Some(item))
            .send()
            .await?;
        
        // Acknowledge message
        msg.ack().await?;
        
        info!(
            "Processed event: user={}, type={}, id={}",
            event.user_id, event.event_type, event.event_id
        );
        
        Ok(())
    }
}

#[tokio::main]
async fn main() -> Result<()> {
    // Initialize tracing
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::from_default_env()
                .add_directive("nats_bridge=info".parse()?)
        )
        .json()
        .init();
    
    // Load environment variables
    dotenvy::dotenv().ok();
    
    info!("Starting NATS-DynamoDB Bridge Service");
    
    // Create and run service
    let service = BridgeService::new().await?;
    service.run().await?;
    
    Ok(())
}