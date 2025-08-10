// DynamoDB Service for Cloud-First Data Persistence
// Replaces NATS with direct DynamoDB access

import Foundation
import AWSCore
import AWSDynamoDB

/// DynamoDB service providing cloud-first persistence for all learning data
public class DynamoDBService {
    private let dynamoDB: AWSDynamoDB
    private let region = AWSRegionType.USEast1
    
    // Table names
    private let learningEventsTable = "TaiwanMandarinLearningEvents"
    private let progressTable = "TaiwanMandarinProgress"
    private let scheduleTable = "TaiwanMandarinSchedule"
    private let contentTable = "TaiwanMandarinContent"
    private let gameScoresTable = "TaiwanMandarinGameScores"
    
    public init() {
        // Configure AWS credentials (will be provided by auth service)
        let credentialsProvider = AWSCognitoCredentialsProvider(
            regionType: region,
            identityPoolId: ProcessInfo.processInfo.environment["AWS_IDENTITY_POOL_ID"] ?? ""
        )
        
        let configuration = AWSServiceConfiguration(
            region: region,
            credentialsProvider: credentialsProvider
        )
        
        AWSServiceManager.default()?.defaultServiceConfiguration = configuration
        
        self.dynamoDB = AWSDynamoDB.default()
    }
    
    // MARK: - Learning Events
    
    /// Record a learning event
    public func recordLearningEvent(
        userId: String,
        eventType: String,
        data: [String: Any]
    ) async throws {
        let timestamp = ISO8601DateFormatter().string(from: Date())
        let eventId = UUID().uuidString
        
        let item = AWSDynamoDBAttributeValue()
        let putItemInput = AWSDynamoDBPutItemInput()
        
        putItemInput?.tableName = learningEventsTable
        putItemInput?.item = [
            "PK": attributeValue(userId),
            "SK": attributeValue("EVENT#\(timestamp)#\(eventId)"),
            "eventType": attributeValue(eventType),
            "timestamp": attributeValue(timestamp),
            "eventId": attributeValue(eventId),
            "data": attributeValue(try JSONSerialization.data(withJSONObject: data)),
            "ttl": attributeValue(Int(Date().timeIntervalSince1970) + 31536000) // 1 year TTL
        ]
        
        try await withCheckedThrowingContinuation { continuation in
            dynamoDB.putItem(putItemInput!) { _, error in
                if let error = error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume()
                }
            }
        }
    }
    
    /// Query learning events for a user
    public func queryLearningEvents(
        userId: String,
        startTime: Date? = nil,
        endTime: Date? = nil,
        limit: Int = 100
    ) async throws -> [[String: Any]] {
        let queryInput = AWSDynamoDBQueryInput()
        queryInput?.tableName = learningEventsTable
        queryInput?.keyConditionExpression = "PK = :userId"
        queryInput?.expressionAttributeValues = [
            ":userId": attributeValue(userId)
        ]
        
        if let startTime = startTime, let endTime = endTime {
            let startTimestamp = ISO8601DateFormatter().string(from: startTime)
            let endTimestamp = ISO8601DateFormatter().string(from: endTime)
            queryInput?.keyConditionExpression = "PK = :userId AND SK BETWEEN :start AND :end"
            queryInput?.expressionAttributeValues?[":start"] = attributeValue("EVENT#\(startTimestamp)")
            queryInput?.expressionAttributeValues?[":end"] = attributeValue("EVENT#\(endTimestamp)")
        }
        
        queryInput?.limit = NSNumber(value: limit)
        queryInput?.scanIndexForward = false // Most recent first
        
        return try await withCheckedThrowingContinuation { continuation in
            dynamoDB.query(queryInput!) { output, error in
                if let error = error {
                    continuation.resume(throwing: error)
                } else if let items = output?.items {
                    let results = items.compactMap { self.parseItem($0) }
                    continuation.resume(returning: results)
                } else {
                    continuation.resume(returning: [])
                }
            }
        }
    }
    
    // MARK: - Progress Tracking
    
    /// Update learning progress for a word
    public func updateProgress(
        userId: String,
        wordId: String,
        pronunciationScore: Double,
        attempts: Int,
        remembered: Bool
    ) async throws {
        let updateInput = AWSDynamoDBUpdateItemInput()
        updateInput?.tableName = progressTable
        updateInput?.key = [
            "PK": attributeValue(userId),
            "SK": attributeValue("WORD#\(wordId)")
        ]
        
        updateInput?.updateExpression = "SET lastSeen = :now, pronunciationScore = :score, attempts = :attempts, remembered = :remembered, updatedAt = :now"
        updateInput?.expressionAttributeValues = [
            ":now": attributeValue(ISO8601DateFormatter().string(from: Date())),
            ":score": attributeValue(pronunciationScore),
            ":attempts": attributeValue(attempts),
            ":remembered": attributeValue(remembered)
        ]
        
        try await withCheckedThrowingContinuation { continuation in
            dynamoDB.updateItem(updateInput!) { _, error in
                if let error = error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume()
                }
            }
        }
    }
    
    /// Get progress for all words
    public func getProgress(userId: String) async throws -> [[String: Any]] {
        let queryInput = AWSDynamoDBQueryInput()
        queryInput?.tableName = progressTable
        queryInput?.keyConditionExpression = "PK = :userId AND begins_with(SK, :prefix)"
        queryInput?.expressionAttributeValues = [
            ":userId": attributeValue(userId),
            ":prefix": attributeValue("WORD#")
        ]
        
        return try await withCheckedThrowingContinuation { continuation in
            dynamoDB.query(queryInput!) { output, error in
                if let error = error {
                    continuation.resume(throwing: error)
                } else if let items = output?.items {
                    let results = items.compactMap { self.parseItem($0) }
                    continuation.resume(returning: results)
                } else {
                    continuation.resume(returning: [])
                }
            }
        }
    }
    
    // MARK: - Scheduling
    
    /// Save scheduled review item
    public func scheduleReview(
        userId: String,
        wordId: String,
        scheduledTime: Date,
        interval: Int,
        easeFactor: Double
    ) async throws {
        let putItemInput = AWSDynamoDBPutItemInput()
        putItemInput?.tableName = scheduleTable
        putItemInput?.item = [
            "PK": attributeValue(userId),
            "SK": attributeValue("SCHEDULE#\(ISO8601DateFormatter().string(from: scheduledTime))#\(wordId)"),
            "wordId": attributeValue(wordId),
            "scheduledTime": attributeValue(ISO8601DateFormatter().string(from: scheduledTime)),
            "interval": attributeValue(interval),
            "easeFactor": attributeValue(easeFactor),
            "createdAt": attributeValue(ISO8601DateFormatter().string(from: Date()))
        ]
        
        try await withCheckedThrowingContinuation { continuation in
            dynamoDB.putItem(putItemInput!) { _, error in
                if let error = error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume()
                }
            }
        }
    }
    
    /// Get due reviews
    public func getDueReviews(userId: String, until: Date = Date()) async throws -> [[String: Any]] {
        let queryInput = AWSDynamoDBQueryInput()
        queryInput?.tableName = scheduleTable
        queryInput?.keyConditionExpression = "PK = :userId AND SK <= :until"
        queryInput?.expressionAttributeValues = [
            ":userId": attributeValue(userId),
            ":until": attributeValue("SCHEDULE#\(ISO8601DateFormatter().string(from: until))")
        ]
        
        return try await withCheckedThrowingContinuation { continuation in
            dynamoDB.query(queryInput!) { output, error in
                if let error = error {
                    continuation.resume(throwing: error)
                } else if let items = output?.items {
                    let results = items.compactMap { self.parseItem($0) }
                    continuation.resume(returning: results)
                } else {
                    continuation.resume(returning: [])
                }
            }
        }
    }
    
    // MARK: - Content Storage
    
    /// Save user-generated content
    public func saveContent(
        userId: String,
        contentType: String,
        content: Data,
        metadata: [String: Any]
    ) async throws {
        let contentId = UUID().uuidString
        let timestamp = ISO8601DateFormatter().string(from: Date())
        
        let putItemInput = AWSDynamoDBPutItemInput()
        putItemInput?.tableName = contentTable
        putItemInput?.item = [
            "PK": attributeValue(userId),
            "SK": attributeValue("CONTENT#\(timestamp)#\(contentId)"),
            "contentId": attributeValue(contentId),
            "contentType": attributeValue(contentType),
            "content": attributeValue(content),
            "metadata": attributeValue(try JSONSerialization.data(withJSONObject: metadata)),
            "timestamp": attributeValue(timestamp),
            "ttl": attributeValue(Int(Date().timeIntervalSince1970) + 2592000) // 30 days TTL
        ]
        
        try await withCheckedThrowingContinuation { continuation in
            dynamoDB.putItem(putItemInput!) { _, error in
                if let error = error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume()
                }
            }
        }
    }
    
    // MARK: - Game Scores
    
    /// Save game score
    public func saveGameScore(
        userId: String,
        gameType: String,
        score: Int,
        accuracy: Double,
        duration: TimeInterval
    ) async throws {
        let timestamp = ISO8601DateFormatter().string(from: Date())
        
        let putItemInput = AWSDynamoDBPutItemInput()
        putItemInput?.tableName = gameScoresTable
        putItemInput?.item = [
            "PK": attributeValue(userId),
            "SK": attributeValue("GAME#\(gameType)#\(timestamp)"),
            "gameType": attributeValue(gameType),
            "score": attributeValue(score),
            "accuracy": attributeValue(accuracy),
            "duration": attributeValue(Int(duration)),
            "timestamp": attributeValue(timestamp)
        ]
        
        try await withCheckedThrowingContinuation { continuation in
            dynamoDB.putItem(putItemInput!) { _, error in
                if let error = error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume()
                }
            }
        }
    }
    
    /// Get top scores for a game
    public func getTopScores(
        userId: String,
        gameType: String,
        limit: Int = 10
    ) async throws -> [[String: Any]] {
        let queryInput = AWSDynamoDBQueryInput()
        queryInput?.tableName = gameScoresTable
        queryInput?.keyConditionExpression = "PK = :userId AND begins_with(SK, :prefix)"
        queryInput?.expressionAttributeValues = [
            ":userId": attributeValue(userId),
            ":prefix": attributeValue("GAME#\(gameType)#")
        ]
        queryInput?.limit = NSNumber(value: limit)
        queryInput?.scanIndexForward = false // Latest first
        
        return try await withCheckedThrowingContinuation { continuation in
            dynamoDB.query(queryInput!) { output, error in
                if let error = error {
                    continuation.resume(throwing: error)
                } else if let items = output?.items {
                    let results = items.compactMap { self.parseItem($0) }
                    continuation.resume(returning: results)
                } else {
                    continuation.resume(returning: [])
                }
            }
        }
    }
    
    // MARK: - Batch Operations
    
    /// Batch write multiple items
    public func batchWrite(tableName: String, items: [[String: Any]]) async throws {
        let batchWriteInput = AWSDynamoDBBatchWriteItemInput()
        
        let writeRequests = items.map { item -> AWSDynamoDBWriteRequest in
            let request = AWSDynamoDBWriteRequest()
            let putRequest = AWSDynamoDBPutRequest()
            
            var dynamoItem: [String: AWSDynamoDBAttributeValue] = [:]
            for (key, value) in item {
                dynamoItem[key] = attributeValueFromAny(value)
            }
            
            putRequest?.item = dynamoItem
            request?.putRequest = putRequest
            return request!
        }
        
        batchWriteInput?.requestItems = [tableName: writeRequests]
        
        try await withCheckedThrowingContinuation { continuation in
            dynamoDB.batchWriteItem(batchWriteInput!) { _, error in
                if let error = error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume()
                }
            }
        }
    }
    
    // MARK: - Helper Methods
    
    private func attributeValue(_ string: String) -> AWSDynamoDBAttributeValue {
        let attr = AWSDynamoDBAttributeValue()
        attr?.s = string
        return attr!
    }
    
    private func attributeValue(_ int: Int) -> AWSDynamoDBAttributeValue {
        let attr = AWSDynamoDBAttributeValue()
        attr?.n = String(int)
        return attr!
    }
    
    private func attributeValue(_ double: Double) -> AWSDynamoDBAttributeValue {
        let attr = AWSDynamoDBAttributeValue()
        attr?.n = String(double)
        return attr!
    }
    
    private func attributeValue(_ bool: Bool) -> AWSDynamoDBAttributeValue {
        let attr = AWSDynamoDBAttributeValue()
        attr?.boolean = NSNumber(value: bool)
        return attr!
    }
    
    private func attributeValue(_ data: Data) -> AWSDynamoDBAttributeValue {
        let attr = AWSDynamoDBAttributeValue()
        attr?.b = data
        return attr!
    }
    
    private func attributeValueFromAny(_ value: Any) -> AWSDynamoDBAttributeValue {
        if let string = value as? String {
            return attributeValue(string)
        } else if let int = value as? Int {
            return attributeValue(int)
        } else if let double = value as? Double {
            return attributeValue(double)
        } else if let bool = value as? Bool {
            return attributeValue(bool)
        } else if let data = value as? Data {
            return attributeValue(data)
        } else {
            // Default to string representation
            return attributeValue(String(describing: value))
        }
    }
    
    private func parseItem(_ item: [String: AWSDynamoDBAttributeValue]) -> [String: Any] {
        var result: [String: Any] = [:]
        
        for (key, value) in item {
            if let s = value.s {
                result[key] = s
            } else if let n = value.n {
                if n.contains(".") {
                    result[key] = Double(n) ?? 0
                } else {
                    result[key] = Int(n) ?? 0
                }
            } else if let b = value.boolean {
                result[key] = b.boolValue
            } else if let data = value.b {
                result[key] = data
            }
        }
        
        return result
    }
}

// MARK: - Errors

enum DynamoDBError: Error {
    case invalidConfiguration
    case networkError
    case itemNotFound
    case quotaExceeded
}