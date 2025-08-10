// Simplified LLM Service using existing maintained libraries
// Leverages SwiftAnthropic, OpenAI, and LLM.swift for unified access

import Foundation
import SwiftAnthropic
import OpenAI
import LLM

/// Unified LLM service using production-ready libraries
public class SimplifiedLLMService {
    // Service instances
    private let anthropicService: AnthropicService
    private let openAIService: OpenAI
    private var localLLM: LLM?
    
    // Cost optimization
    private let cache = ResponseCache()
    private let costTracker = CostTracker()
    
    public enum Provider {
        case claude
        case gpt4
        case local
        
        var modelId: String {
            switch self {
            case .claude: return "claude-3-5-sonnet-20241022"
            case .gpt4: return "gpt-4o-mini" // Cost-optimized
            case .local: return "llama-3.2" 
            }
        }
    }
    
    public init() {
        // Initialize Anthropic service
        let anthropicAPIKey = ProcessInfo.processInfo.environment["CLAUDE_API_KEY"] ?? ""
        self.anthropicService = AnthropicService(
            configuration: .init(apiKey: anthropicAPIKey)
        )
        
        // Initialize OpenAI service
        let openAIAPIKey = ProcessInfo.processInfo.environment["OPENAI_API_KEY"] ?? ""
        self.openAIService = OpenAI(
            configuration: .init(
                apiKey: openAIAPIKey,
                organizationId: nil,
                timeoutInterval: 60.0
            )
        )
        
        // Local LLM will be initialized on demand
    }
    
    // MARK: - Unified Interface
    
    /// Complete text with automatic provider selection
    public func complete(
        _ prompt: String,
        provider: Provider? = nil
    ) async throws -> String {
        // Check cache first
        let cacheKey = "\(provider?.modelId ?? "auto"):\(prompt.hashValue)"
        if let cached = cache.get(cacheKey) {
            costTracker.recordCacheHit()
            return cached
        }
        
        // Select provider based on prompt if not specified
        let selectedProvider = provider ?? selectProvider(for: prompt)
        
        let response: String
        switch selectedProvider {
        case .claude:
            response = try await completeWithClaude(prompt)
        case .gpt4:
            response = try await completeWithOpenAI(prompt)
        case .local:
            response = try await completeWithLocal(prompt)
        }
        
        // Cache response
        cache.set(cacheKey, value: response)
        
        // Track costs
        costTracker.record(provider: selectedProvider, tokens: response.count)
        
        return response
    }
    
    /// Stream completion with token callback
    public func streamComplete(
        _ prompt: String,
        provider: Provider? = nil,
        onToken: @escaping (String) -> Void
    ) async throws {
        let selectedProvider = provider ?? selectProvider(for: prompt)
        
        switch selectedProvider {
        case .claude:
            try await streamWithClaude(prompt, onToken: onToken)
        case .gpt4:
            try await streamWithOpenAI(prompt, onToken: onToken)
        case .local:
            try await streamWithLocal(prompt, onToken: onToken)
        }
    }
    
    // MARK: - Taiwan Mandarin Specific
    
    /// Apply Taiwan accent rules using LLM
    public func applyTaiwanAccent(_ text: String) async throws -> String {
        let prompt = """
        Convert to Taiwan Mandarin pronunciation:
        - Replace zh/ch/sh with z/c/s sounds
        - Remove erhua (儿化音)
        - Use Taiwan vocabulary
        
        Text: \(text)
        
        Return only the adjusted text.
        """
        
        return try await complete(prompt, provider: .claude)
    }
    
    /// Convert to Bopomofo notation
    public func toBopomofo(_ text: String) async throws -> String {
        let prompt = """
        Convert to Bopomofo (Zhuyin):
        \(text)
        
        Return only Bopomofo with tone marks.
        """
        
        return try await complete(prompt, provider: .gpt4)
    }
    
    // MARK: - Provider Implementations
    
    private func completeWithClaude(_ prompt: String) async throws -> String {
        let messages = [
            Message(
                role: .user,
                content: [.text(prompt)]
            )
        ]
        
        let parameters = MessageParameter(
            model: .claude_3_5_Sonnet,
            messages: messages,
            maxTokens: 1000,
            temperature: 0.7
        )
        
        let response = try await anthropicService.createMessage(parameters)
        
        return response.content.text?.value ?? ""
    }
    
    private func completeWithOpenAI(_ prompt: String) async throws -> String {
        let query = ChatQuery(
            messages: [.user(.init(content: .string(prompt)))],
            model: .gpt4_o_mini,
            maxTokens: 1000,
            temperature: 0.7
        )
        
        let response = try await openAIService.chats(query: query)
        
        return response.choices.first?.message.content?.string ?? ""
    }
    
    private func completeWithLocal(_ prompt: String) async throws -> String {
        // Initialize local LLM if needed
        if localLLM == nil {
            localLLM = try await LLM.create(
                .llama3_2_3B,
                config: .init(
                    context: 2048,
                    temperature: 0.7
                )
            )
        }
        
        guard let llm = localLLM else {
            throw LLMError.localModelUnavailable
        }
        
        let response = try await llm.respond(to: prompt)
        return response
    }
    
    // MARK: - Streaming Implementations
    
    private func streamWithClaude(
        _ prompt: String,
        onToken: @escaping (String) -> Void
    ) async throws {
        let messages = [
            Message(
                role: .user,
                content: [.text(prompt)]
            )
        ]
        
        let parameters = MessageParameter(
            model: .claude_3_5_Sonnet,
            messages: messages,
            maxTokens: 1000,
            stream: true
        )
        
        let stream = try await anthropicService.streamMessage(parameters)
        
        for try await event in stream {
            if case .delta(let delta) = event.type,
               let text = delta.delta?.text {
                onToken(text)
            }
        }
    }
    
    private func streamWithOpenAI(
        _ prompt: String,
        onToken: @escaping (String) -> Void
    ) async throws {
        let query = ChatQuery(
            messages: [.user(.init(content: .string(prompt)))],
            model: .gpt4_o_mini
        )
        
        let stream = try await openAIService.chatsStream(query: query)
        
        for try await result in stream {
            if let content = result.choices.first?.delta.content {
                onToken(content)
            }
        }
    }
    
    private func streamWithLocal(
        _ prompt: String,
        onToken: @escaping (String) -> Void
    ) async throws {
        guard let llm = localLLM else {
            throw LLMError.localModelUnavailable
        }
        
        let stream = try await llm.stream(prompt)
        
        for try await token in stream {
            onToken(token)
        }
    }
    
    // MARK: - Provider Selection
    
    private func selectProvider(for prompt: String) -> Provider {
        let wordCount = prompt.split(separator: " ").count
        
        // Use local for simple/short prompts
        if wordCount < 20 {
            return .local
        }
        
        // Use GPT-4 for code/technical
        if prompt.contains("code") || prompt.contains("Swift") {
            return .gpt4
        }
        
        // Use Claude for complex reasoning
        return .claude
    }
}

// MARK: - Supporting Types

class ResponseCache {
    private var cache: [String: String] = [:]
    private let maxSize = 100
    
    func get(_ key: String) -> String? {
        cache[key]
    }
    
    func set(_ key: String, value: String) {
        if cache.count >= maxSize {
            cache.removeValue(forKey: cache.keys.first!)
        }
        cache[key] = value
    }
}

class CostTracker {
    private var totalTokens = 0
    private var cacheHits = 0
    private var providerUsage: [SimplifiedLLMService.Provider: Int] = [:]
    
    func record(provider: SimplifiedLLMService.Provider, tokens: Int) {
        totalTokens += tokens
        providerUsage[provider, default: 0] += 1
    }
    
    func recordCacheHit() {
        cacheHits += 1
    }
    
    var estimatedCost: Double {
        // Rough estimates per 1M tokens
        let claudeCost = Double(providerUsage[.claude, default: 0]) * 3.0 / 1000
        let gpt4Cost = Double(providerUsage[.gpt4, default: 0]) * 0.15 / 1000
        let localCost = 0.0
        
        return claudeCost + gpt4Cost + localCost
    }
}

enum LLMError: Error {
    case localModelUnavailable
    case invalidResponse
}