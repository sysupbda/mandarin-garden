# 3D Garden Visualization Specification

## Overview
The 3D Garden is the central metaphor for learning progress in the Taiwan Mandarin Learning System. It provides immediate visual feedback and long-term motivation through a growing tree and accumulating flowers.

## Visual Components

### 1. The Learning Tree

#### Tree Structure
```typescript
interface TreeModel {
  trunk: {
    height: number;        // 0.5m to 10m based on total words
    thickness: number;     // 0.1m to 0.5m based on streak
    texture: TreeBarkTexture;
    rings: number;         // Age in days
  };
  
  branches: Branch[];     // Dynamic based on categories learned
  leaves: {
    count: number;         // Based on recent activity
    density: number;       // 0.0 to 1.0
    color: HSLColor;       // Seasonal variations
    animation: SwayAnimation;
  };
  
  roots: {
    visible: boolean;      // Show after 30 days
    spread: number;        // Based on vocabulary breadth
  };
}

interface Branch {
  level: number;          // Distance from trunk (1-5)
  angle: number;          // Radians from trunk
  length: number;         // Based on category mastery
  thickness: number;      // Tapers from base
  leaves: number;         // Density of leaves
  flowers: Flower[];      // Flowers on this branch
}
```

#### Growth Algorithm
```python
def calculate_tree_growth(user_stats):
    # Height grows logarithmically with total words
    height = 0.5 + math.log10(user_stats.total_words + 1) * 2.0
    
    # Thickness based on consistency
    thickness = 0.1 + (user_stats.streak_days / 365) * 0.4
    
    # New branch every 50 words in a category
    branches = []
    for category in user_stats.categories:
        if category.words_learned >= 50:
            branches.append(create_branch(category))
    
    # Leaf density based on recent activity
    days_since_last = (datetime.now() - user_stats.last_session).days
    leaf_density = max(0.3, 1.0 - (days_since_last * 0.1))
    
    return TreeGrowthUpdate(height, thickness, branches, leaf_density)
```

### 2. Flower System

#### Flower Types
```typescript
enum FlowerType {
  SAKURA = "sakura",           // Perfect pronunciation
  LOTUS = "lotus",             // Meditation/long session
  PLUM_BLOSSOM = "plum",      // Winter learning
  CHRYSANTHEMUM = "mum",       // Consistency reward
  ORCHID = "orchid",          // Rare achievement
  BASIC = "basic"             // Standard completion
}

interface Flower {
  type: FlowerType;
  position: Vector3;          // World position
  size: number;               // 0.05m to 0.15m
  color: RGBColor;
  bloomAnimation: Animation;
  earned: Date;
  reason: string;             // Why earned
}
```

#### Flower Spawning Rules
```python
def calculate_flower_rewards(session_stats):
    flowers = []
    
    # Basic flowers for completed words
    flowers.extend([
        Flower(type="basic", color=random_pastel())
        for _ in range(session_stats.words_completed)
    ])
    
    # Sakura for perfect pronunciations
    flowers.extend([
        Flower(type="sakura", color=PINK)
        for _ in range(session_stats.perfect_count)
    ])
    
    # Lotus for long focused session
    if session_stats.duration > 600:  # 10+ minutes
        flowers.append(Flower(type="lotus", color=WHITE))
    
    # Orchid for rare achievements
    if session_stats.accuracy == 1.0 and session_stats.words >= 10:
        flowers.append(Flower(type="orchid", color=PURPLE))
    
    return flowers
```

### 3. Environmental Elements

#### Sky System
```typescript
interface SkySystem {
  timeOfDay: "dawn" | "morning" | "noon" | "afternoon" | "dusk" | "night";
  weather: "clear" | "cloudy" | "misty" | "rainy";
  lighting: {
    sunPosition: Vector3;
    sunColor: RGBColor;
    ambientColor: RGBColor;
    fogDensity: number;
  };
  clouds: Cloud[];
  stars: Star[];  // Visible at night
}
```

#### Ground and Terrain
```typescript
interface Terrain {
  type: "grass" | "zen_garden" | "water_garden" | "mountain";
  size: number;  // Expands with progress
  decorations: Decoration[];
  
  grassDensity: number;
  grassHeight: number;
  grassWave: WaveAnimation;
  
  paths: Path[];  // Stone paths appear with streaks
  water: WaterFeature[];  // Unlocked features
}
```

## Rendering Pipeline

### Performance Tiers

#### Tier 1: iPad Pro M1+ (Premium)
```javascript
const premiumSettings = {
  resolution: "2732x2048",
  fps: 120,  // ProMotion
  shadows: "raytraced",
  reflections: true,
  particleCount: 50000,
  grassBlades: 100000,
  antiAliasing: "MSAA_8x",
  hdr: true,
  bloomEffect: true,
  depthOfField: true,
  volumetricLighting: true
};
```

#### Tier 2: iPad Air (Standard)
```javascript
const standardSettings = {
  resolution: "2224x1668",
  fps: 60,
  shadows: "cascaded",
  reflections: false,
  particleCount: 5000,
  grassBlades: 10000,
  antiAliasing: "FXAA",
  hdr: false,
  bloomEffect: true,
  depthOfField: false,
  volumetricLighting: false
};
```

#### Tier 3: Web Browser (Basic)
```javascript
const webSettings = {
  resolution: "1920x1080",
  fps: 30,
  shadows: "simple",
  reflections: false,
  particleCount: 1000,
  grassBlades: 0,
  antiAliasing: "none",
  hdr: false,
  bloomEffect: false,
  depthOfField: false,
  volumetricLighting: false
};
```

### Metal Shader Implementation (iOS)

```metal
// Vertex shader for tree rendering
vertex TreeVertexOut tree_vertex(
    const device TreeVertex* vertices [[buffer(0)]],
    constant TreeUniforms& uniforms [[buffer(1)]],
    uint vertexId [[vertex_id]]
) {
    TreeVertexOut out;
    TreeVertex in = vertices[vertexId];
    
    // Apply wind animation to branches and leaves
    float windStrength = uniforms.windStrength;
    float time = uniforms.time;
    
    float3 worldPos = in.position;
    if (in.isBranch || in.isLeaf) {
        float wave = sin(time * 2.0 + worldPos.y * 0.5) * windStrength;
        worldPos.x += wave * in.flexibility;
        worldPos.z += wave * 0.5 * in.flexibility;
    }
    
    out.position = uniforms.mvpMatrix * float4(worldPos, 1.0);
    out.texCoord = in.texCoord;
    out.normal = in.normal;
    
    return out;
}

// Fragment shader with lighting
fragment float4 tree_fragment(
    TreeVertexOut in [[stage_in]],
    texture2d<float> barkTexture [[texture(0)]],
    texture2d<float> leafTexture [[texture(1)]],
    constant LightingUniforms& lighting [[buffer(0)]]
) {
    float3 normal = normalize(in.normal);
    float3 lightDir = normalize(lighting.sunPosition - in.worldPosition);
    
    // Diffuse lighting
    float diffuse = max(dot(normal, lightDir), 0.0);
    
    // Sample texture
    float4 texColor = in.isLeaf ? 
        leafTexture.sample(linearSampler, in.texCoord) :
        barkTexture.sample(linearSampler, in.texCoord);
    
    // Apply lighting
    float3 color = texColor.rgb * (lighting.ambient + diffuse * lighting.sunColor);
    
    // Add rim lighting for leaves
    if (in.isLeaf) {
        float rim = 1.0 - max(dot(normal, normalize(in.viewDir)), 0.0);
        color += rim * 0.2 * lighting.sunColor;
    }
    
    return float4(color, texColor.a);
}
```

### WebGL Implementation (Browser)

```javascript
// Three.js implementation for web
class GardenRenderer {
  constructor(canvas) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    
    this.setupLighting();
    this.loadAssets();
  }
  
  createTree(treeData) {
    const trunkGeometry = new THREE.CylinderGeometry(
      treeData.thickness,
      treeData.thickness * 1.2,
      treeData.height,
      8
    );
    const trunkMaterial = new THREE.MeshPhongMaterial({
      map: this.barkTexture,
      bumpMap: this.barkBumpMap
    });
    
    const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
    
    // Add branches
    treeData.branches.forEach(branch => {
      const branchMesh = this.createBranch(branch);
      trunk.add(branchMesh);
    });
    
    // Add leaves as instanced mesh for performance
    const leafGeometry = new THREE.PlaneGeometry(0.1, 0.1);
    const leafMaterial = new THREE.MeshPhongMaterial({
      map: this.leafTexture,
      transparent: true,
      side: THREE.DoubleSide
    });
    
    const leaves = new THREE.InstancedMesh(
      leafGeometry,
      leafMaterial,
      treeData.leafCount
    );
    
    // Position leaves
    this.positionLeaves(leaves, treeData);
    trunk.add(leaves);
    
    return trunk;
  }
  
  createFlowerField(flowers) {
    const flowerGroup = new THREE.Group();
    
    // Group flowers by type for instancing
    const flowersByType = {};
    flowers.forEach(flower => {
      if (!flowersByType[flower.type]) {
        flowersByType[flower.type] = [];
      }
      flowersByType[flower.type].push(flower);
    });
    
    // Create instanced mesh for each flower type
    Object.entries(flowersByType).forEach(([type, typeFlowers]) => {
      const mesh = this.createInstancedFlowers(type, typeFlowers);
      flowerGroup.add(mesh);
    });
    
    return flowerGroup;
  }
  
  animate() {
    requestAnimationFrame(() => this.animate());
    
    // Animate wind effect
    this.time += 0.016;
    this.updateWind();
    
    // Rotate flowers slightly
    this.animateFlowers();
    
    // Update particle effects
    this.updateParticles();
    
    this.renderer.render(this.scene, this.camera);
  }
}
```

## Animation System

### Tree Growth Animation
```typescript
class TreeGrowthAnimation {
  duration: number = 2000; // 2 seconds
  easing: (t: number) => number = this.easeOutElastic;
  
  animate(fromHeight: number, toHeight: number, onUpdate: (height: number) => void) {
    const startTime = performance.now();
    const deltaHeight = toHeight - fromHeight;
    
    const frame = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / this.duration, 1);
      const easedProgress = this.easing(progress);
      
      const currentHeight = fromHeight + deltaHeight * easedProgress;
      onUpdate(currentHeight);
      
      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        this.onComplete();
      }
    };
    
    requestAnimationFrame(frame);
  }
  
  easeOutElastic(t: number): number {
    const p = 0.3;
    return Math.pow(2, -10 * t) * Math.sin((t - p / 4) * (2 * Math.PI) / p) + 1;
  }
}
```

### Flower Bloom Animation
```typescript
class FlowerBloomAnimation {
  stages = [
    { scale: 0, rotation: 0, duration: 0 },
    { scale: 0.3, rotation: 45, duration: 200 },
    { scale: 1.2, rotation: 90, duration: 400 },
    { scale: 1.0, rotation: 360, duration: 600 }
  ];
  
  bloom(flower: Flower, onComplete: () => void) {
    let stageIndex = 0;
    
    const animateStage = () => {
      if (stageIndex >= this.stages.length) {
        onComplete();
        return;
      }
      
      const stage = this.stages[stageIndex];
      
      flower.mesh.scale.setScalar(stage.scale);
      flower.mesh.rotation.y = stage.rotation * Math.PI / 180;
      
      // Add particle burst on final stage
      if (stageIndex === this.stages.length - 1) {
        this.createPollenBurst(flower.position);
      }
      
      stageIndex++;
      setTimeout(animateStage, stage.duration);
    };
    
    animateStage();
  }
}
```

## Statistics Overlay

### HUD Design
```typescript
interface GardenHUD {
  position: "top-right" | "bottom-left" | "floating";
  components: {
    dailyProgress: ProgressBar;
    statistics: StatPanel;
    achievements: AchievementToast[];
    minimap: GardenMinimap;
  };
  
  style: {
    background: "glass" | "solid" | "gradient";
    opacity: number;
    borderRadius: number;
    animation: "slide" | "fade" | "none";
  };
}

interface StatPanel {
  metrics: {
    totalWords: number;
    todayWords: number;
    accuracy: number;
    streak: number;
    treeHeight: string;
    flowerCount: number;
    gardenAge: number;
  };
  
  charts: {
    weeklyProgress: LineChart;
    accuracyTrend: LineChart;
    categoryDistribution: PieChart;
  };
}
```

### Overlay Implementation
```javascript
class GardenHUD {
  constructor(container) {
    this.container = container;
    this.createElements();
    this.setupAnimations();
  }
  
  createElements() {
    this.hudElement = document.createElement('div');
    this.hudElement.className = 'garden-hud glass-morphism';
    this.hudElement.innerHTML = `
      <div class="progress-section">
        <h3>Today's Progress</h3>
        <div class="progress-bar">
          <div class="progress-fill" style="width: 0%"></div>
        </div>
        <span class="progress-text">0%</span>
      </div>
      
      <div class="stats-grid">
        <div class="stat-item">
          <span class="stat-value">0</span>
          <span class="stat-label">Words Today</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">0%</span>
          <span class="stat-label">Accuracy</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">🔥 0</span>
          <span class="stat-label">Streak</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">0m</span>
          <span class="stat-label">Tree Height</span>
        </div>
      </div>
      
      <div class="chart-container">
        <canvas id="weekly-chart"></canvas>
      </div>
    `;
    
    this.container.appendChild(this.hudElement);
  }
  
  updateStats(stats) {
    // Animate number changes
    this.animateNumber('.stat-value:nth-child(1)', stats.wordsToday);
    this.animateNumber('.stat-value:nth-child(2)', stats.accuracy + '%');
    this.animateNumber('.stat-value:nth-child(3)', '🔥 ' + stats.streak);
    this.animateNumber('.stat-value:nth-child(4)', stats.treeHeight.toFixed(1) + 'm');
    
    // Update progress bar
    this.updateProgressBar(stats.dailyProgress);
    
    // Update chart
    this.updateWeeklyChart(stats.weeklyData);
  }
  
  animateNumber(selector, newValue) {
    const element = this.hudElement.querySelector(selector);
    const oldValue = element.textContent;
    
    // Use CSS transitions for smooth updates
    element.style.transform = 'scale(1.2)';
    element.textContent = newValue;
    
    setTimeout(() => {
      element.style.transform = 'scale(1)';
    }, 200);
  }
}
```

## Interaction Design

### Camera Controls
```javascript
class GardenCamera {
  modes = {
    OVERVIEW: { position: [0, 10, 15], target: [0, 3, 0] },
    TREE_FOCUS: { position: [5, 5, 8], target: [0, 4, 0] },
    FLOWER_LEVEL: { position: [3, 1, 5], target: [0, 0, 0] },
    CINEMATIC: { path: this.cinematicPath }
  };
  
  transitionTo(mode, duration = 1000) {
    const startPos = this.camera.position.clone();
    const startTarget = this.controls.target.clone();
    
    const endPos = new THREE.Vector3(...this.modes[mode].position);
    const endTarget = new THREE.Vector3(...this.modes[mode].target);
    
    const startTime = performance.now();
    
    const animate = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = this.easeInOutCubic(progress);
      
      this.camera.position.lerpVectors(startPos, endPos, eased);
      this.controls.target.lerpVectors(startTarget, endTarget, eased);
      
      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };
    
    requestAnimationFrame(animate);
  }
}
```

### Touch Interactions (iOS)
```swift
class GardenInteractionHandler {
    func handlePinch(_ gesture: UIPinchGestureRecognizer) {
        // Zoom in/out
        let scale = gesture.scale
        gardenRenderer.camera.zoom = clamp(
            gardenRenderer.camera.zoom * scale,
            min: 0.5,
            max: 3.0
        )
        gesture.scale = 1.0
    }
    
    func handlePan(_ gesture: UIPanGestureRecognizer) {
        // Rotate around tree
        let translation = gesture.translation(in: view)
        let rotationY = Float(translation.x) * 0.01
        let rotationX = Float(translation.y) * 0.01
        
        gardenRenderer.camera.rotate(x: rotationX, y: rotationY)
        gesture.setTranslation(.zero, in: view)
    }
    
    func handleTap(_ gesture: UITapGestureRecognizer) {
        let location = gesture.location(in: metalView)
        
        // Ray cast to detect what was tapped
        if let flower = gardenRenderer.hitTest(at: location, type: .flower) {
            showFlowerDetails(flower)
        } else if let branch = gardenRenderer.hitTest(at: location, type: .branch) {
            showCategoryProgress(branch.category)
        }
    }
}
```

## Performance Optimization

### Level of Detail (LOD)
```typescript
class LODSystem {
  levels = [
    { distance: 0, vertices: 1000, textureSize: 2048 },   // High
    { distance: 10, vertices: 500, textureSize: 1024 },   // Medium
    { distance: 20, vertices: 200, textureSize: 512 },    // Low
    { distance: 50, vertices: 50, textureSize: 256 }      // Billboard
  ];
  
  updateLOD(object: Mesh, cameraDistance: number) {
    const level = this.levels.find(l => cameraDistance >= l.distance);
    
    if (object.currentLOD !== level) {
      object.geometry = this.geometryCache[level.vertices];
      object.material.map = this.textureCache[level.textureSize];
      object.currentLOD = level;
    }
  }
}
```

### Culling System
```javascript
class FrustumCulling {
  cullFlowers(flowers, camera) {
    const frustum = new THREE.Frustum();
    const matrix = new THREE.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse
    );
    frustum.setFromProjectionMatrix(matrix);
    
    flowers.forEach(flower => {
      flower.visible = frustum.containsPoint(flower.position);
    });
  }
}
```

## Seasonal Variations

### Season System
```python
def get_season_settings(date):
    month = date.month
    
    if month in [3, 4, 5]:  # Spring
        return {
            "tree_leaves": "light_green",
            "leaf_density": 0.9,
            "special_flowers": ["sakura", "plum"],
            "ambient_color": "#FFE4E1",
            "weather_bias": "clear"
        }
    elif month in [6, 7, 8]:  # Summer
        return {
            "tree_leaves": "dark_green",
            "leaf_density": 1.0,
            "special_flowers": ["lotus", "basic"],
            "ambient_color": "#87CEEB",
            "weather_bias": "sunny"
        }
    elif month in [9, 10, 11]:  # Autumn
        return {
            "tree_leaves": "orange_red",
            "leaf_density": 0.7,
            "special_flowers": ["chrysanthemum"],
            "ambient_color": "#FFB347",
            "weather_bias": "misty"
        }
    else:  # Winter
        return {
            "tree_leaves": "brown",
            "leaf_density": 0.3,
            "special_flowers": ["plum"],
            "ambient_color": "#E0E0E0",
            "weather_bias": "cloudy"
        }
```

## Achievement Unlocks

### Special Garden Features
```typescript
interface UnlockableFeatures {
  // Unlocked at milestones
  stonePathway: { requirement: "7_day_streak", model: "pathway.glb" };
  waterFeature: { requirement: "100_words", model: "fountain.glb" };
  butterflySwarm: { requirement: "500_words", particles: "butterflies" };
  rainbowEffect: { requirement: "perfect_session", shader: "rainbow.glsl" };
  zenGarden: { requirement: "1000_words", terrain: "zen_garden" };
  
  // Seasonal unlocks
  cherryBlossoms: { requirement: "spring_100_words", particles: "sakura_fall" };
  fireflies: { requirement: "summer_night_session", particles: "fireflies" };
  autumnLeaves: { requirement: "autumn_streak", particles: "falling_leaves" };
  snowfall: { requirement: "winter_learning", particles: "snow" };
}
```

## Summary

The 3D Garden provides a rich, visually rewarding environment that grows with the user's learning journey. It leverages modern hardware capabilities while maintaining compatibility across platforms, creating an engaging and motivating experience that reflects the user's dedication and progress in learning Taiwan Mandarin.