// PRD-006: Voice-Guided Game Engine
// Pronunciation-controlled gameplay with no manual controls

import Foundation
import SpriteKit
import AVFoundation

/// Voice-controlled game engine for pronunciation practice
/// All gameplay controlled through voice accuracy - no touch/manual input
public class VoiceGameEngine: NSObject {
    private let pronunciationService: PronunciationService
    private let audioService = AudioService()
    private let dynamoService = DynamoDBService()
    private let schedulingService: SchedulingService
    private var userId: String = ""
    
    // Active game state
    private var currentGame: VoiceGame?
    private var continuousListening = false
    
    public init(userId: String = "") {
        self.userId = userId
        self.pronunciationService = PronunciationService(userId: userId)
        self.schedulingService = SchedulingService(userId: userId)
        super.init()
    }
    
    public func setUserId(_ userId: String) {
        self.userId = userId
        self.pronunciationService.setUserId(userId)
        self.schedulingService.setUserId(userId)
    }
    
    // MARK: - Game Creation
    
    /// Create Voice Snake game
    public func createSnakeGame(scene: SKScene) -> VoiceSnakeGame {
        let game = VoiceSnakeGame(scene: scene)
        game.delegate = self
        currentGame = game
        return game
    }
    
    /// Create Voice Pacman game
    public func createPacmanGame(scene: SKScene) -> VoicePacmanGame {
        let game = VoicePacmanGame(scene: scene)
        game.delegate = self
        currentGame = game
        return game
    }
    
    /// Create Voice Tower Defense game
    public func createTowerDefenseGame(scene: SKScene) -> VoiceTowerDefenseGame {
        let game = VoiceTowerDefenseGame(scene: scene)
        game.delegate = self
        currentGame = game
        return game
    }
    
    // MARK: - Voice Control
    
    /// Start continuous voice listening for gameplay
    public func startVoiceControl() async throws {
        continuousListening = true
        
        while continuousListening {
            guard let game = currentGame,
                  let targetWord = game.getCurrentTargetWord() else {
                try await Task.sleep(nanoseconds: 100_000_000) // 100ms
                continue
            }
            
            // Show target word beacon
            game.showWordBeacon(targetWord)
            
            // Analyze pronunciation
            try await pronunciationService.analyzePronunciation(
                targetText: targetWord.chinese
            ) { [weak self] result in
                self?.handlePronunciationResult(result)
            }
        }
    }
    
    /// Stop voice control
    public func stopVoiceControl() {
        continuousListening = false
        pronunciationService.stopAnalysis()
    }
    
    private func handlePronunciationResult(_ result: PronunciationResult) {
        guard let game = currentGame else { return }
        
        // Map accuracy to movement (PRD-006 specifications)
        let movement = mapAccuracyToMovement(result.overallScore)
        
        // Apply movement to game
        game.applyMovement(movement)
        
        // Track metrics
        Task {
            try? await trackGameMetrics(result)
        }
    }
    
    private func mapAccuracyToMovement(_ accuracy: Float) -> GameMovement {
        switch accuracy {
        case 95...:
            return GameMovement(speed: 2.0, effect: .boost, particles: true)
        case 90..<95:
            return GameMovement(speed: 1.5, effect: .good, particles: true)
        case 80..<90:
            return GameMovement(speed: 1.0, effect: .normal, particles: false)
        case 70..<80:
            return GameMovement(speed: 0.6, effect: .slow, particles: false)
        case 60..<70:
            return GameMovement(speed: 0.3, effect: .struggle, particles: false)
        default:
            return GameMovement(speed: 0, effect: .stuck, particles: false)
        }
    }
    
    // MARK: - Metrics Tracking
    
    private func trackGameMetrics(_ result: PronunciationResult) async throws {
        let gameType = currentGame?.gameType ?? .snake
        
        // Save game score to DynamoDB
        try await dynamoService.saveGameScore(
            userId: userId,
            gameType: gameType.rawValue,
            score: Int(result.overallScore * 10), // Convert to points
            accuracy: Double(result.overallScore),
            duration: 0 // Will be updated when game ends
        )
        
        // Record learning event
        try await dynamoService.recordLearningEvent(
            userId: userId,
            eventType: "game_word_completed",
            data: [
                "gameType": gameType.rawValue,
                "accuracy": result.overallScore,
                "wordCompleted": result.targetText
            ]
        )
    }
}

// MARK: - Voice Snake Game

public class VoiceSnakeGame: VoiceGame {
    private let scene: SKScene
    private var snake: [SKShapeNode] = []
    private var wordBeacons: [WordBeacon] = []
    private let gridSize = 20
    
    weak var delegate: VoiceGameDelegate?
    
    init(scene: SKScene) {
        self.scene = scene
        setupGame()
    }
    
    private func setupGame() {
        // Create hexagonal grid for smoother movement
        createHexGrid()
        
        // Initialize snake
        createSnake()
        
        // Place initial word beacons
        placeWordBeacons()
    }
    
    private func createHexGrid() {
        // Create visual hex grid
        for row in 0..<gridSize {
            for col in 0..<gridSize {
                let hex = createHexNode(row: row, col: col)
                scene.addChild(hex)
            }
        }
    }
    
    private func createHexNode(row: Int, col: Int) -> SKShapeNode {
        let path = UIBezierPath()
        let size: CGFloat = 20
        
        for i in 0..<6 {
            let angle = CGFloat(i) * .pi / 3
            let x = size * cos(angle)
            let y = size * sin(angle)
            
            if i == 0 {
                path.move(to: CGPoint(x: x, y: y))
            } else {
                path.addLine(to: CGPoint(x: x, y: y))
            }
        }
        path.close()
        
        let node = SKShapeNode(path: path.cgPath)
        node.strokeColor = .systemBlue.withAlphaComponent(0.3)
        node.fillColor = .clear
        
        // Position in hex grid
        let x = CGFloat(col) * size * 1.5
        let y = CGFloat(row) * size * sqrt(3) + (col % 2 == 1 ? size * sqrt(3) / 2 : 0)
        node.position = CGPoint(x: x, y: y)
        
        return node
    }
    
    private func createSnake() {
        for i in 0..<3 {
            let segment = SKShapeNode(circleOfRadius: 15)
            segment.fillColor = .systemGreen
            segment.position = CGPoint(x: 100 + CGFloat(i) * 30, y: 300)
            snake.append(segment)
            scene.addChild(segment)
        }
    }
    
    private func placeWordBeacons() {
        // Get words from scheduling service
        // Place them as collectible beacons
        let positions = [
            CGPoint(x: 200, y: 400),
            CGPoint(x: 400, y: 300),
            CGPoint(x: 300, y: 500)
        ]
        
        for (index, position) in positions.enumerated() {
            let beacon = WordBeacon(
                word: Word(
                    id: "\(index)",
                    chinese: ["你好", "謝謝", "不客氣"][index],
                    pinyin: ["nǐhǎo", "xièxiè", "bùkèqì"][index],
                    bopomofo: nil,
                    english: ["hello", "thank you", "you're welcome"][index],
                    hskLevel: 1
                ),
                position: position
            )
            wordBeacons.append(beacon)
            
            let node = SKLabelNode(text: beacon.word.chinese)
            node.position = position
            node.fontSize = 24
            node.fontName = "PingFang TC"
            scene.addChild(node)
        }
    }
    
    // MARK: - VoiceGame Protocol
    
    var gameType: GameType { .snake }
    
    func getCurrentTargetWord() -> Word? {
        wordBeacons.first?.word
    }
    
    func showWordBeacon(_ word: Word) {
        // Highlight current target word
        if let beacon = wordBeacons.first(where: { $0.word.id == word.id }) {
            let pulse = SKAction.sequence([
                SKAction.scale(to: 1.2, duration: 0.3),
                SKAction.scale(to: 1.0, duration: 0.3)
            ])
            
            if let node = scene.childNode(withName: word.chinese) {
                node.run(SKAction.repeatForever(pulse))
            }
        }
    }
    
    func applyMovement(_ movement: GameMovement) {
        // Move snake based on pronunciation accuracy
        guard let head = snake.first else { return }
        
        // Calculate new position
        let moveDistance = 30 * movement.speed
        let newPosition = CGPoint(
            x: head.position.x + moveDistance,
            y: head.position.y
        )
        
        // Move snake segments
        for i in (1..<snake.count).reversed() {
            snake[i].position = snake[i-1].position
        }
        snake[0].position = newPosition
        
        // Check collision with word beacons
        checkBeaconCollection()
        
        // Apply visual effects
        if movement.particles {
            addParticleEffect(at: head.position, type: movement.effect)
        }
    }
    
    private func checkBeaconCollection() {
        guard let head = snake.first else { return }
        
        for (index, beacon) in wordBeacons.enumerated() {
            let distance = hypot(
                head.position.x - beacon.position.x,
                head.position.y - beacon.position.y
            )
            
            if distance < 30 {
                // Collected word!
                collectBeacon(at: index)
                break
            }
        }
    }
    
    private func collectBeacon(at index: Int) {
        let beacon = wordBeacons.remove(at: index)
        
        // Grow snake
        let newSegment = SKShapeNode(circleOfRadius: 15)
        newSegment.fillColor = .systemGreen
        newSegment.position = snake.last!.position
        snake.append(newSegment)
        scene.addChild(newSegment)
        
        // Add celebration effect
        let emitter = SKEmitterNode()
        emitter.particleTexture = SKTexture(imageNamed: "spark")
        emitter.particleBirthRate = 100
        emitter.particleLifetime = 1
        emitter.particleSpeed = 100
        emitter.emissionAngle = 0
        emitter.emissionAngleRange = .pi * 2
        emitter.position = beacon.position
        scene.addChild(emitter)
        
        emitter.run(SKAction.sequence([
            SKAction.wait(forDuration: 1),
            SKAction.removeFromParent()
        ]))
        
        // Place new beacon
        placeWordBeacons()
    }
    
    private func addParticleEffect(at position: CGPoint, type: MovementEffect) {
        let emitter = SKEmitterNode()
        
        switch type {
        case .boost:
            emitter.particleColor = .systemYellow
            emitter.particleBirthRate = 50
        case .good:
            emitter.particleColor = .systemGreen
            emitter.particleBirthRate = 30
        default:
            return
        }
        
        emitter.position = position
        emitter.particleLifetime = 0.5
        emitter.particleSpeed = 50
        
        scene.addChild(emitter)
        emitter.run(SKAction.sequence([
            SKAction.wait(forDuration: 0.5),
            SKAction.removeFromParent()
        ]))
    }
}

// MARK: - Voice Pacman Game

public class VoicePacmanGame: VoiceGame {
    private let scene: SKScene
    weak var delegate: VoiceGameDelegate?
    
    init(scene: SKScene) {
        self.scene = scene
    }
    
    var gameType: GameType { .pacman }
    
    func getCurrentTargetWord() -> Word? {
        // Return current intersection word choice
        return nil // Simplified
    }
    
    func showWordBeacon(_ word: Word) {
        // Show word at intersection
    }
    
    func applyMovement(_ movement: GameMovement) {
        // Move Pacman based on pronunciation
    }
}

// MARK: - Voice Tower Defense Game

public class VoiceTowerDefenseGame: VoiceGame {
    private let scene: SKScene
    weak var delegate: VoiceGameDelegate?
    
    init(scene: SKScene) {
        self.scene = scene
    }
    
    var gameType: GameType { .towerDefense }
    
    func getCurrentTargetWord() -> Word? {
        // Return spell word
        return nil // Simplified
    }
    
    func showWordBeacon(_ word: Word) {
        // Show spell word
    }
    
    func applyMovement(_ movement: GameMovement) {
        // Cast spell based on accuracy
    }
}

// MARK: - Protocols and Types

protocol VoiceGame: AnyObject {
    var gameType: GameType { get }
    var delegate: VoiceGameDelegate? { get set }
    
    func getCurrentTargetWord() -> Word?
    func showWordBeacon(_ word: Word)
    func applyMovement(_ movement: GameMovement)
}

protocol VoiceGameDelegate: AnyObject {
    func gameDidComplete(score: Int)
    func gameDidCollectWord(_ word: Word)
}

extension VoiceGameEngine: VoiceGameDelegate {
    public func gameDidComplete(score: Int) {
        // Track completion
    }
    
    public func gameDidCollectWord(_ word: Word) {
        // Update learning progress
        Task {
            try? await schedulingService.recordResult(
                word: word,
                correct: true,
                responseTime: 2.0
            )
        }
    }
}

public enum GameType: String, Codable {
    case snake
    case pacman
    case towerDefense
}

public struct GameMovement {
    let speed: Float  // 0 to 2.0
    let effect: MovementEffect
    let particles: Bool
}

public enum MovementEffect {
    case stuck
    case struggle
    case slow
    case normal
    case good
    case boost
}

struct WordBeacon {
    let word: Word
    let position: CGPoint
}

struct GameMetrics: Codable {
    let gameType: GameType
    let accuracy: Float
    let wordCompleted: String
    let timestamp: Date
}