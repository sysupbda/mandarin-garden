// PRD-004: Intelligent Scheduling System
// ADHD-optimized spaced repetition with micro-sessions

import Foundation
import CoreData

/// Intelligent scheduling system optimized for ADHD learners
/// Implements modified SM-2 algorithm with micro-sessions and attention tracking
public class SchedulingService {
    private let dynamoService = DynamoDBService()
    private let llmService = SimplifiedLLMService()
    private let persistentContainer: NSPersistentContainer
    private var userId: String = ""
    
    // ADHD optimization parameters
    private let minSessionMinutes = 5
    private let maxSessionMinutes = 15
    private let optimalWordCount = 7  // Magic number for memory
    private let attentionCurveDecay = 0.85
    
    public init(userId: String = "") {
        self.userId = userId
        // Initialize Core Data
        persistentContainer = NSPersistentContainer(name: "TaiwanMandarin")
        persistentContainer.loadPersistentStores { _, error in
            if let error = error {
                print("Core Data failed to load: \(error)")
            }
        }
    }
    
    public func setUserId(_ userId: String) {
        self.userId = userId
    }
    
    // MARK: - Session Management
    
    /// Get next learning session optimized for current attention state
    public func getNextSession() async throws -> LearningSession {
        let context = persistentContainer.viewContext
        
        // Get user's current attention level
        let attentionLevel = await estimateAttentionLevel()
        
        // Calculate optimal session duration
        let duration = calculateSessionDuration(attention: attentionLevel)
        
        // Get words due for review
        let dueWords = try fetchDueWords(limit: optimalWordCount, context: context)
        
        // Mix in new words if attention is high
        let newWords: [Word] = attentionLevel > 0.7 ? 
            try fetchNewWords(limit: 3, context: context) : []
        
        // Create session
        let session = LearningSession(
            id: UUID().uuidString,
            words: dueWords + newWords,
            duration: duration,
            attentionLevel: attentionLevel,
            sessionType: determineSessionType(attention: attentionLevel)
        )
        
        // Record session start event in DynamoDB
        try await dynamoService.recordLearningEvent(
            userId: userId,
            eventType: "session_started",
            data: [
                "sessionId": session.id,
                "wordCount": session.words.count,
                "duration": session.duration,
                "attentionLevel": session.attentionLevel,
                "sessionType": session.sessionType.rawValue
            ]
        )
        
        return session
    }
    
    /// Record learning result and update scheduling
    public func recordResult(
        word: Word,
        correct: Bool,
        responseTime: TimeInterval
    ) async throws {
        let context = persistentContainer.viewContext
        
        // Update word statistics using modified SM-2
        let updatedWord = updateWordSchedule(
            word: word,
            correct: correct,
            responseTime: responseTime
        )
        
        // Persist changes
        try context.save()
        
        // Record learning event in DynamoDB
        try await dynamoService.recordLearningEvent(
            userId: userId,
            eventType: "word_completed",
            data: [
                "wordId": word.id,
                "correct": correct,
                "responseTime": responseTime
            ]
        )
        
        // Schedule next review in DynamoDB
        try await dynamoService.scheduleReview(
            userId: userId,
            wordId: word.id,
            scheduledTime: updatedWord.nextReviewDate,
            interval: updatedWord.repetitionInterval,
            easeFactor: updatedWord.easinessFactor
        )
        
        // Use LLM to generate personalized hint if incorrect
        if !correct {
            let hint = try await generateHint(for: word)
            word.personalHint = hint
        }
    }
    
    // MARK: - Modified SM-2 Algorithm
    
    private func updateWordSchedule(
        word: Word,
        correct: Bool,
        responseTime: TimeInterval
    ) -> Word {
        // Calculate performance rating (0-5 scale)
        let performance = calculatePerformance(
            correct: correct,
            responseTime: responseTime
        )
        
        // Update easiness factor
        var easiness = word.easinessFactor
        easiness = max(1.3, easiness + 0.1 - (5.0 - performance) * (0.08 + (5.0 - performance) * 0.02))
        
        // Update repetition interval
        var interval = word.repetitionInterval
        if performance >= 3 {
            if word.repetitionCount == 0 {
                interval = 1
            } else if word.repetitionCount == 1 {
                interval = 6
            } else {
                interval = Int(Double(interval) * easiness)
            }
            word.repetitionCount += 1
        } else {
            // Reset on failure
            word.repetitionCount = 0
            interval = 1
        }
        
        // ADHD optimization: cap intervals for consistent engagement
        interval = min(interval, 14) // Max 2 weeks
        
        // Update word properties
        word.easinessFactor = easiness
        word.repetitionInterval = interval
        word.nextReviewDate = Date().addingTimeInterval(TimeInterval(interval * 86400))
        word.lastReviewDate = Date()
        
        // HSK frequency weighting
        if let hskLevel = word.hskLevel {
            let weight = getHSKWeight(level: hskLevel)
            interval = Int(Double(interval) * weight)
        }
        
        return word
    }
    
    private func calculatePerformance(
        correct: Bool,
        responseTime: TimeInterval
    ) -> Double {
        guard correct else { return 0 }
        
        // Fast correct response = 5
        // Slow correct response = 3
        switch responseTime {
        case ..<2: return 5
        case 2..<4: return 4
        case 4..<6: return 3
        default: return 2
        }
    }
    
    // MARK: - ADHD Optimizations
    
    private func estimateAttentionLevel() async -> Float {
        // Check time of day
        let hour = Calendar.current.component(.hour, from: Date())
        let timeScore = getTimeOfDayScore(hour: hour)
        
        // Check recent performance
        let recentScore = await getRecentPerformanceScore()
        
        // Check session count today
        let sessionScore = getSessionFatigueScore()
        
        // Weighted average
        return timeScore * 0.3 + recentScore * 0.5 + sessionScore * 0.2
    }
    
    private func getTimeOfDayScore(hour: Int) -> Float {
        // Peak attention times for ADHD
        switch hour {
        case 9..<11, 14..<16: return 1.0  // Peak hours
        case 7..<9, 11..<14, 16..<18: return 0.8  // Good hours
        case 18..<21: return 0.6  // Evening decline
        default: return 0.3  // Low attention hours
        }
    }
    
    private func getRecentPerformanceScore() async -> Float {
        // Query recent results from Core Data
        // Simplified implementation
        return 0.75
    }
    
    private func getSessionFatigueScore() -> Float {
        // Check sessions completed today
        // Decay score with each session
        let sessionsToday = UserDefaults.standard.integer(forKey: "sessionsToday")
        return max(0.3, 1.0 - Float(sessionsToday) * 0.15)
    }
    
    private func calculateSessionDuration(attention: Float) -> Int {
        // Scale session length with attention
        let baseDuration = Int(Float(minSessionMinutes) + 
                              (Float(maxSessionMinutes - minSessionMinutes) * attention))
        
        // Add some randomness to prevent habituation
        let variance = Int.random(in: -2...2)
        
        return max(minSessionMinutes, min(maxSessionMinutes, baseDuration + variance))
    }
    
    private func determineSessionType(attention: Float) -> SessionType {
        switch attention {
        case 0.8...: return .intensive  // High focus exercises
        case 0.5..<0.8: return .balanced  // Mix of activities
        default: return .light  // Easy review only
        }
    }
    
    // MARK: - Data Fetching
    
    private func fetchDueWords(limit: Int, context: NSManagedObjectContext) throws -> [Word] {
        let request = NSFetchRequest<NSManagedObject>(entityName: "Word")
        request.predicate = NSPredicate(format: "nextReviewDate <= %@", Date() as NSDate)
        request.sortDescriptors = [NSSortDescriptor(key: "nextReviewDate", ascending: true)]
        request.fetchLimit = limit
        
        let results = try context.fetch(request)
        return results.compactMap { Word(managedObject: $0) }
    }
    
    private func fetchNewWords(limit: Int, context: NSManagedObjectContext) throws -> [Word] {
        let request = NSFetchRequest<NSManagedObject>(entityName: "Word")
        request.predicate = NSPredicate(format: "repetitionCount == 0")
        request.sortDescriptors = [NSSortDescriptor(key: "hskLevel", ascending: true)]
        request.fetchLimit = limit
        
        let results = try context.fetch(request)
        return results.compactMap { Word(managedObject: $0) }
    }
    
    // MARK: - LLM Integration
    
    private func generateHint(for word: Word) async throws -> String {
        let prompt = """
        Create a memorable hint for learning this Taiwan Mandarin word:
        Word: \(word.chinese)
        Pinyin: \(word.pinyin ?? "")
        Meaning: \(word.english)
        
        Make it:
        - Visual or story-based (good for ADHD)
        - Taiwan culture specific if possible
        - Short and catchy
        
        Return only the hint text.
        """
        
        return try await llmService.complete(prompt, provider: .claude)
    }
    
    // MARK: - HSK Frequency Weighting
    
    private func getHSKWeight(level: Int) -> Double {
        switch level {
        case 1: return 0.5  // Review HSK1 more frequently
        case 2: return 0.6
        case 3: return 0.7
        case 4: return 0.8
        case 5: return 0.9
        case 6: return 1.0
        default: return 0.75
        }
    }
    
    // MARK: - Cloud Sync
    
    /// Sync scheduling data to DynamoDB
    public func syncToCloud() async throws {
        let context = persistentContainer.viewContext
        
        // Fetch all words with their scheduling data
        let request = NSFetchRequest<NSManagedObject>(entityName: "Word")
        let words = try context.fetch(request).compactMap { Word(managedObject: $0) }
        
        // Batch write to DynamoDB
        var items: [[String: Any]] = []
        for word in words {
            items.append([
                "PK": userId,
                "SK": "WORD#\(word.id)",
                "wordId": word.id,
                "chinese": word.chinese,
                "english": word.english,
                "easinessFactor": word.easinessFactor,
                "repetitionInterval": word.repetitionInterval,
                "repetitionCount": word.repetitionCount,
                "nextReviewDate": ISO8601DateFormatter().string(from: word.nextReviewDate),
                "lastReviewDate": word.lastReviewDate != nil ? ISO8601DateFormatter().string(from: word.lastReviewDate!) : nil
            ])
        }
        
        if !items.isEmpty {
            try await dynamoService.batchWrite(tableName: "TaiwanMandarinSchedule", items: items)
        }
    }
    
    /// Load scheduling data from DynamoDB
    public func loadFromCloud() async throws {
        // Get due reviews from DynamoDB
        let dueReviews = try await dynamoService.getDueReviews(userId: userId)
        
        // Update Core Data with cloud data
        let context = persistentContainer.viewContext
        for review in dueReviews {
            if let wordId = review["wordId"] as? String {
                // Update or create word in Core Data
                updateLocalWord(wordId: wordId, data: review, context: context)
            }
        }
        
        try context.save()
    }
    
    private func updateLocalWord(wordId: String, data: [String: Any], context: NSManagedObjectContext) {
        // Implementation to update Core Data from DynamoDB data
        // This would find or create the word and update its scheduling properties
    }
    
    private func getDeviceId() -> String {
        // Get or create unique device ID
        if let id = UserDefaults.standard.string(forKey: "deviceId") {
            return id
        } else {
            let id = UUID().uuidString
            UserDefaults.standard.set(id, forKey: "deviceId")
            return id
        }
    }
}

// MARK: - Data Models

public struct LearningSession: Codable {
    public let id: String
    public let words: [Word]
    public let duration: Int  // minutes
    public let attentionLevel: Float
    public let sessionType: SessionType
}

public enum SessionType: String, Codable {
    case intensive  // High focus, challenging content
    case balanced   // Mix of review and new
    case light      // Easy review only
}

public struct Word: Codable {
    public let id: String
    public var chinese: String
    public var pinyin: String?
    public var bopomofo: String?
    public var english: String
    public var hskLevel: Int?
    
    // Scheduling properties
    public var easinessFactor: Double = 2.5
    public var repetitionInterval: Int = 1
    public var repetitionCount: Int = 0
    public var nextReviewDate: Date = Date()
    public var lastReviewDate: Date?
    
    // ADHD helpers
    public var personalHint: String?
    public var audioURL: String?
    public var imageURL: String?
    
    init(managedObject: NSManagedObject) {
        // Initialize from Core Data object
        self.id = managedObject.value(forKey: "id") as? String ?? UUID().uuidString
        self.chinese = managedObject.value(forKey: "chinese") as? String ?? ""
        self.pinyin = managedObject.value(forKey: "pinyin") as? String
        self.bopomofo = managedObject.value(forKey: "bopomofo") as? String
        self.english = managedObject.value(forKey: "english") as? String ?? ""
        self.hskLevel = managedObject.value(forKey: "hskLevel") as? Int
        self.easinessFactor = managedObject.value(forKey: "easinessFactor") as? Double ?? 2.5
        self.repetitionInterval = managedObject.value(forKey: "repetitionInterval") as? Int ?? 1
        self.repetitionCount = managedObject.value(forKey: "repetitionCount") as? Int ?? 0
        self.nextReviewDate = managedObject.value(forKey: "nextReviewDate") as? Date ?? Date()
        self.lastReviewDate = managedObject.value(forKey: "lastReviewDate") as? Date
        self.personalHint = managedObject.value(forKey: "personalHint") as? String
        self.audioURL = managedObject.value(forKey: "audioURL") as? String
        self.imageURL = managedObject.value(forKey: "imageURL") as? String
    }
}

public struct LearningEvent: Codable {
    public let wordId: String
    public let correct: Bool
    public let responseTime: TimeInterval
    public let timestamp: Date
}

public struct SchedulingSyncData: Codable {
    public let deviceId: String
    public let words: [Word]
    public let timestamp: Date
}