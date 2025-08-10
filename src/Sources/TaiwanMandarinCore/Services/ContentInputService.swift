// PRD-005: Content Input System
// Multi-modal content acquisition with LLM-powered processing

import Foundation
import Vision
import VisionKit
import Photos
import Speech
import AVFoundation

/// Content input service for multi-modal vocabulary acquisition
/// Uses LLM APIs for intelligent content extraction and processing
public class ContentInputService {
    private let llmService = SimplifiedLLMService()
    private let dynamoService = DynamoDBService()
    private let schedulingService: SchedulingService
    private var userId: String = ""
    
    // Vision components
    private let textRecognizer = VNRecognizeTextRequest()
    
    // Speech components
    private let speechRecognizer = SFSpeechRecognizer(locale: Locale(identifier: "zh-TW"))
    private let audioEngine = AVAudioEngine()
    
    public init(userId: String = "") {
        self.userId = userId
        self.schedulingService = SchedulingService(userId: userId)
        
        // Configure text recognition for Traditional Chinese
        textRecognizer.recognitionLevel = .accurate
        textRecognizer.recognitionLanguages = ["zh-Hant"]
        textRecognizer.usesLanguageCorrection = true
    }
    
    public func setUserId(_ userId: String) {
        self.userId = userId
        self.schedulingService.setUserId(userId)
    }
    
    // MARK: - Journal Processing
    
    /// Process journal entry to extract vocabulary
    public func processJournalEntry(_ text: String) async throws -> JournalResult {
        let prompt = """
        Extract Taiwan Mandarin learning content from this journal entry:
        
        \(text)
        
        Return JSON with:
        {
            "words": [
                {
                    "chinese": "中文",
                    "pinyin": "zhōngwén",
                    "english": "Chinese language",
                    "context": "example sentence",
                    "difficulty": 1-6 (HSK level)
                }
            ],
            "phrases": ["useful phrases"],
            "grammar_points": ["grammar patterns found"],
            "cultural_notes": ["Taiwan-specific cultural context"]
        }
        """
        
        let response = try await llmService.complete(prompt, provider: .claude)
        
        // Parse JSON response
        guard let data = response.data(using: .utf8),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw ContentError.parsingFailed
        }
        
        // Extract words and add to learning system
        if let words = json["words"] as? [[String: Any]] {
            for wordData in words {
                try await addWordToLearning(wordData)
            }
        }
        
        // Create result
        let result = JournalResult(
            extractedWords: words.count,
            phrases: (json["phrases"] as? [String]) ?? [],
            grammarPoints: (json["grammar_points"] as? [String]) ?? [],
            culturalNotes: (json["cultural_notes"] as? [String]) ?? []
        )
        
        // Store in DynamoDB
        try await dynamoService.saveContent(
            userId: userId,
            contentType: "journal",
            content: text.data(using: .utf8) ?? Data(),
            metadata: [
                "extractedWords": result.extractedWords,
                "phrases": result.phrases,
                "grammarPoints": result.grammarPoints,
                "culturalNotes": result.culturalNotes
            ]
        )
        
        return result
    }
    
    // MARK: - OCR Processing
    
    /// Process image (menu, sign, etc.) to extract text
    public func processImage(_ image: UIImage) async throws -> OCRResult {
        guard let cgImage = image.cgImage else {
            throw ContentError.invalidImage
        }
        
        // Perform OCR
        let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
        try handler.perform([textRecognizer])
        
        guard let observations = textRecognizer.results else {
            throw ContentError.ocrFailed
        }
        
        // Extract text
        let recognizedText = observations
            .compactMap { $0.topCandidates(1).first?.string }
            .joined(separator: "\n")
        
        // Use LLM to process and structure the text
        let prompt = """
        Process this OCR text from a Taiwan image (menu/sign/document):
        
        \(recognizedText)
        
        Clean up OCR errors, identify:
        1. Vocabulary words with translations
        2. Menu items or product names
        3. Prices (if any)
        4. Location/business information
        
        Return structured JSON.
        """
        
        let processedContent = try await llmService.complete(prompt, provider: .gpt4)
        
        // Create result
        let result = OCRResult(
            originalText: recognizedText,
            processedContent: processedContent,
            confidence: observations.map { $0.confidence }.reduce(0, +) / Float(observations.count),
            imageType: detectImageType(recognizedText)
        )
        
        // Store in DynamoDB
        try await dynamoService.saveContent(
            userId: userId,
            contentType: "image_ocr",
            content: recognizedText.data(using: .utf8) ?? Data(),
            metadata: [
                "processedContent": result.processedContent,
                "confidence": result.confidence,
                "imageType": result.imageType.rawValue
            ]
        )
        
        return result
    }
    
    // MARK: - Audio Transcription
    
    /// Transcribe street audio or conversations
    public func transcribeAudio(from url: URL) async throws -> TranscriptionResult {
        // Request authorization
        let authStatus = await SFSpeechRecognizer.requestAuthorization()
        guard authStatus == .authorized else {
            throw ContentError.authorizationDenied
        }
        
        // Create recognition request
        let request = SFSpeechURLRecognitionRequest(url: url)
        request.shouldReportPartialResults = false
        request.requiresOnDeviceRecognition = false
        
        // Perform recognition
        guard let recognizer = speechRecognizer else {
            throw ContentError.recognizerUnavailable
        }
        
        let result = try await recognizer.recognitionTask(with: request) { result, error in
            // Handle result in completion
        }
        
        let transcription = result.bestTranscription.formattedString
        
        // Use LLM to clean up and extract learning content
        let prompt = """
        Process this Taiwan Mandarin conversation transcript:
        
        \(transcription)
        
        Extract:
        1. Common phrases and their usage
        2. Slang or colloquial expressions
        3. Taiwan-specific vocabulary
        4. Cultural context
        
        Format as learning material.
        """
        
        let processedContent = try await llmService.complete(prompt, provider: .claude)
        
        let result = TranscriptionResult(
            originalTranscript: transcription,
            processedContent: processedContent,
            duration: getAudioDuration(url: url),
            languageConfidence: result.speechRecognitionMetadata?.speakingRate ?? 0
        )
        
        // Store in DynamoDB
        try await dynamoService.saveContent(
            userId: userId,
            contentType: "audio_transcript",
            content: transcription.data(using: .utf8) ?? Data(),
            metadata: [
                "processedContent": result.processedContent,
                "duration": result.duration,
                "languageConfidence": result.languageConfidence
            ]
        )
        
        return result
    }
    
    // MARK: - Integrated Processing
    
    /// Process multiple content types in batch
    public func batchProcess(
        journals: [String],
        images: [UIImage],
        audioFiles: [URL]
    ) async throws -> BatchResult {
        var totalWords = 0
        var errors: [String] = []
        
        // Process journals
        for journal in journals {
            do {
                let result = try await processJournalEntry(journal)
                totalWords += result.extractedWords
            } catch {
                errors.append("Journal processing failed: \(error)")
            }
        }
        
        // Process images
        for image in images {
            do {
                _ = try await processImage(image)
            } catch {
                errors.append("Image processing failed: \(error)")
            }
        }
        
        // Process audio
        for audio in audioFiles {
            do {
                _ = try await transcribeAudio(from: audio)
            } catch {
                errors.append("Audio processing failed: \(error)")
            }
        }
        
        return BatchResult(
            totalItemsProcessed: journals.count + images.count + audioFiles.count,
            wordsExtracted: totalWords,
            errors: errors
        )
    }
    
    // MARK: - Helper Methods
    
    private func addWordToLearning(_ wordData: [String: Any]) async throws {
        guard let chinese = wordData["chinese"] as? String,
              let english = wordData["english"] as? String else { return }
        
        let word = Word(
            id: UUID().uuidString,
            chinese: chinese,
            pinyin: wordData["pinyin"] as? String,
            bopomofo: nil,
            english: english,
            hskLevel: wordData["difficulty"] as? Int
        )
        
        // Add to scheduling system
        try await schedulingService.recordResult(
            word: word,
            correct: false,
            responseTime: 0
        )
    }
    
    private func detectImageType(_ text: String) -> ImageType {
        let lowercased = text.lowercased()
        
        if lowercased.contains("菜單") || lowercased.contains("menu") {
            return .menu
        } else if lowercased.contains("路") || lowercased.contains("街") {
            return .sign
        } else if lowercased.contains("發票") || lowercased.contains("receipt") {
            return .receipt
        } else {
            return .document
        }
    }
    
    private func getAudioDuration(url: URL) -> TimeInterval {
        let asset = AVAsset(url: url)
        return asset.duration.seconds
    }
}

// MARK: - Result Types

public struct JournalResult: Codable {
    public let extractedWords: Int
    public let phrases: [String]
    public let grammarPoints: [String]
    public let culturalNotes: [String]
}

public struct OCRResult: Codable {
    public let originalText: String
    public let processedContent: String
    public let confidence: Float
    public let imageType: ImageType
}

public enum ImageType: String, Codable {
    case menu
    case sign
    case receipt
    case document
}

public struct TranscriptionResult: Codable {
    public let originalTranscript: String
    public let processedContent: String
    public let duration: TimeInterval
    public let languageConfidence: Float
}

public struct BatchResult {
    public let totalItemsProcessed: Int
    public let wordsExtracted: Int
    public let errors: [String]
}

enum ContentError: Error {
    case parsingFailed
    case invalidImage
    case ocrFailed
    case authorizationDenied
    case recognizerUnavailable
}