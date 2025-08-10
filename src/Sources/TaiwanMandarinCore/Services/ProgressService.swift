// Unified Progress Service - All progress through DynamoDB
// Single source of truth for all learning progress data

import Foundation

/// Centralized progress service using DynamoDB for cloud persistence
/// All services write to and read from DynamoDB for progress tracking
public class ProgressService {
    private let dynamoService = DynamoDBService()
    private var progressCache: ProgressState = ProgressState()
    private var subscribers: [String: (ProgressState) -> Void] = [:]
    private var userId: String = ""
    
    public init(userId: String = "") {
        self.userId = userId
        Task {
            await loadProgressFromCloud()
        }
    }
    
    public func setUserId(_ userId: String) {
        self.userId = userId
        Task {
            await loadProgressFromCloud()
        }
    }
    
    // MARK: - Progress State Management
    
    /// Get current progress state from DynamoDB
    public func getCurrentProgress() async throws -> ProgressState {
        // Read from DynamoDB
        let progressData = try await dynamoService.getProgress(userId: userId)
        
        // Rebuild state from DynamoDB data
        let state = rebuildStateFromData(progressData)
        
        // Update cache
        progressCache = state
        
        return state
    }
    
    /// Subscribe to progress updates (polling-based for DynamoDB)
    public func subscribeToProgress(
        id: String,
        handler: @escaping (ProgressState) -> Void
    ) {
        subscribers[id] = handler
        
        // Start periodic polling for updates
        Task {
            await startProgressPolling()
        }
    }
    
    private func startProgressPolling() async {
        // Poll every 5 seconds for updates
        while true {
            try? await Task.sleep(nanoseconds: 5_000_000_000)
            _ = try? await getCurrentProgress()
            notifySubscribers()
        }
    }
    
    // MARK: - Event Publishing (Write Path)
    
    /// Record word learning progress
    public func recordWordProgress(
        word: Word,
        correct: Bool,
        accuracy: Float,
        responseTime: TimeInterval
    ) async throws {
        // Update progress in DynamoDB
        try await dynamoService.updateProgress(
            userId: userId,
            wordId: word.id,
            pronunciationScore: Double(accuracy),
            attempts: 1,
            remembered: correct
        )
        
        // Record learning event
        try await dynamoService.recordLearningEvent(
            userId: userId,
            eventType: "word_progress",
            data: [
                "wordId": word.id,
                "word": word.chinese,
                "correct": correct,
                "accuracy": accuracy,
                "responseTime": responseTime
            ]
        )
        
        // Update local cache
        progressCache.totalWords += 1
        if correct {
            progressCache.correctWords += 1
        }
        notifySubscribers()
    }
    
    /// Record pronunciation progress
    public func recordPronunciationProgress(
        word: String,
        accuracy: Float,
        toneAccuracy: Float,
        fluency: Float
    ) async throws {
        // Record learning event in DynamoDB
        try await dynamoService.recordLearningEvent(
            userId: userId,
            eventType: "pronunciation_progress",
            data: [
                "word": word,
                "accuracy": accuracy,
                "toneAccuracy": toneAccuracy,
                "fluency": fluency
            ]
        )
        
        // Update local cache
        progressCache.pronunciationAttempts += 1
        progressCache.averagePronunciationAccuracy = 
            (progressCache.averagePronunciationAccuracy * Float(progressCache.pronunciationAttempts - 1) + accuracy) 
            / Float(progressCache.pronunciationAttempts)
        
        if accuracy >= 95 {
            progressCache.perfectPronunciations += 1
        }
        
        notifySubscribers()
    }
    
    /// Record game progress
    public func recordGameProgress(
        gameType: String,
        score: Int,
        wordsCollected: Int,
        accuracy: Float
    ) async throws {
        // Save game score to DynamoDB
        try await dynamoService.saveGameScore(
            userId: userId,
            gameType: gameType,
            score: score,
            accuracy: Double(accuracy),
            duration: 0
        )
        
        // Record learning event
        try await dynamoService.recordLearningEvent(
            userId: userId,
            eventType: "game_completed",
            data: [
                "gameType": gameType,
                "score": score,
                "wordsCollected": wordsCollected,
                "accuracy": accuracy
            ]
        )
        
        // Update local cache
        progressCache.gamesPlayed += 1
        progressCache.totalGameScore += score
        notifySubscribers()
    }
    
    /// Record session completion
    public func recordSessionCompletion(
        duration: TimeInterval,
        wordsStudied: Int,
        averageAccuracy: Float
    ) async throws {
        // Record learning event in DynamoDB
        try await dynamoService.recordLearningEvent(
            userId: userId,
            eventType: "session_completed",
            data: [
                "duration": duration,
                "wordsStudied": wordsStudied,
                "averageAccuracy": averageAccuracy
            ]
        )
        
        // Update local cache
        progressCache.totalSessions += 1
        progressCache.totalStudyTime += duration
        notifySubscribers()
    }
    
    /// Record achievement unlock
    public func recordAchievement(_ achievement: Achievement) async throws {
        // Record achievement in DynamoDB
        try await dynamoService.recordLearningEvent(
            userId: userId,
            eventType: "achievement_unlocked",
            data: [
                "achievementId": achievement.id,
                "name": achievement.name,
                "description": achievement.description
            ]
        )
        
        // Update local cache
        progressCache.achievements.append(achievement.id)
        notifySubscribers()
    }
    
    // MARK: - Data Loading
    
    private func loadProgressFromCloud() async {
        guard !userId.isEmpty else { return }
        
        do {
            // Load progress data from DynamoDB
            progressCache = try await getCurrentProgress()
            
            // Load recent events
            let events = try await dynamoService.queryLearningEvents(
                userId: userId,
                limit: 100
            )
            
            // Process events to update cache
            for event in events {
                processEvent(event)
            }
            
            notifySubscribers()
        } catch {
            print("Failed to load progress: \(error)")
        }
    }
    
    private func processEvent(_ eventData: [String: Any]) {
        guard let eventType = eventData["eventType"] as? String else { return }
        
        switch eventType {
        case "word_progress":
            if let correct = eventData["correct"] as? Bool {
                progressCache.totalWords += 1
                if correct {
                    progressCache.correctWords += 1
                }
            }
        case "pronunciation_progress":
            progressCache.pronunciationAttempts += 1
        case "game_completed":
            progressCache.gamesPlayed += 1
        case "session_completed":
            progressCache.totalSessions += 1
        case "achievement_unlocked":
            if let achievementId = eventData["achievementId"] as? String {
                progressCache.achievements.append(achievementId)
            }
        default:
            break
        }
    }
    
    private func rebuildStateFromData(_ progressData: [[String: Any]]) -> ProgressState {
        var state = ProgressState()
        
        // Aggregate progress data from DynamoDB
        for item in progressData {
            if let wordId = item["SK"] as? String,
               wordId.starts(with: "WORD#") {
                state.totalWords += 1
                if let remembered = item["remembered"] as? Bool, remembered {
                    state.correctWords += 1
                }
                if let score = item["pronunciationScore"] as? Double {
                    state.averagePronunciationAccuracy += Float(score)
                }
            }
        }
        
        // Calculate averages
        if state.totalWords > 0 {
            state.averagePronunciationAccuracy /= Float(state.totalWords)
        }
        
        return state
    }
    
    private func updateDerivedMetrics() {
        // Update overall progress
        let wordProgress = Float(progressCache.correctWords) / Float(max(progressCache.totalWords, 1))
        let pronunciationProgress = progressCache.averagePronunciationAccuracy / 100.0
        let gameProgress = Float(progressCache.totalGameScore) / Float(max(progressCache.gamesPlayed * 1000, 1))
        
        progressCache.overallProgress = (wordProgress + pronunciationProgress + gameProgress) / 3.0
        
        // Update streak
        if progressCache.lastActivityDate?.isToday == true {
            // Streak continues
        } else if progressCache.lastActivityDate?.isYesterday == true {
            progressCache.currentStreak += 1
        } else {
            progressCache.currentStreak = 1
        }
        
        progressCache.lastActivityDate = Date()
        
        // Check for achievements
        checkAchievements()
    }
    
    private func checkAchievements() {
        // Check various achievement conditions
        if progressCache.currentStreak >= 7 && !progressCache.achievements.contains("week_streak") {
            Task {
                try? await recordAchievement(Achievement(
                    id: "week_streak",
                    name: "Week Warrior",
                    description: "7 day streak!"
                ))
            }
        }
        
        if progressCache.perfectPronunciations >= 100 && !progressCache.achievements.contains("perfect_100") {
            Task {
                try? await recordAchievement(Achievement(
                    id: "perfect_100",
                    name: "Perfect Speaker",
                    description: "100 perfect pronunciations!"
                ))
            }
        }
    }
    
    private func notifySubscribers() {
        for (_, handler) in subscribers {
            handler(progressCache)
        }
    }
    
    // MARK: - Query Methods (All from DynamoDB)
    
    /// Get learning statistics for a specific time period
    public func getStatistics(from startDate: Date, to endDate: Date) async throws -> Statistics {
        // Query DynamoDB with time filter
        let events = try await dynamoService.queryLearningEvents(
            userId: userId,
            startTime: startDate,
            endTime: endDate
        )
        
        return calculateStatistics(from: events)
    }
    
    /// Get word-specific progress
    public func getWordProgress(wordId: String) async throws -> WordProgress? {
        // Query DynamoDB for specific word progress
        let progressData = try await dynamoService.getProgress(userId: userId)
        
        for item in progressData {
            if let sk = item["SK"] as? String,
               sk == "WORD#\(wordId)" {
                return WordProgress(
                    attempts: item["attempts"] as? Int ?? 0,
                    successes: (item["remembered"] as? Bool ?? false) ? 1 : 0,
                    averageResponseTime: 0,
                    lastSeen: nil
                )
            }
        }
        
        return nil
    }
    
    /// Get leaderboard data
    public func getLeaderboard() async throws -> [LeaderboardEntry] {
        // Would require a global secondary index on DynamoDB
        // For now, return empty
        return []
    }
    
    private func calculateStatistics(from events: [[String: Any]]) -> Statistics {
        var totalWords = 0
        var totalAccuracy: Float = 0
        var totalTime: TimeInterval = 0
        
        for event in events {
            if let eventType = event["eventType"] as? String {
                if eventType == "word_progress" {
                    totalWords += 1
                    if let accuracy = event["accuracy"] as? Float {
                        totalAccuracy += accuracy
                    }
                }
                if eventType == "session_completed",
                   let duration = event["duration"] as? TimeInterval {
                    totalTime += duration
                }
            }
        }
        
        let averageAccuracy = totalWords > 0 ? totalAccuracy / Float(totalWords) : 0
        
        return Statistics(
            totalWords: totalWords,
            averageAccuracy: averageAccuracy,
            totalTime: totalTime
        )
    }
}

// MARK: - Data Models

public struct ProgressState: Codable {
    // Word learning
    public var totalWords: Int = 0
    public var correctWords: Int = 0
    
    // Pronunciation
    public var pronunciationAttempts: Int = 0
    public var perfectPronunciations: Int = 0
    public var averagePronunciationAccuracy: Float = 0
    
    // Games
    public var gamesPlayed: Int = 0
    public var totalGameScore: Int = 0
    
    // Sessions
    public var totalSessions: Int = 0
    public var totalStudyTime: TimeInterval = 0
    
    // Streaks and achievements
    public var currentStreak: Int = 0
    public var longestStreak: Int = 0
    public var achievements: [String] = []
    
    // Derived metrics
    public var overallProgress: Float = 0
    public var lastActivityDate: Date?
}

struct ProgressEvent: Codable {
    let type: EventType
    let timestamp: Date
    
    // Event-specific data
    let wordId: String?
    let word: String?
    let correct: Bool
    let accuracy: Float
    let toneAccuracy: Float?
    let fluency: Float?
    let responseTime: TimeInterval?
    let duration: TimeInterval?
    let score: Int?
    let achievementId: String?
    
    enum EventType: String, Codable {
        case word
        case pronunciation
        case game
        case session
        case achievement
    }
}

struct WordProgressEvent: Codable {
    let wordId: String
    let word: String
    let correct: Bool
    let accuracy: Float
    let responseTime: TimeInterval
    let timestamp: Date
}

struct PronunciationProgressEvent: Codable {
    let word: String
    let accuracy: Float
    let toneAccuracy: Float
    let fluency: Float
    let timestamp: Date
}

struct GameProgressEvent: Codable {
    let gameType: String
    let score: Int
    let wordsCollected: Int
    let averageAccuracy: Float
    let timestamp: Date
}

struct SessionProgressEvent: Codable {
    let duration: TimeInterval
    let wordsStudied: Int
    let averageAccuracy: Float
    let timestamp: Date
}

public struct Achievement: Codable {
    public let id: String
    public let name: String
    public let description: String
    public let unlockedAt: Date = Date()
}

public struct Statistics: Codable {
    public let totalWords: Int
    public let averageAccuracy: Float
    public let totalTime: TimeInterval
}

public struct WordProgress: Codable {
    public let attempts: Int
    public let successes: Int
    public let averageResponseTime: TimeInterval
    public let lastSeen: Date?
}

public struct LeaderboardEntry: Codable {
    public let userId: String
    public let score: Int
    public let level: Int
    public let streak: Int
}

// MARK: - Date Extensions

extension Date {
    var isToday: Bool {
        Calendar.current.isDateInToday(self)
    }
    
    var isYesterday: Bool {
        Calendar.current.isDateInYesterday(self)
    }
}