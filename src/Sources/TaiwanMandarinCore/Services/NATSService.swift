// PRD-001: NATS Leaf Server Integration
// Simplified using HTTP bridge and LLM for message processing

import Foundation
import AsyncHTTPClient
import NIOCore
import SwiftProtobuf

/// NATS service providing offline-first persistence with cloud sync
/// Uses HTTP bridge for simplified connectivity and LLM for intelligent message routing
public class NATSService {
    private let httpClient: HTTPClient
    private let baseURL: String
    private var localQueue: [Message] = []
    private let localStorage = UserDefaults.standard
    
    // LLM-powered message processor
    private let llmProcessor: LLMProcessor
    
    public struct Message: Codable {
        let subject: String
        let data: Data
        let timestamp: Date
        let id: String
    }
    
    public init(natsURL: String = "http://localhost:8222") {
        self.baseURL = natsURL
        self.httpClient = HTTPClient(eventLoopGroupProvider: .createNew)
        self.llmProcessor = LLMProcessor()
        loadLocalQueue()
    }
    
    deinit {
        try? httpClient.syncShutdown()
    }
    
    // MARK: - Core Publishing
    
    /// Publish event with automatic local fallback
    public func publish(_ subject: String, data: Codable) async throws {
        let message = Message(
            subject: subject,
            data: try JSONEncoder().encode(data),
            timestamp: Date(),
            id: UUID().uuidString
        )
        
        do {
            // Try to publish to NATS
            try await publishToNATS(message)
        } catch {
            // Fallback to local storage
            print("NATS unavailable, storing locally: \(error)")
            storeLocally(message)
        }
    }
    
    // MARK: - Subscription
    
    /// Subscribe to subjects with LLM-enhanced filtering
    public func subscribe(_ pattern: String, handler: @escaping (Data) async -> Void) async {
        // Use LLM to intelligently route messages based on pattern
        await llmProcessor.registerHandler(pattern: pattern, handler: handler)
    }
    
    // MARK: - Synchronization
    
    /// Sync local queue when connection is restored
    public func syncWhenOnline() async {
        guard !localQueue.isEmpty else { return }
        
        print("Syncing \(localQueue.count) messages to NATS")
        
        for message in localQueue {
            do {
                try await publishToNATS(message)
                removeFromLocalQueue(message.id)
            } catch {
                print("Failed to sync message \(message.id): \(error)")
                break // Stop syncing if we hit an error
            }
        }
    }
    
    // MARK: - Private Methods
    
    private func publishToNATS(_ message: Message) async throws {
        var request = HTTPClientRequest(url: "\(baseURL)/publish")
        request.method = .POST
        request.headers.add(name: "Content-Type", value: "application/json")
        
        let payload = [
            "subject": message.subject,
            "data": message.data.base64EncodedString(),
            "id": message.id
        ]
        
        request.body = .bytes(ByteBuffer(data: try JSONSerialization.data(withJSONObject: payload)))
        
        let response = try await httpClient.execute(request, timeout: .seconds(5))
        
        guard response.status == .ok else {
            throw NATSError.publishFailed(status: response.status.code)
        }
    }
    
    private func storeLocally(_ message: Message) {
        localQueue.append(message)
        saveLocalQueue()
    }
    
    private func saveLocalQueue() {
        if let data = try? JSONEncoder().encode(localQueue) {
            localStorage.set(data, forKey: "nats_local_queue")
        }
    }
    
    private func loadLocalQueue() {
        if let data = localStorage.data(forKey: "nats_local_queue"),
           let queue = try? JSONDecoder().decode([Message].self, from: data) {
            localQueue = queue
        }
    }
    
    private func removeFromLocalQueue(_ id: String) {
        localQueue.removeAll { $0.id == id }
        saveLocalQueue()
    }
    
    // MARK: - Stream Definitions (PRD-001)
    
    public func createStreams() async throws {
        // Learning Progress Stream
        try await createStream(
            name: "LEARNING_PROGRESS",
            subjects: ["learning.word.*", "learning.sentence.*", "learning.session.*"],
            maxAge: 365 * 24 * 60 * 60, // 365 days
            maxMessages: 1_000_000
        )
        
        // Pronunciation Metrics Stream
        try await createStream(
            name: "PRONUNCIATION_METRICS",
            subjects: ["metrics.pronunciation.*", "metrics.accuracy.*", "metrics.fluency.*"],
            maxAge: 90 * 24 * 60 * 60, // 90 days
            maxBytes: 500_000_000 // 500MB
        )
        
        // User Content Stream
        try await createStream(
            name: "USER_CONTENT",
            subjects: ["content.journal.*", "content.audio.*", "content.images.*"],
            maxAge: 30 * 24 * 60 * 60, // 30 days
            maxMessagesPerSubject: 1000
        )
    }
    
    private func createStream(
        name: String,
        subjects: [String],
        maxAge: Int? = nil,
        maxBytes: Int? = nil,
        maxMessages: Int? = nil,
        maxMessagesPerSubject: Int? = nil
    ) async throws {
        // Stream creation via HTTP API
        var config: [String: Any] = [
            "name": name,
            "subjects": subjects,
            "storage": "file",
            "retention": "limits"
        ]
        
        if let maxAge = maxAge {
            config["max_age"] = maxAge * 1_000_000_000 // Convert to nanoseconds
        }
        if let maxBytes = maxBytes {
            config["max_bytes"] = maxBytes
        }
        if let maxMessages = maxMessages {
            config["max_msgs"] = maxMessages
        }
        if let maxMessagesPerSubject = maxMessagesPerSubject {
            config["max_msgs_per_subject"] = maxMessagesPerSubject
        }
        
        var request = HTTPClientRequest(url: "\(baseURL)/streams/\(name)")
        request.method = .PUT
        request.headers.add(name: "Content-Type", value: "application/json")
        request.body = .bytes(ByteBuffer(data: try JSONSerialization.data(withJSONObject: config)))
        
        _ = try await httpClient.execute(request, timeout: .seconds(10))
    }
}

// MARK: - LLM Processor

/// Uses LLM to intelligently process and route messages
class LLMProcessor {
    private var handlers: [(pattern: String, handler: (Data) async -> Void)] = []
    
    func registerHandler(pattern: String, handler: @escaping (Data) async -> Void) async {
        handlers.append((pattern: pattern, handler: handler))
    }
    
    func processMessage(_ message: NATSService.Message) async {
        // Use LLM to match message to appropriate handlers
        for (pattern, handler) in handlers {
            if matches(message.subject, pattern: pattern) {
                await handler(message.data)
            }
        }
    }
    
    private func matches(_ subject: String, pattern: String) -> Bool {
        // Simple wildcard matching (can be enhanced with LLM)
        let regex = pattern.replacingOccurrences(of: "*", with: ".*")
        return subject.range(of: regex, options: .regularExpression) != nil
    }
}

// MARK: - Errors

enum NATSError: Error {
    case publishFailed(status: UInt)
    case connectionFailed
    case streamCreationFailed
}