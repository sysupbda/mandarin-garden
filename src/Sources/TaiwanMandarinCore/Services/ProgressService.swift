// Unified Progress Service - All progress through NATS
// Single source of truth for all learning progress data

import Foundation

/// Centralized progress service using NATS as the indirection layer
/// All services write to and read from NATS streams for progress tracking
public class ProgressService {
    private let natsService = NATSService()
    private var progressCache: ProgressState = ProgressState()
    private var subscribers: [String: (ProgressState) -> Void] = [:]
    
    public init() {
        Task {
            await setupProgressSubscriptions()
        }
    }
    
    // MARK: - Progress State Management
    
    /// Get current progress state from NATS
    public func getCurrentProgress() async throws -> ProgressState {
        // Read from NATS streams
        let events = try await fetchProgressEvents()
        
        // Rebuild state from events (Event Sourcing pattern)
        let state = rebuildStateFromEvents(events)
        
        // Update cache
        progressCache = state
        
        return state
    }
    
    /// Subscribe to real-time progress updates
    public func subscribeToProgress(
        id: String,
        handler: @escaping (ProgressState) -> Void
    ) async {
        subscribers[id] = handler
        
        // Subscribe to NATS subjects
        await natsService.subscribe("progress.>") { [weak self] data in
            guard let self = self else { return }
            
            // Parse event and update state
            if let event = try? JSONDecoder().decode(ProgressEvent.self, from: data) {
                await self.handleProgressEvent(event)
            }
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
        let event = WordProgressEvent(
            wordId: word.id,
            word: word.chinese,
            correct: correct,
            accuracy: accuracy,
            responseTime: responseTime,
            timestamp: Date()
        )
        
        try await natsService.publish("progress.word.completed", data: event)
    }
    
    /// Record pronunciation progress
    public func recordPronunciationProgress(
        word: String,
        accuracy: Float,
        toneAccuracy: Float,
        fluency: Float
    ) async throws {
        let event = PronunciationProgressEvent(
            word: word,
            accuracy: accuracy,
            toneAccuracy: toneAccuracy,
            fluency: fluency,
            timestamp: Date()
        )
        
        try await natsService.publish("progress.pronunciation", data: event)
    }
    
    /// Record game progress
    public func recordGameProgress(
        gameType: String,
        score: Int,
        wordsCollected: Int,
        accuracy: Float
    ) async throws {
        let event = GameProgressEvent(
            gameType: gameType,
            score: score,
            wordsCollected: wordsCollected,
            averageAccuracy: accuracy,
            timestamp: Date()
        )
        
        try await natsService.publish("progress.game.completed", data: event)
    }
    
    /// Record session completion
    public func recordSessionCompletion(
        duration: TimeInterval,
        wordsStudied: Int,
        averageAccuracy: Float
    ) async throws {
        let event = SessionProgressEvent(
            duration: duration,
            wordsStudied: wordsStudied,
            averageAccuracy: averageAccuracy,
            timestamp: Date()
        )
        
        try await natsService.publish("progress.session.completed", data: event)
    }
    
    /// Record achievement unlock
    public func recordAchievement(_ achievement: Achievement) async throws {
        try await natsService.publish("progress.achievement.unlocked", data: achievement)
    }
    
    // MARK: - Event Consumption (Read Path)
    
    private func setupProgressSubscriptions() async {
        // Subscribe to all progress events
        let subjects = [
            "progress.word.>",
            "progress.pronunciation.>",
            "progress.game.>",
            "progress.session.>",
            "progress.achievement.>"
        ]
        
        for subject in subjects {
            await natsService.subscribe(subject) { [weak self] data in
                await self?.processProgressData(data)
            }
        }
    }
    
    private func processProgressData(_ data: Data) async {
        // Update local cache from NATS events
        if let event = try? JSONDecoder().decode(ProgressEvent.self, from: data) {
            await handleProgressEvent(event)
        }
    }
    
    private func handleProgressEvent(_ event: ProgressEvent) async {
        // Update cached state
        switch event.type {
        case .word:
            progressCache.totalWords += 1
            if event.correct {
                progressCache.correctWords += 1
            }
            
        case .pronunciation:
            progressCache.pronunciationAttempts += 1
            progressCache.averagePronunciationAccuracy = 
                (progressCache.averagePronunciationAccuracy * Float(progressCache.pronunciationAttempts - 1) + event.accuracy) 
                / Float(progressCache.pronunciationAttempts)
            
            if event.accuracy >= 95 {
                progressCache.perfectPronunciations += 1
            }
            
        case .game:
            progressCache.gamesPlayed += 1
            progressCache.totalGameScore += event.score ?? 0
            
        case .session:
            progressCache.totalSessions += 1
            progressCache.totalStudyTime += event.duration ?? 0
            
        case .achievement:
            progressCache.achievements.append(event.achievementId ?? "")
        }
        
        // Calculate derived metrics
        updateDerivedMetrics()
        
        // Notify subscribers
        notifySubscribers()
    }
    
    private func fetchProgressEvents() async throws -> [ProgressEvent] {
        // Fetch historical events from NATS JetStream
        // This would query the LEARNING_PROGRESS stream
        
        // Simplified for now - in production would use NATS JetStream consumer
        return []
    }
    
    private func rebuildStateFromEvents(_ events: [ProgressEvent]) -> ProgressState {
        var state = ProgressState()
        
        for event in events {
            // Apply each event to rebuild state
            switch event.type {
            case .word:
                state.totalWords += 1
                if event.correct {
                    state.correctWords += 1
                }
            case .pronunciation:
                state.pronunciationAttempts += 1
            case .game:
                state.gamesPlayed += 1
            case .session:
                state.totalSessions += 1
            case .achievement:
                state.achievements.append(event.achievementId ?? "")
            }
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
    
    // MARK: - Query Methods (All from NATS)
    
    /// Get learning statistics for a specific time period
    public func getStatistics(from startDate: Date, to endDate: Date) async throws -> Statistics {
        // Query NATS JetStream with time filter
        let events = try await queryNATSStream(
            stream: "LEARNING_PROGRESS",
            startTime: startDate,
            endTime: endDate
        )
        
        return calculateStatistics(from: events)
    }
    
    /// Get word-specific progress
    public func getWordProgress(wordId: String) async throws -> WordProgress? {
        // Query NATS for specific word events
        let events = try await queryNATSStream(
            stream: "LEARNING_PROGRESS",
            subject: "progress.word.\(wordId)"
        )
        
        return buildWordProgress(from: events)
    }
    
    /// Get leaderboard data (if multiplayer)
    public func getLeaderboard() async throws -> [LeaderboardEntry] {
        // Query aggregated progress from all users via NATS
        // This would require a separate NATS subject for leaderboard data
        return []
    }
    
    private func queryNATSStream(
        stream: String,
        subject: String? = nil,
        startTime: Date? = nil,
        endTime: Date? = nil
    ) async throws -> [ProgressEvent] {
        // In production, this would use NATS JetStream consumer API
        // to query historical messages with filters
        return []
    }
    
    private func calculateStatistics(from events: [ProgressEvent]) -> Statistics {
        Statistics(
            totalWords: events.filter { $0.type == .word }.count,
            averageAccuracy: events.compactMap { $0.accuracy }.reduce(0, +) / Float(events.count),
            totalTime: events.compactMap { $0.duration }.reduce(0, +)
        )
    }
    
    private func buildWordProgress(from events: [ProgressEvent]) -> WordProgress? {
        guard !events.isEmpty else { return nil }
        
        let attempts = events.count
        let successes = events.filter { $0.correct }.count
        let averageTime = events.compactMap { $0.responseTime }.reduce(0, +) / Double(attempts)
        
        return WordProgress(
            attempts: attempts,
            successes: successes,
            averageResponseTime: averageTime,
            lastSeen: events.last?.timestamp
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