// PRD-003: Pronunciation Analysis Engine
// Real-time pronunciation scoring with LLM-enhanced analysis

import Foundation
import AVFoundation
import Speech

/// Pronunciation analysis service with real-time scoring
/// Uses native iOS Speech framework with LLM enhancement for Taiwan Mandarin
public class PronunciationService: NSObject {
    private let speechRecognizer: SFSpeechRecognizer
    private let audioEngine = AVAudioEngine()
    private let llmService = SimplifiedLLMService()
    private let dynamoService = DynamoDBService()
    private var userId: String = ""
    
    // Recognition state
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?
    
    // Performance metrics
    private var latencyTracker = LatencyTracker()
    
    public init(userId: String = "") {
        self.userId = userId
        // Initialize speech recognizer for Taiwan Mandarin
        self.speechRecognizer = SFSpeechRecognizer(locale: Locale(identifier: "zh-TW"))!
        super.init()
        
        // Request authorization
        SFSpeechRecognizer.requestAuthorization { status in
            print("Speech recognition authorization: \(status)")
        }
    }
    
    public func setUserId(_ userId: String) {
        self.userId = userId
    }
    
    // MARK: - Core Analysis
    
    /// Analyze pronunciation accuracy in real-time
    public func analyzePronunciation(
        targetText: String,
        onResult: @escaping (PronunciationResult) -> Void
    ) async throws {
        // Start audio capture
        try startAudioCapture()
        
        // Create recognition request
        recognitionRequest = SFSpeechAudioBufferRecognitionRequest()
        guard let request = recognitionRequest else { return }
        
        request.shouldReportPartialResults = true
        request.requiresOnDeviceRecognition = false // Use server for better accuracy
        
        // Start recognition task
        recognitionTask = speechRecognizer.recognitionTask(with: request) { [weak self] result, error in
            guard let self = self,
                  let result = result else { return }
            
            Task {
                let analysis = await self.analyzeResult(
                    recognized: result.bestTranscription.formattedString,
                    target: targetText
                )
                
                onResult(analysis)
                
                // Store in DynamoDB for tracking
                try? await self.dynamoService.recordLearningEvent(
                    userId: self.userId,
                    eventType: "pronunciation_analysis",
                    data: [
                        "recognizedText": analysis.recognizedText,
                        "targetText": analysis.targetText,
                        "overallScore": analysis.overallScore,
                        "characterAccuracy": analysis.characterAccuracy,
                        "toneAccuracy": analysis.toneAccuracy,
                        "fluencyScore": analysis.fluencyScore,
                        "taiwanScore": analysis.taiwanScore,
                        "latency": analysis.latency
                    ]
                )
            }
        }
    }
    
    /// Stop current analysis session
    public func stopAnalysis() {
        audioEngine.stop()
        recognitionRequest?.endAudio()
        recognitionTask?.cancel()
        
        recognitionRequest = nil
        recognitionTask = nil
    }
    
    // MARK: - Analysis Methods
    
    private func analyzeResult(
        recognized: String,
        target: String
    ) async -> PronunciationResult {
        let startTime = Date()
        
        // Basic character matching
        let characterAccuracy = calculateCharacterAccuracy(recognized: recognized, target: target)
        
        // Tone analysis using LLM
        let toneAccuracy = await analyzeTones(recognized: recognized, target: target)
        
        // Fluency analysis
        let fluencyScore = await analyzeFluency(recognized: recognized)
        
        // Taiwan-specific pronunciation check
        let taiwanScore = await checkTaiwanPronunciation(recognized: recognized, target: target)
        
        // Calculate overall score
        let overallScore = (
            characterAccuracy * 0.3 +
            toneAccuracy * 0.3 +
            fluencyScore * 0.2 +
            taiwanScore * 0.2
        )
        
        let latency = Date().timeIntervalSince(startTime)
        latencyTracker.record(latency)
        
        return PronunciationResult(
            recognizedText: recognized,
            targetText: target,
            overallScore: overallScore,
            characterAccuracy: characterAccuracy,
            toneAccuracy: toneAccuracy,
            fluencyScore: fluencyScore,
            taiwanScore: taiwanScore,
            feedback: generateFeedback(score: overallScore),
            latency: latency
        )
    }
    
    private func calculateCharacterAccuracy(recognized: String, target: String) -> Float {
        guard !target.isEmpty else { return 0 }
        
        let recognizedChars = Array(recognized)
        let targetChars = Array(target)
        
        var matches = 0
        let minLength = min(recognizedChars.count, targetChars.count)
        
        for i in 0..<minLength {
            if recognizedChars[i] == targetChars[i] {
                matches += 1
            }
        }
        
        return Float(matches) / Float(targetChars.count) * 100
    }
    
    private func analyzeTones(recognized: String, target: String) async -> Float {
        let prompt = """
        Analyze Mandarin tone accuracy:
        Target: \(target)
        Spoken: \(recognized)
        
        Rate tone accuracy from 0-100, considering:
        1. First tone (high level)
        2. Second tone (rising)
        3. Third tone (dipping)
        4. Fourth tone (falling)
        5. Neutral tone
        
        Return only a number 0-100.
        """
        
        do {
            let response = try await llmService.complete(prompt, provider: .claude)
            return Float(response.trimmingCharacters(in: .whitespacesAndNewlines)) ?? 75
        } catch {
            return 75 // Default score on error
        }
    }
    
    private func analyzeFluency(recognized: String) async -> Float {
        let prompt = """
        Rate fluency of spoken Mandarin (0-100):
        "\(recognized)"
        
        Consider: smoothness, natural pauses, rhythm.
        Return only a number.
        """
        
        do {
            let response = try await llmService.complete(prompt, provider: .gpt4)
            return Float(response.trimmingCharacters(in: .whitespacesAndNewlines)) ?? 80
        } catch {
            return 80
        }
    }
    
    private func checkTaiwanPronunciation(recognized: String, target: String) async -> Float {
        let prompt = """
        Check Taiwan Mandarin pronunciation accuracy:
        Target: \(target)
        Spoken: \(recognized)
        
        Taiwan rules:
        - zh/ch/sh pronounced as z/c/s
        - No erhua (儿化)
        - Neutral tones common
        
        Rate 0-100 for Taiwan accent accuracy.
        Return only a number.
        """
        
        do {
            let response = try await llmService.complete(prompt, provider: .claude)
            return Float(response.trimmingCharacters(in: .whitespacesAndNewlines)) ?? 85
        } catch {
            return 85
        }
    }
    
    private func generateFeedback(score: Float) -> String {
        switch score {
        case 95...:
            return "完美！Perfect pronunciation!"
        case 85..<95:
            return "很好！Very good, minor improvements needed"
        case 75..<85:
            return "不錯！Good effort, practice tones more"
        case 60..<75:
            return "加油！Keep practicing, focus on accuracy"
        default:
            return "再試一次！Try again with clearer pronunciation"
        }
    }
    
    // MARK: - Audio Capture
    
    private func startAudioCapture() throws {
        let inputNode = audioEngine.inputNode
        let recordingFormat = inputNode.outputFormat(forBus: 0)
        
        inputNode.installTap(
            onBus: 0,
            bufferSize: 1024,
            format: recordingFormat
        ) { [weak self] buffer, _ in
            self?.recognitionRequest?.append(buffer)
        }
        
        audioEngine.prepare()
        try audioEngine.start()
    }
    
    // MARK: - Visual Feedback Support
    
    /// Get visual feedback data for UI
    public func getVisualFeedback(for score: Float) -> VisualFeedback {
        VisualFeedback(
            color: scoreToColor(score),
            animation: scoreToAnimation(score),
            particleEffect: score > 90
        )
    }
    
    private func scoreToColor(_ score: Float) -> (r: Float, g: Float, b: Float) {
        if score >= 90 {
            return (0, 1, 0) // Green
        } else if score >= 70 {
            return (1, 1, 0) // Yellow
        } else {
            return (1, 0, 0) // Red
        }
    }
    
    private func scoreToAnimation(_ score: Float) -> String {
        if score >= 90 {
            return "celebration"
        } else if score >= 70 {
            return "encouragement"
        } else {
            return "retry"
        }
    }
}

// MARK: - Supporting Types

public struct PronunciationResult: Codable {
    public let recognizedText: String
    public let targetText: String
    public let overallScore: Float
    public let characterAccuracy: Float
    public let toneAccuracy: Float
    public let fluencyScore: Float
    public let taiwanScore: Float
    public let feedback: String
    public let latency: TimeInterval
    
    // For game integration (PRD-006)
    public var movementSpeed: Float {
        switch overallScore {
        case 95...: return 2.0  // 200% speed + effects
        case 90..<95: return 1.5  // 150% speed + particles
        case 80..<90: return 1.0  // Normal speed
        case 70..<80: return 0.6  // 60% speed
        case 60..<70: return 0.3  // 30% speed
        default: return 0  // No movement
        }
    }
}

public struct VisualFeedback {
    public let color: (r: Float, g: Float, b: Float)
    public let animation: String
    public let particleEffect: Bool
}

class LatencyTracker {
    private var measurements: [TimeInterval] = []
    private let maxMeasurements = 100
    
    func record(_ latency: TimeInterval) {
        measurements.append(latency)
        if measurements.count > maxMeasurements {
            measurements.removeFirst()
        }
    }
    
    var average: TimeInterval {
        measurements.isEmpty ? 0 : measurements.reduce(0, +) / Double(measurements.count)
    }
    
    var meetsTarget: Bool {
        average < 0.1 // < 100ms target from PRD-003
    }
}