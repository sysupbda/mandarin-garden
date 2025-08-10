// PRD-002: Taiwan Mandarin Audio Service
// Uses LLM APIs for text-to-speech with Taiwan accent rules

import Foundation
import AVFoundation

/// Audio service for Taiwan Mandarin pronunciation
/// Leverages LLM APIs for intelligent TTS generation with Taiwan-specific accent rules
public class AudioService: NSObject {
    private let synthesizer = AVSpeechSynthesizer()
    private let llmClient: LLMClient
    private let audioEngine = AVAudioEngine()
    private let playerNode = AVAudioPlayerNode()
    
    // Taiwan accent transformation rules (PRD-002)
    private let taiwanRules = [
        "zh": "z",   // 知 → zi
        "ch": "c",   // 吃 → ci
        "sh": "s",   // 是 → si
        "儿": "",     // Remove erhua
    ]
    
    public override init() {
        self.llmClient = LLMClient()
        super.init()
        setupAudioEngine()
        synthesizer.delegate = self
    }
    
    // MARK: - Public Methods
    
    /// Generate and play Taiwan-accented speech
    public func speak(_ text: String, rate: Float = 0.5) async throws {
        // Apply Taiwan accent rules via LLM
        let taiwanText = await applyTaiwanAccent(text)
        
        // Use native TTS as primary method
        let utterance = AVSpeechUtterance(string: taiwanText)
        utterance.voice = AVSpeechSynthesisVoice(language: "zh-TW")
        utterance.rate = rate
        utterance.pitchMultiplier = 1.0
        utterance.volume = 1.0
        
        // Add pre/post utterance delay for clarity
        utterance.preUtteranceDelay = 0.1
        utterance.postUtteranceDelay = 0.2
        
        synthesizer.speak(utterance)
    }
    
    /// Generate audio file for offline use
    public func generateAudioFile(_ text: String) async throws -> URL {
        let taiwanText = await applyTaiwanAccent(text)
        
        // Use LLM API for high-quality TTS generation
        let audioData = try await llmClient.generateTTS(
            text: taiwanText,
            voice: "taiwan-female",
            speed: 0.9
        )
        
        // Save to temporary file
        let tempURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(UUID().uuidString).m4a")
        
        try audioData.write(to: tempURL)
        
        return tempURL
    }
    
    /// Play pronunciation with visual feedback timing
    public func playWithFeedback(_ text: String) async throws -> [TimingMarker] {
        let taiwanText = await applyTaiwanAccent(text)
        
        // Get timing information from LLM
        let timingInfo = try await llmClient.getPronunciationTiming(taiwanText)
        
        // Play audio
        try await speak(taiwanText)
        
        return timingInfo.markers
    }
    
    // MARK: - Taiwan Accent Processing
    
    private func applyTaiwanAccent(_ text: String) async -> String {
        // Use LLM to intelligently apply Taiwan accent rules
        let prompt = """
        Convert the following Mandarin text to Taiwan pronunciation:
        1. Replace zh/ch/sh with z/c/s sounds
        2. Remove or minimize erhua (儿化音)
        3. Use Taiwan-specific vocabulary
        4. Apply neutral tone patterns common in Taiwan
        
        Text: \(text)
        
        Return only the phonetically adjusted text for Taiwan accent.
        """
        
        do {
            let response = try await llmClient.processText(prompt)
            return response.isEmpty ? text : response
        } catch {
            // Fallback to simple rule application
            return applySimpleRules(text)
        }
    }
    
    private func applySimpleRules(_ text: String) -> String {
        var result = text
        for (pattern, replacement) in taiwanRules {
            result = result.replacingOccurrences(of: pattern, with: replacement)
        }
        return result
    }
    
    // MARK: - Audio Engine Setup
    
    private func setupAudioEngine() {
        audioEngine.attach(playerNode)
        audioEngine.connect(playerNode, to: audioEngine.mainMixerNode, format: nil)
        
        do {
            try audioEngine.start()
        } catch {
            print("Failed to start audio engine: \(error)")
        }
    }
    
    // MARK: - Bopomofo Support
    
    /// Convert text to Bopomofo notation
    public func toBopomofo(_ text: String) async throws -> String {
        let prompt = """
        Convert the following Chinese text to Bopomofo (Zhuyin) notation:
        \(text)
        
        Return only the Bopomofo notation with tone marks.
        """
        
        return try await llmClient.processText(prompt)
    }
    
    /// Get pronunciation guide with Bopomofo and Pinyin
    public func getPronunciationGuide(_ text: String) async throws -> PronunciationGuide {
        let prompt = """
        Provide pronunciation guide for: \(text)
        
        Return JSON with:
        - original: original text
        - bopomofo: Bopomofo notation
        - pinyin: Pinyin with tone marks
        - taiwanPinyin: Taiwan-specific pronunciation
        - audioHints: pronunciation tips
        """
        
        let response = try await llmClient.processText(prompt)
        let data = response.data(using: .utf8) ?? Data()
        return try JSONDecoder().decode(PronunciationGuide.self, from: data)
    }
}

// MARK: - AVSpeechSynthesizerDelegate

extension AudioService: AVSpeechSynthesizerDelegate {
    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
        print("Started speaking: \(utterance.speechString)")
    }
    
    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        print("Finished speaking: \(utterance.speechString)")
    }
}

// MARK: - Supporting Types

public struct TimingMarker {
    public let word: String
    public let startTime: TimeInterval
    public let duration: TimeInterval
}

public struct PronunciationGuide: Codable {
    public let original: String
    public let bopomofo: String
    public let pinyin: String
    public let taiwanPinyin: String
    public let audioHints: [String]
}

// MARK: - LLM Client

class LLMClient {
    private let llmService = SimplifiedLLMService()
    
    func processText(_ prompt: String) async throws -> String {
        return try await llmService.complete(prompt, provider: .claude)
    }
    
    func generateTTS(text: String, voice: String, speed: Float) async throws -> Data {
        // Use OpenAI TTS API
        let prompt = """
        Generate speech audio for: "\(text)"
        Voice: \(voice)
        Speed: \(speed)
        """
        
        // For now, return placeholder - real implementation would use OpenAI's TTS endpoint
        return Data()
    }
    
    func getPronunciationTiming(_ text: String) async throws -> (markers: [TimingMarker], duration: TimeInterval) {
        let prompt = """
        Analyze pronunciation timing for: "\(text)"
        Return JSON with word-level timing markers.
        """
        
        let response = try await llmService.complete(prompt, provider: .gpt4)
        
        // Parse response and return timing markers
        // Placeholder implementation
        return (markers: [], duration: 0)
    }