# PRD-007: 3D Progress Visualization Screen

## Executive Summary
This PRD defines the 3D progress visualization screen optimized for modern iPad Pro hardware (M1+ chip, iPadOS 18.6+), featuring a dynamically growing tree that represents learning progress, surrounded by hills of flowers where each element maps to vocabulary mastery, with advanced visual effects leveraging Metal rendering and ProMotion displays.

## 1. Overview

### 1.1 Purpose
Create an immersive 3D visualization that provides instant visual feedback on learning progress, motivating ADHD learners through dynamic growth animations, color changes based on performance, and a beautiful landscape that evolves with vocabulary acquisition, fully utilizing the power of M1+ iPad Pro hardware.

### 1.2 Scope
- Metal-accelerated WebGL 2.0/Three.js rendering
- Dynamic flower field generation with compute shaders
- HDR visual effects with P3 wide color gamut
- ProMotion 120Hz display optimization
- Real-time ray tracing for reflections (M2+)
- Multi-touch gesture controls with Apple Pencil support

## 2. User Stories

### 2.1 Core User Stories
- **US-001**: As a learner, I want to see my progress as a beautiful growing tree
- **US-002**: As an ADHD learner, I want instant visual rewards for achievements
- **US-003**: As a learner, I want to explore my progress landscape interactively
- **US-004**: As a learner, I want flowers to represent individual word mastery
- **US-005**: As a learner, I want the tree brightness to reflect pronunciation quality
- **US-006**: As a learner, I want to share screenshots of my progress tree

### 2.2 Acceptance Criteria
- Tree updates within 100ms of achievement
- Consistent 120 FPS on iPad Pro M1+ with ProMotion
- Flowers appear with physics-based animation
- Tree grows with procedural animation
- HDR colors with P3 gamut based on pronunciation accuracy
- Zero frame drops during complex scenes

## 3. Functional Requirements

### 3.1 3D Tree System

#### 3.1.1 Tree Structure & Growth
```typescript
interface TreeStructure {
  // Core tree components
  trunk: {
    height: number;
    radius: number;
    segments: number;
    texture: TreeTexture;
    growthRate: number;
  };
  
  branches: {
    levels: BranchLevel[];
    density: number;
    angleVariation: number;
    lengthVariation: number;
    growthPattern: 'fibonacci' | 'random' | 'symmetric';
  };
  
  leaves: {
    count: number;
    size: number;
    color: THREE.Color;
    seasonalChange: boolean;
    windAnimation: boolean;
  };
  
  roots: {
    visible: boolean;
    spread: number;
    depth: number;
    complexity: number;
  };
}

class Tree3D {
  private geometry: TreeGeometry;
  private material: THREE.MeshPhongMaterial;
  private mesh: THREE.Mesh;
  private growthState: GrowthState;
  
  constructor(private scene: THREE.Scene) {
    this.initializeTree();
  }
  
  grow(metrics: LearningMetrics): void {
    // Calculate growth based on learning progress
    const growth = this.calculateGrowth(metrics);
    
    // Animate trunk growth
    this.animateTrunkGrowth(growth.trunk);
    
    // Add new branches
    if (metrics.sentencesLearned % 5 === 0) {
      this.addBranch(growth.branchLevel);
    }
    
    // Add leaves for words
    metrics.newWords.forEach(word => {
      this.addLeaf(word);
    });
    
    // Update tree brightness based on pronunciation
    this.updateBrightness(metrics.pronunciationQuality);
    
    // Trigger particle effects
    this.triggerGrowthParticles(growth);
  }
  
  private calculateGrowth(metrics: LearningMetrics): GrowthAmount {
    return {
      trunk: {
        height: metrics.sentencesLearned * 0.1,
        radius: metrics.wordsLearned * 0.001
      },
      branchLevel: Math.floor(metrics.sentencesLearned / 10),
      leafCount: metrics.wordsLearned,
      brightness: metrics.pronunciationQuality / 100,
      
      // Special growth for streaks
      specialGrowth: metrics.streak > 7 ? {
        flowers: true,
        fruits: metrics.streak > 30,
        glow: metrics.streak > 14
      } : null
    };
  }
  
  private animateTrunkGrowth(growth: TrunkGrowth): void {
    const tween = new TWEEN.Tween(this.geometry.trunk)
      .to({
        height: this.geometry.trunk.height + growth.height,
        radius: this.geometry.trunk.radius + growth.radius
      }, 2000)
      .easing(TWEEN.Easing.Quadratic.Out)
      .onUpdate(() => {
        this.regenerateGeometry();
      })
      .start();
  }
  
  private addBranch(level: number): void {
    const branch = new Branch({
      level,
      parentNode: this.selectBranchPoint(level),
      length: this.calculateBranchLength(level),
      angle: this.calculateBranchAngle(level),
      
      // Recursive sub-branches
      subBranches: level > 0 ? 
        this.generateSubBranches(level - 1) : []
    });
    
    // Animate branch growth
    branch.animateGrowth(1500);
    
    this.branches.push(branch);
  }
}
```

#### 3.1.2 Procedural Tree Generation
```typescript
class ProceduralTreeGenerator {
  private lSystem: LSystem;
  private noiseGenerator: SimplexNoise;
  
  generateTree(params: TreeParameters): TreeMesh {
    // L-System rules for tree structure
    const rules = {
      'F': 'F[+F]F[-F]F',  // F = forward, + = rotate left, - = rotate right
      'X': 'F+[[X]-X]-F[-FX]+X',
      'Y': 'YFX[+Y][-Y]'
    };
    
    // Generate tree string
    const iterations = Math.min(params.complexity, 5);
    const treeString = this.lSystem.generate('X', rules, iterations);
    
    // Convert to 3D geometry
    const geometry = this.stringToGeometry(treeString, params);
    
    // Add organic variation
    this.addNoise(geometry);
    
    // Generate UV coordinates
    this.generateUVs(geometry);
    
    return new TreeMesh(geometry, this.createMaterials(params));
  }
  
  private stringToGeometry(
    treeString: string,
    params: TreeParameters
  ): THREE.BufferGeometry {
    const vertices: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    
    const state = {
      position: new THREE.Vector3(0, 0, 0),
      direction: new THREE.Vector3(0, 1, 0),
      step: params.baseStep,
      radius: params.baseRadius
    };
    
    const stateStack: typeof state[] = [];
    
    for (const char of treeString) {
      switch (char) {
        case 'F':
          // Draw forward
          this.drawSegment(state, vertices, normals, uvs);
          state.position.add(
            state.direction.clone().multiplyScalar(state.step)
          );
          break;
          
        case '+':
          // Rotate left
          state.direction.applyAxisAngle(
            new THREE.Vector3(0, 0, 1),
            params.angleVariation
          );
          break;
          
        case '-':
          // Rotate right
          state.direction.applyAxisAngle(
            new THREE.Vector3(0, 0, 1),
            -params.angleVariation
          );
          break;
          
        case '[':
          // Push state
          stateStack.push(JSON.parse(JSON.stringify(state)));
          state.step *= 0.8;
          state.radius *= 0.7;
          break;
          
        case ']':
          // Pop state
          Object.assign(state, stateStack.pop()!);
          break;
      }
    }
    
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', 
      new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('normal',
      new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv',
      new THREE.Float32BufferAttribute(uvs, 2));
    
    return geometry;
  }
}
```

### 3.2 Flower Field System

#### 3.2.1 Flower Generation
```typescript
interface FlowerSystem {
  // Flower components
  structure: {
    stem: FlowerStem;
    petals: Petal[];
    leaves: Leaf[];
    center: FlowerCenter;
  };
  
  // Visual properties
  appearance: {
    petalCount: number;      // Based on repetitions
    leafCount: number;       // One per word
    size: number;           // Based on importance
    color: THREE.Color;     // Based on mastery
    glow: number;          // Based on recent practice
  };
  
  // Animation
  animation: {
    sway: boolean;
    growth: boolean;
    bloom: boolean;
    particles: boolean;
  };
}

class FlowerField {
  private flowers: Map<string, Flower> = new Map();
  private terrain: TerrainMesh;
  private instancedMesh: THREE.InstancedMesh;
  
  addWordFlower(word: LearningWord): void {
    // Create flower for word
    const flower = new Flower({
      id: word.id,
      position: this.calculateFlowerPosition(word),
      
      // Visual mapping
      leafCount: 1,  // Start with one leaf
      petalCount: 0, // No petals initially
      size: this.calculateSize(word.frequency),
      color: this.getColorForMastery(0),
      
      // Metadata
      word: word,
      createdAt: Date.now()
    });
    
    // Animate flower growth
    flower.animateGrowth();
    
    // Add to field
    this.flowers.set(word.id, flower);
    this.updateInstancedMesh();
  }
  
  updateFlowerForRepetition(
    wordId: string,
    performance: PerformanceMetrics
  ): void {
    const flower = this.flowers.get(wordId);
    if (!flower) return;
    
    // Add petal for each repetition
    flower.addPetal({
      size: performance.accuracy,
      color: this.getColorForAccuracy(performance.accuracy),
      angle: flower.petalCount * (360 / 8) // Max 8 petals
    });
    
    // Update color based on mastery
    const mastery = this.calculateMastery(performance);
    flower.updateColor(this.getColorForMastery(mastery));
    
    // Add glow for recent practice
    if (Date.now() - flower.lastPracticed < 86400000) { // 24 hours
      flower.setGlow(1.0 - (Date.now() - flower.lastPracticed) / 86400000);
    }
    
    // Trigger bloom animation for mastery
    if (mastery > 0.9 && !flower.bloomed) {
      flower.bloom();
      this.createBloomParticles(flower);
    }
  }
  
  createSentenceBouquet(sentence: LearningSentence): void {
    const words = sentence.words;
    const center = this.calculateBouquetCenter(sentence);
    
    // Group flowers into bouquet
    const bouquet = new Bouquet({
      flowers: words.map(w => this.flowers.get(w.id)).filter(Boolean),
      center,
      arrangement: 'circular',
      
      // Special effects for sentences
      ribbon: true,
      sparkles: true,
      heightBoost: 0.5
    });
    
    // Animate bouquet formation
    bouquet.animateFormation(2000);
    
    // Add to special bouquets layer
    this.bouquets.push(bouquet);
  }
  
  private calculateFlowerPosition(word: LearningWord): THREE.Vector3 {
    // Organize flowers by category/difficulty
    const category = this.categorizeWord(word);
    const zone = this.getZoneForCategory(category);
    
    // Use Poisson disk sampling for natural distribution
    const position = this.poissonDiskSample(zone, 0.5);
    
    // Place on terrain
    position.y = this.terrain.getHeightAt(position.x, position.z);
    
    return position;
  }
}
```

#### 3.2.2 Terrain Generation
```typescript
class TerrainGenerator {
  private noise: SimplexNoise;
  private geometry: THREE.PlaneGeometry;
  
  generateTerrain(params: TerrainParams): TerrainMesh {
    // Create base plane geometry
    this.geometry = new THREE.PlaneGeometry(
      params.width,
      params.depth,
      params.widthSegments,
      params.depthSegments
    );
    
    // Get vertices
    const vertices = this.geometry.attributes.position.array;
    
    // Apply height map using noise
    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i];
      const z = vertices[i + 1];
      
      // Multiple octaves for realistic terrain
      let height = 0;
      let amplitude = params.maxHeight;
      let frequency = 0.005;
      
      for (let octave = 0; octave < 4; octave++) {
        height += this.noise.noise2D(
          x * frequency,
          z * frequency
        ) * amplitude;
        
        amplitude *= 0.5;
        frequency *= 2;
      }
      
      // Create gentle hills for flower placement
      height = Math.max(0, height); // No valleys
      height *= this.smoothStep(0, params.width * 0.5,
        Math.abs(x)); // Smooth edges
      
      vertices[i + 2] = height;
    }
    
    // Recalculate normals
    this.geometry.computeVertexNormals();
    
    // Create material with grass texture
    const material = new THREE.MeshPhongMaterial({
      map: this.loadGrassTexture(),
      bumpMap: this.loadGrassBumpMap(),
      bumpScale: 0.2,
      color: new THREE.Color(0x3a5f3a)
    });
    
    return new TerrainMesh(this.geometry, material);
  }
  
  private smoothStep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }
}
```

### 3.3 Visual Effects System

#### 3.3.1 Particle Effects
```typescript
class ParticleEffectSystem {
  private particleSystems: Map<string, ParticleSystem> = new Map();
  
  createGrowthParticles(position: THREE.Vector3): void {
    const particles = new ParticleSystem({
      count: 100,
      position,
      
      // Appearance
      texture: this.loadSparkleTexture(),
      size: 0.1,
      sizeVariation: 0.05,
      color: new THREE.Color(0x00ff00),
      colorVariation: 0.2,
      
      // Motion
      velocity: new THREE.Vector3(0, 1, 0),
      velocityVariation: new THREE.Vector3(0.5, 0.5, 0.5),
      acceleration: new THREE.Vector3(0, -0.5, 0),
      
      // Lifetime
      lifetime: 2000,
      fadeIn: 200,
      fadeOut: 500,
      
      // Emission
      emissionRate: 50,
      emissionDuration: 1000
    });
    
    particles.start();
    this.particleSystems.set(`growth_${Date.now()}`, particles);
  }
  
  createPronunciationParticles(
    quality: number,
    position: THREE.Vector3
  ): void {
    // Color based on quality
    const color = this.getQualityColor(quality);
    const count = Math.floor(quality * 200);
    
    const particles = new ParticleSystem({
      count,
      position,
      
      // Quality-based appearance
      texture: this.loadStarTexture(),
      size: quality * 0.2,
      color,
      opacity: quality,
      
      // Fountain effect for good pronunciation
      velocity: new THREE.Vector3(0, quality * 2, 0),
      velocityVariation: new THREE.Vector3(1, 0, 1),
      
      // Gravity and lifetime
      acceleration: new THREE.Vector3(0, -1, 0),
      lifetime: quality * 3000,
      
      // Special effects for perfect pronunciation
      specialEffects: quality > 0.9 ? {
        trail: true,
        glow: true,
        pulse: true
      } : null
    });
    
    particles.start();
  }
  
  private getQualityColor(quality: number): THREE.Color {
    // Gradient from red to green
    const r = Math.max(0, 1 - quality * 2);
    const g = Math.min(1, quality * 2);
    const b = quality > 0.9 ? quality - 0.9 : 0; // Blue for excellent
    
    return new THREE.Color(r, g, b);
  }
}
```

#### 3.3.2 Lighting System
```typescript
class DynamicLightingSystem {
  private sunLight: THREE.DirectionalLight;
  private ambientLight: THREE.AmbientLight;
  private spotlights: THREE.SpotLight[] = [];
  private timeOfDay: number = 0.5; // 0 = night, 0.5 = noon, 1 = night
  
  updateLighting(metrics: LearningMetrics): void {
    // Time of day based on daily streak
    this.timeOfDay = this.calculateTimeOfDay(metrics.dailyProgress);
    
    // Update sun position and color
    this.updateSunLight();
    
    // Brightness based on overall progress
    const brightness = this.calculateBrightness(metrics);
    this.ambientLight.intensity = 0.3 + brightness * 0.4;
    
    // Spotlights on achievements
    this.updateAchievementSpotlights(metrics.recentAchievements);
    
    // Special effects for milestones
    if (metrics.milestoneReached) {
      this.createMilestoneLight(metrics.milestone);
    }
  }
  
  private updateSunLight(): void {
    // Sun arc across sky
    const angle = this.timeOfDay * Math.PI;
    this.sunLight.position.set(
      Math.cos(angle) * 100,
      Math.sin(angle) * 100 + 20,
      -50
    );
    
    // Color temperature changes
    const colorTemp = this.getColorTemperature(this.timeOfDay);
    this.sunLight.color = colorTemp;
    
    // Intensity varies with time
    const intensity = this.getSunIntensity(this.timeOfDay);
    this.sunLight.intensity = intensity;
    
    // Update shadows
    this.sunLight.castShadow = true;
    this.sunLight.shadow.camera.updateProjectionMatrix();
  }
  
  private getColorTemperature(time: number): THREE.Color {
    // Warm sunrise/sunset, cool midday
    if (time < 0.2 || time > 0.8) {
      // Dawn/dusk - orange
      return new THREE.Color(0xff6b35);
    } else if (time < 0.4 || time > 0.6) {
      // Morning/evening - warm white
      return new THREE.Color(0xffd700);
    } else {
      // Midday - cool white
      return new THREE.Color(0xffffff);
    }
  }
  
  createMilestoneLight(milestone: Milestone): void {
    // Dramatic light beam from sky
    const light = new THREE.SpotLight(0xffffff, 2);
    light.position.set(0, 100, 0);
    light.target.position.set(0, 0, 0);
    light.angle = Math.PI / 8;
    light.penumbra = 0.5;
    light.castShadow = true;
    
    // Animate intensity
    const tween = new TWEEN.Tween(light)
      .to({ intensity: 5 }, 1000)
      .easing(TWEEN.Easing.Quadratic.In)
      .yoyo(true)
      .repeat(3)
      .onComplete(() => {
        this.scene.remove(light);
      })
      .start();
    
    this.scene.add(light);
  }
}
```

### 3.4 Camera System

#### 3.4.1 Interactive Camera Controls
```typescript
class CameraController {
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private cinematicMode: boolean = false;
  
  initialize(canvas: HTMLCanvasElement): void {
    // Perspective camera for depth
    this.camera = new THREE.PerspectiveCamera(
      45,
      canvas.width / canvas.height,
      0.1,
      1000
    );
    
    // Initial position
    this.camera.position.set(20, 30, 40);
    this.camera.lookAt(0, 10, 0);
    
    // Orbit controls for user interaction
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 100;
    this.controls.maxPolarAngle = Math.PI / 2.1; // Prevent going below ground
    
    // Touch gestures for iPad
    this.setupTouchControls();
  }
  
  cinematicFlythrough(path: CameraPath): void {
    this.cinematicMode = true;
    this.controls.enabled = false;
    
    const points = path.points.map(p => 
      new THREE.Vector3(p.x, p.y, p.z)
    );
    
    const curve = new THREE.CatmullRomCurve3(points);
    const duration = path.duration || 10000;
    
    let progress = 0;
    const animate = () => {
      progress += 1 / (duration / 16); // 60 FPS
      
      if (progress <= 1) {
        const position = curve.getPoint(progress);
        const lookAt = curve.getPoint(
          Math.min(1, progress + 0.01)
        );
        
        this.camera.position.copy(position);
        this.camera.lookAt(lookAt);
        
        requestAnimationFrame(animate);
      } else {
        this.cinematicMode = false;
        this.controls.enabled = true;
      }
    };
    
    animate();
  }
  
  focusOnFlower(flowerId: string): void {
    const flower = this.flowerField.getFlower(flowerId);
    if (!flower) return;
    
    const targetPosition = flower.position.clone();
    targetPosition.y += 5;
    targetPosition.z += 10;
    
    // Smooth camera movement
    const tween = new TWEEN.Tween(this.camera.position)
      .to(targetPosition, 2000)
      .easing(TWEEN.Easing.Quadratic.InOut)
      .onUpdate(() => {
        this.camera.lookAt(flower.position);
      })
      .start();
  }
  
  private setupTouchControls(): void {
    let touchStart: Touch | null = null;
    let pinchStart: number = 0;
    
    this.canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        touchStart = e.touches[0];
      } else if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStart = Math.sqrt(dx * dx + dy * dy);
      }
    });
    
    this.canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinchStart > 0) {
        // Pinch zoom
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        const scale = distance / pinchStart;
        this.controls.dollyIn(scale);
        pinchStart = distance;
      }
    });
  }
}
```

### 3.5 Performance Optimization

#### 3.5.1 Level of Detail (LOD) System
```typescript
class LODSystem {
  private lodGroups: Map<string, THREE.LOD> = new Map();
  
  createTreeLOD(tree: Tree3D): THREE.LOD {
    const lod = new THREE.LOD();
    
    // High detail (close)
    const highDetail = tree.generateMesh({
      segments: 32,
      leafCount: 1000,
      textureResolution: 2048
    });
    lod.addLevel(highDetail, 0);
    
    // Medium detail
    const mediumDetail = tree.generateMesh({
      segments: 16,
      leafCount: 300,
      textureResolution: 1024
    });
    lod.addLevel(mediumDetail, 50);
    
    // Low detail (far)
    const lowDetail = tree.generateMesh({
      segments: 8,
      leafCount: 50,
      textureResolution: 512
    });
    lod.addLevel(lowDetail, 100);
    
    // Billboard (very far)
    const billboard = this.createTreeBillboard(tree);
    lod.addLevel(billboard, 200);
    
    return lod;
  }
  
  createFlowerInstancedMesh(
    flowers: Flower[]
  ): THREE.InstancedMesh {
    // Use instanced rendering for many flowers
    const geometry = this.getFlowerGeometry();
    const material = this.getFlowerMaterial();
    
    const mesh = new THREE.InstancedMesh(
      geometry,
      material,
      flowers.length
    );
    
    // Set instance matrices
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const rotation = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    
    flowers.forEach((flower, i) => {
      position.copy(flower.position);
      rotation.setFromEuler(flower.rotation);
      scale.setScalar(flower.size);
      
      matrix.compose(position, rotation, scale);
      mesh.setMatrixAt(i, matrix);
      
      // Set instance color
      mesh.setColorAt(i, flower.color);
    });
    
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    
    return mesh;
  }
}
```

#### 3.5.2 Offscreen Canvas Optimization
```typescript
class OffscreenRenderer {
  private offscreenCanvas: OffscreenCanvas;
  private worker: Worker;
  
  initialize(width: number, height: number): void {
    // Create offscreen canvas
    this.offscreenCanvas = new OffscreenCanvas(width, height);
    
    // Create web worker for rendering
    this.worker = new Worker('renderer-worker.js');
    
    // Transfer canvas control to worker
    const offscreen = this.canvas.transferControlToOffscreen();
    this.worker.postMessage({
      type: 'init',
      canvas: offscreen,
      width,
      height
    }, [offscreen]);
    
    // Setup message handling
    this.worker.onmessage = (e) => {
      if (e.data.type === 'frame') {
        this.onFrameRendered(e.data.frameNumber);
      }
    };
  }
  
  render(scene: SceneData): void {
    // Send scene data to worker
    this.worker.postMessage({
      type: 'render',
      scene: this.serializeScene(scene)
    });
  }
  
  private serializeScene(scene: THREE.Scene): SceneData {
    // Convert Three.js scene to transferable data
    return {
      trees: this.serializeTrees(),
      flowers: this.serializeFlowers(),
      terrain: this.serializeTerrain(),
      lights: this.serializeLights(),
      camera: this.serializeCamera()
    };
  }
}

// renderer-worker.js
self.onmessage = function(e) {
  if (e.data.type === 'init') {
    initializeRenderer(e.data.canvas, e.data.width, e.data.height);
  } else if (e.data.type === 'render') {
    renderFrame(e.data.scene);
  }
};

function renderFrame(sceneData) {
  // Render in worker thread
  renderer.render(scene, camera);
  
  // Notify main thread
  self.postMessage({
    type: 'frame',
    frameNumber: frameCount++
  });
}
```

## 4. Technical Architecture

### 4.1 iPadOS 18.6+ Integration
```typescript
class IPadProOptimizations {
  private metalLayer: CAMetalLayer;
  private displayLink: CADisplayLink;
  
  async initialize(): Promise<void> {
    // Detect device capabilities
    const gpu = await navigator.gpu;
    
    if (gpu) {
      // Use WebGPU for M1+ chips
      this.initializeWebGPU();
    } else {
      // Fallback to optimized WebGL 2.0
      this.initializeWebGL2();
    }
    
    // ProMotion 120Hz support
    this.displayLink = CADisplayLink.displayLinkWithTarget(
      this,
      'render'
    );
    this.displayLink.preferredFramesPerSecond = 120;
    
    // P3 Wide Color Gamut
    this.canvas.colorSpace = 'display-p3';
    
    // HDR support for M1+
    if (this.supportsHDR()) {
      this.canvas.colorSpace = 'rec2020';
      this.canvas.pixelFormat = 'rgba16float';
    }
  }
  
  private initializeWebGPU(): void {
    // M1+ optimized rendering with WebGPU
    const adapter = await navigator.gpu.requestAdapter({
      powerPreference: 'high-performance'
    });
    
    this.device = await adapter.requestDevice({
      requiredFeatures: [
        'depth-clip-control',
        'timestamp-query',
        'texture-compression-bc',
        'texture-compression-etc2',
        'float32-filterable'
      ]
    });
  }
}
```

### 4.2 Rendering Pipeline
```mermaid
graph LR
    A[Learning Data] --> B[Update Calculator]
    B --> C[Scene Updates]
    C --> D[LOD Selection]
    D --> E[Frustum Culling]
    E --> F[GPU Instancing]
    F --> G[Metal Shading]
    G --> H[HDR Tone Mapping]
    H --> I[ProMotion Output]
```

### 4.2 Memory Management
```typescript
class ResourceManager {
  private textureCache: Map<string, THREE.Texture> = new Map();
  private geometryCache: Map<string, THREE.BufferGeometry> = new Map();
  private maxMemory: number = 256 * 1024 * 1024; // 256MB
  
  loadTexture(url: string): THREE.Texture {
    if (this.textureCache.has(url)) {
      return this.textureCache.get(url)!;
    }
    
    const texture = new THREE.TextureLoader().load(url);
    
    // Optimize texture
    texture.minFilter = THREE.LinearMipMapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    
    // Compress if supported
    if (this.renderer.capabilities.isWebGL2) {
      texture.format = THREE.RGBAFormat;
      texture.type = THREE.HalfFloatType;
    }
    
    this.textureCache.set(url, texture);
    this.checkMemoryUsage();
    
    return texture;
  }
  
  private checkMemoryUsage(): void {
    const usage = this.calculateMemoryUsage();
    
    if (usage > this.maxMemory) {
      // Evict least recently used
      this.evictLRU();
    }
  }
}
```

## 5. Performance Requirements

### 5.1 Hardware Requirements
- **Minimum**: iPad Pro 12.9" (5th gen) with M1 chip
- **Recommended**: iPad Pro with M1 chip or newer
- **OS**: iPadOS 18.6 or later
- **Storage**: 500MB available space
- **RAM**: 8GB minimum (M1 base model)

### 5.2 Rendering Performance
- 120 FPS on iPad Pro M1+ with ProMotion enabled
- 60 FPS minimum with all effects enabled
- Scene load time < 1 second
- Zero frame drops during animations
- Support for 2732×2048 native resolution

### 5.3 Advanced Graphics Features
- **M1 Chip**:
  - WebGL 2.0 with all extensions
  - Compute shaders for particle systems
  - Hardware-accelerated video decode
  - 16x anisotropic filtering
  
- **M2+ Chip**:
  - Real-time ray tracing for reflections
  - Mesh shaders for terrain
  - Variable rate shading
  - Hardware-accelerated machine learning

### 5.4 Resource Limits
- Maximum 1GB GPU memory allocation
- Maximum 50,000 flowers with instancing
- Maximum 200 particle systems active
- Texture atlas size: 8192×8192 with compression
- Support for 100+ light sources

## 6. Visual Design

### 6.1 Art Style
- Low-poly aesthetic with smooth shading
- Vibrant, saturated colors
- Soft shadows and ambient occlusion
- Particle effects for magical feel

### 6.2 Color Palette
```typescript
const ColorPalette = {
  tree: {
    trunk: 0x8B4513,    // Saddle brown
    leaves: 0x228B22,   // Forest green
    newGrowth: 0x90EE90 // Light green
  },
  flowers: {
    beginner: 0xFFFFE0,  // Light yellow
    intermediate: 0xFFB6C1, // Light pink
    advanced: 0xFF69B4,    // Hot pink
    mastered: 0xFFD700     // Gold
  },
  terrain: {
    grass: 0x3A5F3A,    // Dark green
    soil: 0x8B7355      // Tan
  },
  sky: {
    day: 0x87CEEB,      // Sky blue
    sunset: 0xFF6B35,   // Orange
    night: 0x191970     // Midnight blue
  }
};
```

## 7. Testing Requirements

### 7.1 Device Testing Matrix
- **Primary**: iPad Pro 12.9" M1 (2021)
- **Future**: iPad Pro M4 (2024+)
- **OS Versions**: iPadOS 18.6, 19.0 beta

### 7.2 Performance Testing
- ProMotion 120Hz consistency
- HDR rendering accuracy
- P3 color space validation
- Metal shader performance
- WebGPU compatibility
- Battery life impact (target: < 3 hours for 100% drain)

### 7.3 Visual Testing
- HDR content tone mapping
- Wide color gamut accuracy
- Variable refresh rate smoothness
- Ray tracing quality (M2+)
- Particle system at 120 FPS

## 8. Success Metrics

- **Frame Rate**: Consistent 60 FPS on target devices
- **Load Time**: < 2 seconds to interactive
- **Visual Appeal**: > 4.5/5 user rating for aesthetics
- **Motivation Impact**: 30% increase in daily engagement
- **Memory Usage**: < 200MB GPU memory

## 9. Risks & Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| Poor performance on older iPads | High | Aggressive LOD, quality settings |
| Memory pressure with many flowers | Medium | Instanced rendering, object pooling |
| Battery drain | Medium | Frame rate limiting, reduce particles |
| Motion sickness from camera | Low | Smooth transitions, optional auto-camera |

## 10. Future Enhancements

- Seasonal changes (cherry blossoms, autumn leaves)
- Weather effects (rain, snow, wind)
- Day/night cycle tied to study time
- Creatures living in the tree
- Multiplayer forest view
- AR mode for real-world projection
- Export 3D model of personal tree

## 11. AWS Device Farm Testing Strategy

### 11.1 Test Objectives
Validate 3D rendering performance, visual quality, and interaction responsiveness across iPad models, ensuring consistent 120 FPS on ProMotion displays with Metal acceleration and HDR/P3 color accuracy.

### 11.2 Test Suites

#### 11.2.1 Rendering Performance Tests
```yaml
3D_Performance_Tests:
  - test_frame_rate_consistency:
      description: "Verify stable frame rates across devices"
      devices:
        - iPad Pro 12.9 M2: "120 FPS target"
        - iPad Pro 11 M1: "120 FPS target"
        - iPad Air M1: "60 FPS target"
      scenarios:
        - idle_tree: "Static view"
        - growing_animation: "Branch growth"
        - particle_storm: "1000 particles"
        - full_forest: "50 trees visible"
      tolerance: "±5 FPS"
      
  - test_lod_transitions:
      description: "Test Level of Detail smooth transitions"
      lod_levels:
        - high: "< 10m distance"
        - medium: "10-50m distance"
        - low: "50-100m distance"
        - billboard: "> 100m distance"
      metrics:
        - No visible popping
        - Smooth fade transitions
        - Maintain 60+ FPS
      
  - test_particle_system_limits:
      description: "Test particle system performance"
      particle_counts: [100, 500, 1000, 5000, 10000]
      effects:
        - Falling petals
        - Fireflies
        - Rain
        - Magic sparkles
      target_fps: "> 60 with 5000 particles"
```

#### 11.2.2 Visual Quality Tests
```javascript
// visual-quality.test.js
describe('3D Visual Quality', () => {
  it('should render HDR colors correctly', async () => {
    if (!device.supportsHDR()) {
      pending('Device does not support HDR');
    }
    
    const scene = await render3DTree();
    const colorGamut = await measureColorGamut(scene);
    
    expect(colorGamut).toContain('P3');
    expect(scene.brightness.max).toBeGreaterThan(1000); // nits
  });
  
  it('should maintain texture quality at 4K', async () => {
    const textures = await loadTreeTextures();
    
    expect(textures.bark.resolution).toBe('2048x2048');
    expect(textures.leaves.resolution).toBe('1024x1024');
    expect(textures.flowers.resolution).toBe('512x512');
    
    const mipmapLevels = await countMipmapLevels();
    expect(mipmapLevels).toBeGreaterThan(5);
  });
  
  it('should apply post-processing effects', async () => {
    const effects = ['bloom', 'ambient_occlusion', 'depth_of_field'];
    
    for (const effect of effects) {
      await enableEffect(effect);
      const fps = await measureFPS();
      expect(fps).toBeGreaterThan(60);
    }
  });
});
```

#### 11.2.3 Metal Performance Tests
```python
# metal_performance_tests.py
class MetalPerformanceTests(unittest.TestCase):
    def test_gpu_utilization(self):
        """Test GPU usage with Metal acceleration"""
        scene = create_complex_scene()
        scene.trees = 30
        scene.flowers = 10000
        scene.particles = 5000
        
        gpu_usage = measure_gpu_utilization()
        memory_usage = measure_gpu_memory()
        
        self.assertLess(gpu_usage, 80)  # < 80% GPU
        self.assertLess(memory_usage, 200_000_000)  # < 200MB
    
    def test_compute_shader_performance(self):
        """Test Metal compute shaders for particles"""
        particle_system = MetalParticleSystem(count=10000)
        
        update_time = particle_system.update()
        self.assertLess(update_time, 2)  # < 2ms for 10k particles
    
    def test_instanced_rendering(self):
        """Test GPU instancing for flowers/leaves"""
        # Render 50,000 flowers using instancing
        flowers = create_instanced_flowers(50000)
        
        render_time = measure_render_time(flowers)
        draw_calls = count_draw_calls()
        
        self.assertLess(render_time, 16)  # < 16ms (60 FPS)
        self.assertLess(draw_calls, 10)  # Instancing reduces draw calls
```

### 11.3 Device-Specific Tests

#### 11.3.1 ProMotion Display Tests
```yaml
ProMotion_Tests:
  - test_adaptive_refresh:
      description: "Test ProMotion adaptive refresh rate"
      scenarios:
        - static_view: "Should drop to 10Hz"
        - slow_growth: "Should use 30Hz"
        - active_particles: "Should use 120Hz"
      validation:
        - Measure actual refresh rate
        - Verify smooth transitions
        - Check power consumption
        
  - test_120fps_consistency:
      description: "Maintain 120 FPS during interactions"
      interactions:
        - Camera rotation
        - Zoom in/out
        - Tree shaking
        - Petal falling
      min_fps: 118
      avg_fps: 120
```

#### 11.3.2 Memory Management Tests
```javascript
// memory-management.test.js
describe('3D Memory Management', () => {
  it('should handle texture streaming efficiently', async () => {
    const initialMemory = await getMemoryUsage();
    
    // Load high-res textures
    await loadHighResTextures();
    const peakMemory = await getMemoryUsage();
    
    // Move camera away (should unload)
    await moveCameraFar();
    await wait(2000);
    const finalMemory = await getMemoryUsage();
    
    expect(peakMemory - initialMemory).toBeLessThan(150_000_000);
    expect(finalMemory).toBeLessThan(peakMemory * 0.7);
  });
  
  it('should manage forest view memory', async () => {
    const forest = await createForest(50); // 50 trees
    const memory = await getGPUMemory();
    
    expect(memory).toBeLessThan(300_000_000); // < 300MB
  });
});
```

### 11.4 Interaction Tests

#### 11.4.1 Touch Gesture Tests
```python
def test_camera_controls():
    """Test smooth camera movement with touch"""
    scene = load_3d_scene()
    
    # Test pinch zoom
    perform_pinch_gesture(start_distance=100, end_distance=50)
    assert scene.camera.zoom == 2.0
    
    # Test rotation
    perform_swipe(direction='horizontal', distance=100)
    assert abs(scene.camera.rotation_y - 45) < 5
    
    # Test pan
    perform_two_finger_drag(distance=(50, 50))
    assert scene.camera.position != (0, 0, 0)
    
    # Verify smoothness
    fps_during_interaction = measure_fps_during_gestures()
    assert fps_during_interaction > 60
```

#### 11.4.2 Animation Tests
```yaml
Animation_Tests:
  - test_tree_growth:
      description: "Test smooth tree growth animation"
      growth_stages:
        - seedling: "0-10% progress"
        - sapling: "10-30% progress"
        - young_tree: "30-60% progress"
        - mature_tree: "60-100% progress"
      animations:
        - Branch extension
        - Leaf sprouting
        - Flower blooming
        - Particle effects
      smoothness: "No frame drops during transitions"
      
  - test_seasonal_transitions:
      description: "Test season change animations"
      seasons: [spring, summer, autumn, winter]
      transition_time: "5 seconds"
      effects:
        - Color interpolation
        - Leaf falling (autumn)
        - Snow accumulation (winter)
        - Blossom spawning (spring)
```

### 11.5 Test Scenarios

#### 11.5.1 Progress Milestone Tests
```javascript
// milestone-visualization.test.js
describe('Progress Milestones', () => {
  it('should trigger celebrations at milestones', async () => {
    const milestones = [10, 25, 50, 100, 250, 500, 1000];
    
    for (const wordCount of milestones) {
      await simulateWordsLearned(wordCount);
      
      const celebration = await getCelebrationEffect();
      expect(celebration).toBeDefined();
      expect(celebration.particles).toBeGreaterThan(100);
      expect(celebration.duration).toBeGreaterThan(3000);
      
      // Verify performance during celebration
      const fps = await measureFPS();
      expect(fps).toBeGreaterThan(60);
    }
  });
  
  it('should grow tree based on progress', async () => {
    const progress = [
      { words: 0, height: 0.5 },
      { words: 100, height: 2.0 },
      { words: 500, height: 5.0 },
      { words: 1000, height: 8.0 }
    ];
    
    for (const stage of progress) {
      await setWordsLearned(stage.words);
      const treeHeight = await measureTreeHeight();
      expect(Math.abs(treeHeight - stage.height)).toBeLessThan(0.5);
    }
  });
});
```

### 11.6 Test Data Generation
```typescript
// 3d-test-data.ts
export class Visualization3DTestData {
  static generateProgressData() {
    return {
      wordsLearned: 500,
      accuracy: 0.87,
      streakDays: 15,
      totalSessions: 120,
      achievements: ['first_100', 'week_streak', 'perfect_session'],
      treeStage: 'young_tree',
      flowerCount: 50,
      seasonalModifier: 'spring'
    };
  }
  
  static generateStressTestScene() {
    return {
      trees: 50,
      flowers: 50000,
      particles: 10000,
      lights: 5,
      postProcessing: ['bloom', 'ssao', 'dof'],
      textures: '4K',
      shadows: 'high'
    };
  }
}
```

### 11.7 Device Farm Configuration
```json
{
  "name": "3D_Visualization_Test_Pool",
  "description": "iPads for 3D rendering tests",
  "rules": [
    {
      "attribute": "MODEL",
      "operator": "IN",
      "value": [
        "iPad Pro 12.9 (6th generation)",
        "iPad Pro 12.9 (5th generation)",
        "iPad Pro 11 (4th generation)",
        "iPad Pro 11 (3rd generation)",
        "iPad Air (5th generation)"
      ]
    },
    {
      "attribute": "CAPABILITY",
      "operator": "CONTAINS",
      "value": "metal"
    }
  ]
}
```

### 11.8 Success Criteria
| Metric | Target | Critical |
|--------|--------|----------|
| Frame Rate (ProMotion) | 120 FPS | 60 FPS |
| Frame Rate (Standard) | 60 FPS | 30 FPS |
| GPU Usage | < 70% | < 90% |
| GPU Memory | < 200MB | < 300MB |
| Draw Calls | < 100 | < 200 |
| Texture Memory | < 150MB | < 250MB |
| Load Time | < 2s | < 5s |
| LOD Transitions | Smooth | No popping |
| Particle Limit | 10,000 | 5,000 |
| Battery (1hr) | < 10% | < 15% |

### 11.9 Stress Testing
```python
# stress_test_3d.py
def test_extended_rendering_session():
    """Test 3-hour continuous 3D rendering"""
    scene = create_max_complexity_scene()
    
    metrics = []
    for hour in range(3):
        hour_metrics = {
            'fps': [],
            'gpu_temp': [],
            'memory': [],
            'crashes': 0
        }
        
        for minute in range(60):
            try:
                # Animate scene
                scene.update()
                scene.render()
                
                hour_metrics['fps'].append(get_fps())
                hour_metrics['gpu_temp'].append(get_gpu_temperature())
                hour_metrics['memory'].append(get_memory_usage())
                
                # Random interactions
                if minute % 5 == 0:
                    perform_random_camera_movement()
                if minute % 10 == 0:
                    trigger_particle_effect()
                    
            except Exception as e:
                hour_metrics['crashes'] += 1
        
        metrics.append(hour_metrics)
    
    # Verify stability
    for hour_data in metrics:
        assert min(hour_data['fps']) > 30
        assert max(hour_data['gpu_temp']) < 80  # Celsius
        assert hour_data['crashes'] == 0
```

### 11.10 Continuous Integration
```yaml
name: 3D Visualization Tests
on:
  push:
    paths:
      - 'src/visualization/**'
      - 'src/shaders/**'
      - 'tests/3d/**'
  schedule:
    - cron: '0 6 * * *'  # Daily at 6 AM

jobs:
  visualization-tests:
    runs-on: ubuntu-latest
    steps:
      - name: Schedule 3D Test Suite
        run: |
          aws devicefarm schedule-run \
            --project-arn ${{ secrets.PROJECT_ARN }} \
            --device-pool-arn ${{ secrets.VISUALIZATION_POOL_ARN }} \
            --test-package-arn ${{ secrets.VISUALIZATION_TEST_ARN }} \
            --name "3D Visualization - ${{ github.sha }}"
```