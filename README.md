# 🌳 Mandarin Garden

> An immersive Taiwan Mandarin learning system with voice-controlled games and stunning 3D progress visualization, optimized for iPad Pro with ADHD-friendly features.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-iPadOS%2018.6%2B-lightgrey.svg)
![Device](https://img.shields.io/badge/device-iPad%20Pro%20M1%2B-orange.svg)
![Language](https://img.shields.io/badge/language-Taiwan%20Mandarin-green.svg)

## 🎯 Overview

Mandarin Garden is a comprehensive language learning system designed specifically for ADHD learners studying Taiwan Mandarin. It combines cutting-edge voice recognition, gamification, and beautiful 3D visualizations to create an engaging and effective learning experience.

### ✨ Key Features

- **🎮 Voice-Controlled Games**: Play Snake, Pacman, and Tower Defense using only your pronunciation
- **🌸 3D Progress Tree**: Watch your Mandarin skills grow into a beautiful tree with flowers and particles
- **🎯 ADHD-Optimized**: 5-15 minute micro-sessions with adaptive difficulty
- **🇹🇼 Taiwan-Specific**: Authentic Taiwan accent with Bopomofo (ㄅㄆㄇㄈ) support
- **📱 Offline-First**: Learn anywhere with local data persistence via NATS
- **📸 Multi-Modal Input**: Learn from journals, street audio, and menu photos

## 🏗️ Architecture

The system consists of seven integrated services:

| Service | Purpose | Key Features |
|---------|---------|--------------|
| **PRD-001** | NATS Integration | Offline persistence, cloud sync |
| **PRD-002** | Audio Playback | Taiwan accent TTS, LLM integration |
| **PRD-003** | Pronunciation Analysis | Real-time scoring, multi-engine validation |
| **PRD-004** | Intelligent Scheduling | ADHD-optimized spaced repetition |
| **PRD-005** | Content Input | OCR, transcription, journal processing |
| **PRD-006** | Voice Games | Pronunciation-controlled gameplay |
| **PRD-007** | 3D Visualization | Metal-accelerated tree growth |

## 🚀 Quick Start

### Prerequisites

- iPad Pro with M1 chip or newer
- iPadOS 18.6 or later
- Apple Developer Account ($99/year for Ad Hoc distribution)
- Node.js 20+
- Xcode 15.2+
- AWS Account (for CI/CD and Device Farm testing)

### Installation

```bash
# Clone the repository
git clone git@github.com:sysupbda/mandarin-garden.git
cd mandarin-garden

# Install dependencies
npm install

# iOS setup
cd ios && pod install && cd ..

# Configure environment
cp .env.example .env
# Add your API keys to .env

# Run development build
npm run ios
```

### Building for Your iPad

```bash
# Register your iPad's UDID
fastlane run register_device name:"My iPad Pro" udid:"YOUR_DEVICE_UDID"

# Build Ad Hoc IPA
fastlane build_adhoc

# Install on iPad via Xcode
xcrun devicectl device install app --device YOUR_DEVICE_ID build/MandarinGarden.ipa
```

## 🎮 Game Controls

All games are controlled entirely by voice pronunciation:

### Voice Snake 🐍
- Say directional words to navigate: 上(up), 下(down), 左(left), 右(right)
- Pronunciation accuracy controls speed
- Collect word beacons to grow

### Voice Pacman 👻
- Choose paths at intersections with vocabulary
- Perfect pronunciation gives speed boosts
- Chain combos for multipliers

### Voice Tower Defense 🏰
- Cast spells by pronouncing vocabulary
- Spell power scales with accuracy
- Different words for different spell types

## 🌟 Pronunciation Accuracy Mapping

| Accuracy | Movement Speed | Visual Effects |
|----------|---------------|----------------|
| 0-60% | No movement | Struggle animation |
| 60-70% | 30% speed | Basic movement |
| 70-80% | 60% speed | Smooth movement |
| 80-90% | Normal speed | Particle trail |
| 90-95% | 150% speed | Glow effect |
| 95%+ | 200% speed | Rainbow trail + fireworks |

## 🛠️ Development

### Project Structure

```
mandarin-garden/
├── src/
│   ├── services/
│   │   ├── nats/           # NATS leaf node integration
│   │   ├── audio/          # TTS and playback
│   │   ├── pronunciation/  # Analysis engines
│   │   ├── scheduling/     # Spaced repetition
│   │   ├── content/        # OCR and transcription
│   │   └── voice/          # Voice processing
│   ├── games/
│   │   ├── snake/          # Voice Snake game
│   │   ├── pacman/         # Voice Pacman game
│   │   └── tower-defense/  # Voice Tower Defense
│   └── visualization/
│       └── tree3d/         # 3D progress tree
├── ios/                    # iOS native code
├── tests/                  # Test suites
├── PRD-*.md               # Product requirement documents
└── infrastructure/         # AWS CDK for CI/CD
```

### Testing

```bash
# Run unit tests
npm test

# Run integration tests
npm run test:integration

# Run on AWS Device Farm
npm run test:device-farm

# Run performance benchmarks
npm run test:performance
```

### CI/CD Pipeline

The project uses a hybrid CI/CD approach:

1. **GitHub Actions** for quick builds and unit tests
2. **AWS CodeBuild** with macOS for production builds
3. **AWS Device Farm** for comprehensive device testing
4. **Ad Hoc distribution** for private iPad deployment

See [PRD-000-CICD-Infrastructure.md](./PRD-000-CICD-Infrastructure.md) for details.

## 📊 Performance Targets

| Metric | Target | Critical |
|--------|--------|----------|
| Voice Latency | < 100ms | < 200ms |
| Frame Rate | 120 FPS (ProMotion) | 60 FPS |
| Audio Generation | < 500ms | < 1s |
| Memory Usage | < 200MB | < 300MB |
| Battery (3hr) | < 15% | < 20% |

## 🌏 Taiwan Mandarin Features

- **Retroflex Reduction**: zh→z, sh→s, ch→c
- **Erhua Minimization**: Reduced 兒化音
- **Local Vocabulary**: 計程車 (not 出租車)
- **Bopomofo Primary**: ㄅㄆㄇㄈ before Pinyin
- **Taiwan Accent**: Authentic pronunciation rules

## 🤝 Contributing

This is currently a personal learning project, but suggestions and feedback are welcome!

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Taiwan Mandarin language resources and community
- ADHD learning research and best practices
- Open-source speech recognition projects
- The amazing iPad Pro hardware capabilities

## 📧 Contact

For questions or suggestions, please open an issue on GitHub.

---

**Made with ❤️ for Taiwan Mandarin learners with ADHD**

*Optimized for iPad Pro M1+ | Powered by voice | Visualized in 3D*