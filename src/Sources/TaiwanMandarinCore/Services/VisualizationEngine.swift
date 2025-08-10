// PRD-007: 3D Progress Visualization
// Stunning visual progress tracking with SceneKit (no ARKit/RealityKit)

import Foundation
import SceneKit
import Metal
import MetalKit

/// 3D visualization engine for progress tracking
/// Optimized for iPad Pro M1+ with ProMotion 120Hz display
public class VisualizationEngine: NSObject {
    private let sceneView: SCNView
    private let scene: SCNScene
    private let dynamoService = DynamoDBService()
    private var userId: String = ""
    
    // Tree components
    private var treeNode: SCNNode!
    private var branches: [SCNNode] = []
    private var leaves: [SCNNode] = []
    private var flowers: [SCNNode] = []
    
    // Flower field
    private var flowerField: [SCNNode] = []
    private let maxFlowers = 50000  // GPU instancing support
    
    // Performance tracking
    private var frameCounter = FrameCounter()
    
    // Progress data
    private var currentProgress: ProgressData
    
    public init(sceneView: SCNView, userId: String = "") {
        self.sceneView = sceneView
        self.scene = SCNScene()
        self.currentProgress = ProgressData()
        self.userId = userId
        
        super.init()
        
        setupScene()
        setupLighting()
        setupCamera()
        setupTree()
        setupFlowerField()
        enableMetalOptimizations()
        
        // Load progress from cloud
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
    
    private func loadProgressFromCloud() async {
        do {
            // Load progress data from DynamoDB
            let progressData = try await dynamoService.getProgress(userId: userId)
            updateVisualizationFromProgress(progressData)
        } catch {
            print("Failed to load progress: \(error)")
        }
    }
    
    private func updateVisualizationFromProgress(_ progressData: [[String: Any]]) {
        // Calculate overall progress from DynamoDB data
        var totalWords = 0
        var correctWords = 0
        
        for item in progressData {
            if let _ = item["wordId"] as? String {
                totalWords += 1
                if let remembered = item["remembered"] as? Bool, remembered {
                    correctWords += 1
                }
            }
        }
        
        let progressPercent = totalWords > 0 ? Float(correctWords) / Float(totalWords) : 0
        currentProgress.overallProgress = progressPercent
        currentProgress.wordsLearned = totalWords
        
        // Update tree growth based on progress
        updateTreeGrowth(progress: progressPercent)
    }
    
    // MARK: - Scene Setup
    
    private func setupScene() {
        sceneView.scene = scene
        sceneView.backgroundColor = UIColor(red: 0.1, green: 0.1, blue: 0.2, alpha: 1.0)
        sceneView.allowsCameraControl = true
        sceneView.showsStatistics = false
        sceneView.preferredFramesPerSecond = 120  // ProMotion support
        
        // Enable HDR and P3 color
        sceneView.colorPixelFormat = .bgr10_xr
        sceneView.wantsHDR = true
        
        // Add sky background
        scene.background.contents = createSkyGradient()
    }
    
    private func setupLighting() {
        // Ambient light
        let ambientLight = SCNLight()
        ambientLight.type = .ambient
        ambientLight.intensity = 300
        ambientLight.color = UIColor(white: 0.5, alpha: 1.0)
        
        let ambientNode = SCNNode()
        ambientNode.light = ambientLight
        scene.rootNode.addChildNode(ambientNode)
        
        // Directional light (sun)
        let sunLight = SCNLight()
        sunLight.type = .directional
        sunLight.intensity = 1000
        sunLight.color = UIColor(red: 1.0, green: 0.95, blue: 0.8, alpha: 1.0)
        sunLight.castsShadow = true
        sunLight.shadowMode = .deferred
        
        let sunNode = SCNNode()
        sunNode.light = sunLight
        sunNode.eulerAngles = SCNVector3(-Float.pi/4, Float.pi/4, 0)
        scene.rootNode.addChildNode(sunNode)
    }
    
    private func setupCamera() {
        let camera = SCNCamera()
        camera.fieldOfView = 60
        camera.zNear = 0.1
        camera.zFar = 1000
        camera.wantsHDR = true
        camera.bloomIntensity = 0.5
        camera.bloomThreshold = 1.0
        
        let cameraNode = SCNNode()
        cameraNode.camera = camera
        cameraNode.position = SCNVector3(0, 5, 15)
        cameraNode.look(at: SCNVector3(0, 3, 0), up: SCNVector3(0, 1, 0), localFront: SCNVector3(0, 0, -1))
        
        scene.rootNode.addChildNode(cameraNode)
    }
    
    // MARK: - Tree Creation
    
    private func setupTree() {
        // Create main trunk
        let trunk = SCNCylinder(radius: 0.5, height: 3)
        trunk.firstMaterial?.diffuse.contents = UIColor(red: 0.4, green: 0.3, blue: 0.2, alpha: 1.0)
        trunk.firstMaterial?.normal.contents = UIImage(named: "bark_normal")
        
        treeNode = SCNNode(geometry: trunk)
        treeNode.position = SCNVector3(0, 1.5, 0)
        scene.rootNode.addChildNode(treeNode)
        
        // Start with small tree
        treeNode.scale = SCNVector3(0.3, 0.3, 0.3)
    }
    
    private func addBranch(level: Int, angle: Float, parentNode: SCNNode) {
        guard level < 4 else { return }  // Limit recursion depth
        
        let branchLength = 2.0 / Float(level + 1)
        let branch = SCNCylinder(radius: 0.2 / Float(level + 1), height: CGFloat(branchLength))
        branch.firstMaterial?.diffuse.contents = UIColor(red: 0.4, green: 0.3, blue: 0.2, alpha: 1.0)
        
        let branchNode = SCNNode(geometry: branch)
        branchNode.position = SCNVector3(0, Float(branchLength/2), 0)
        branchNode.eulerAngles = SCNVector3(0, angle, Float.random(in: -0.3...0.3))
        
        parentNode.addChildNode(branchNode)
        branches.append(branchNode)
        
        // Add leaves at branch tips
        if level >= 2 {
            addLeaves(to: branchNode)
        }
        
        // Recursive branching
        if level < 3 {
            addBranch(level: level + 1, angle: angle + Float.random(in: -0.5...0.5), parentNode: branchNode)
            addBranch(level: level + 1, angle: angle - Float.random(in: -0.5...0.5), parentNode: branchNode)
        }
    }
    
    private func addLeaves(to branch: SCNNode) {
        let leafGeometry = SCNSphere(radius: 0.15)
        leafGeometry.firstMaterial?.diffuse.contents = UIColor(red: 0.2, green: 0.7, blue: 0.3, alpha: 1.0)
        leafGeometry.firstMaterial?.emission.contents = UIColor(red: 0.1, green: 0.3, blue: 0.1, alpha: 1.0)
        
        for _ in 0..<5 {
            let leaf = SCNNode(geometry: leafGeometry)
            leaf.position = SCNVector3(
                Float.random(in: -0.5...0.5),
                Float.random(in: -0.2...0.2),
                Float.random(in: -0.5...0.5)
            )
            branch.addChildNode(leaf)
            leaves.append(leaf)
        }
    }
    
    private func addFlower(to branch: SCNNode, color: UIColor) {
        let flowerGeometry = SCNSphere(radius: 0.2)
        flowerGeometry.firstMaterial?.diffuse.contents = color
        flowerGeometry.firstMaterial?.emission.contents = color.withAlphaComponent(0.5)
        flowerGeometry.firstMaterial?.bloom?.intensity = 2.0
        
        let flower = SCNNode(geometry: flowerGeometry)
        flower.position = SCNVector3(
            Float.random(in: -0.3...0.3),
            0.3,
            Float.random(in: -0.3...0.3)
        )
        
        branch.addChildNode(flower)
        flowers.append(flower)
        
        // Animate flower blooming
        flower.scale = SCNVector3(0, 0, 0)
        flower.runAction(SCNAction.scale(to: 1.0, duration: 1.0))
    }
    
    // MARK: - Flower Field
    
    private func setupFlowerField() {
        // Create instanced flower geometry
        let flowerTemplate = createFlowerTemplate()
        
        // Use GPU instancing for performance
        for _ in 0..<100 {  // Start with 100, can grow to 50k
            let flower = flowerTemplate.clone()
            flower.position = SCNVector3(
                Float.random(in: -20...20),
                0,
                Float.random(in: -20...20)
            )
            flower.scale = SCNVector3(0, 0, 0)  // Start hidden
            scene.rootNode.addChildNode(flower)
            flowerField.append(flower)
        }
    }
    
    private func createFlowerTemplate() -> SCNNode {
        let stem = SCNCylinder(radius: 0.02, height: 0.5)
        stem.firstMaterial?.diffuse.contents = UIColor.systemGreen
        
        let petalGeometry = SCNSphere(radius: 0.1)
        petalGeometry.firstMaterial?.diffuse.contents = UIColor.systemPink
        
        let flowerNode = SCNNode()
        
        let stemNode = SCNNode(geometry: stem)
        stemNode.position = SCNVector3(0, 0.25, 0)
        flowerNode.addChildNode(stemNode)
        
        // Create petals in a circle
        for i in 0..<5 {
            let petal = SCNNode(geometry: petalGeometry)
            let angle = Float(i) * Float.pi * 2 / 5
            petal.position = SCNVector3(
                0.15 * cos(angle),
                0.5,
                0.15 * sin(angle)
            )
            flowerNode.addChildNode(petal)
        }
        
        return flowerNode
    }
    
    // MARK: - Progress Updates
    
    /// Update visualization based on learning progress
    public func updateProgress(_ progress: ProgressData) async {
        currentProgress = progress
        
        // Grow tree based on overall progress
        let treeScale = 0.3 + (progress.overallProgress * 0.7)
        treeNode.runAction(SCNAction.scale(to: CGFloat(treeScale), duration: 1.0))
        
        // Add branches for milestones
        if progress.wordsLearned % 10 == 0 && progress.wordsLearned > 0 {
            addBranch(level: 0, angle: Float.random(in: 0...Float.pi*2), parentNode: treeNode)
        }
        
        // Add flowers for perfect pronunciations
        if progress.perfectPronunciations > flowers.count {
            if let branch = branches.randomElement() {
                let colors: [UIColor] = [.systemPink, .systemPurple, .systemYellow, .systemOrange]
                addFlower(to: branch, color: colors.randomElement()!)
            }
        }
        
        // Spawn field flowers for streaks
        if progress.currentStreak > 0 && progress.currentStreak % 5 == 0 {
            spawnFieldFlowers(count: progress.currentStreak)
        }
        
        // Add particle effects for achievements
        if progress.achievementUnlocked {
            addCelebrationParticles()
        }
        
        // Publish visualization update
        try? await natsService.publish("visualization.updated", data: progress)
    }
    
    private func spawnFieldFlowers(count: Int) {
        let flowersToSpawn = min(count * 10, flowerField.count)
        
        for i in 0..<flowersToSpawn {
            guard i < flowerField.count else { break }
            
            let flower = flowerField[i]
            flower.runAction(SCNAction.sequence([
                SCNAction.wait(duration: Double(i) * 0.05),
                SCNAction.scale(to: 1.0, duration: 0.5)
            ]))
        }
    }
    
    private func addCelebrationParticles() {
        let particleSystem = SCNParticleSystem()
        particleSystem.birthRate = 100
        particleSystem.particleLifeSpan = 2
        particleSystem.particleSize = 0.1
        particleSystem.particleColor = UIColor.systemYellow
        particleSystem.emissionShape = SCNSphere(radius: 0.5)
        particleSystem.spreadingAngle = 180
        particleSystem.particleVelocity = 5
        
        let particleNode = SCNNode()
        particleNode.position = treeNode.position
        particleNode.addParticleSystem(particleSystem)
        scene.rootNode.addChildNode(particleNode)
        
        // Remove after animation
        particleNode.runAction(SCNAction.sequence([
            SCNAction.wait(duration: 3),
            SCNAction.removeFromParent()
        ]))
    }
    
    // MARK: - Metal Optimizations
    
    private func enableMetalOptimizations() {
        // Enable Metal features for iPad Pro M1+
        sceneView.antialiasingMode = .multisampling4X
        sceneView.rendersContinuously = true
        
        // Set up render delegate for custom Metal shaders
        sceneView.delegate = self
        
        // Configure for ProMotion display
        if let metalLayer = sceneView.layer as? CAMetalLayer {
            metalLayer.displaySyncEnabled = true
            metalLayer.maximumDrawableCount = 3
            metalLayer.pixelFormat = .bgr10_xr_srgb
            metalLayer.colorspace = CGColorSpace(name: CGColorSpace.displayP3)
        }
    }
    
    private func createSkyGradient() -> UIImage {
        let size = CGSize(width: 512, height: 512)
        UIGraphicsBeginImageContext(size)
        
        guard let context = UIGraphicsGetCurrentContext() else {
            return UIImage()
        }
        
        let colors = [
            UIColor(red: 0.1, green: 0.1, blue: 0.3, alpha: 1.0).cgColor,
            UIColor(red: 0.3, green: 0.5, blue: 0.8, alpha: 1.0).cgColor
        ]
        
        let gradient = CGGradient(
            colorsSpace: CGColorSpaceCreateDeviceRGB(),
            colors: colors as CFArray,
            locations: [0, 1]
        )!
        
        context.drawLinearGradient(
            gradient,
            start: CGPoint(x: 0, y: 0),
            end: CGPoint(x: 0, y: size.height),
            options: []
        )
        
        let image = UIGraphicsGetImageFromCurrentImageContext()!
        UIGraphicsEndImageContext()
        
        return image
    }
}

// MARK: - SCNSceneRendererDelegate

extension VisualizationEngine: SCNSceneRendererDelegate {
    public func renderer(_ renderer: SCNSceneRenderer, updateAtTime time: TimeInterval) {
        frameCounter.update()
        
        // Animate elements
        animateLeaves(time: time)
        animateFlowers(time: time)
    }
    
    private func animateLeaves(time: TimeInterval) {
        for leaf in leaves {
            // Gentle swaying animation
            let sway = sin(Float(time) + Float(leaf.hash)) * 0.02
            leaf.eulerAngles.z = sway
        }
    }
    
    private func animateFlowers(time: TimeInterval) {
        for (index, flower) in flowers.enumerated() {
            // Rotating animation
            let rotation = Float(time) * 0.5 + Float(index)
            flower.eulerAngles.y = rotation
        }
    }
}

// MARK: - Supporting Types

public struct ProgressData: Codable {
    public var overallProgress: Float = 0  // 0 to 1
    public var wordsLearned: Int = 0
    public var perfectPronunciations: Int = 0
    public var currentStreak: Int = 0
    public var totalPracticeTime: TimeInterval = 0
    public var achievementUnlocked: Bool = false
}

class FrameCounter {
    private var frameCount = 0
    private var lastTime: TimeInterval = 0
    private var fps: Double = 0
    
    func update() {
        frameCount += 1
        
        let currentTime = CACurrentMediaTime()
        if currentTime - lastTime >= 1.0 {
            fps = Double(frameCount) / (currentTime - lastTime)
            frameCount = 0
            lastTime = currentTime
            
            // Log if FPS drops below 120
            if fps < 118 {
                print("FPS Warning: \(fps)")
            }
        }
    }
    
    var currentFPS: Double { fps }
    var meetsTarget: Bool { fps >= 118 }  // Allow 2 FPS variance
}