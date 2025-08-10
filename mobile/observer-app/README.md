# Taiwan Garden Observer - Mobile App

A React Native mobile application for teachers, native speakers, and friends to contribute to students' Taiwan Mandarin learning journey.

## Features

### Core Functionality
- 📱 **No Registration Required**: Access via invitation code/QR code
- 📝 **Word Contributions**: Add vocabulary with translations
- 📷 **Photo Capture**: Take photos of signs, menus, etc.
- 🎥 **Video Recording**: Record pronunciation demonstrations
- 📊 **Progress Viewing**: See student's learning progress
- 🌳 **Garden Visualization**: View student's progress garden
- 📱 **Offline Support**: Queue contributions when offline

### Platform Features
- **iOS & Android**: Native experience on both platforms
- **Push Notifications**: Updates on contribution status
- **Biometric Lock**: Optional security with Face ID/Touch ID
- **QR Code Scanner**: Quick invitation access
- **Haptic Feedback**: Tactile responses for actions

## Setup

### Prerequisites
- Node.js 18+
- React Native development environment
- iOS: Xcode 14+ and CocoaPods
- Android: Android Studio and JDK 11

### Installation

```bash
# Install dependencies
npm install

# iOS setup
cd ios && pod install && cd ..

# Android setup (if needed)
cd android && ./gradlew clean && cd ..
```

### Running the App

```bash
# Start Metro bundler
npm start

# Run on iOS
npm run ios

# Run on Android
npm run android
```

## Architecture

### Directory Structure
```
src/
├── screens/          # Screen components
├── components/       # Reusable components
├── services/         # API and external services
├── navigation/       # Navigation configuration
├── stores/          # State management (Zustand)
├── hooks/           # Custom React hooks
├── utils/           # Utility functions
└── types/           # TypeScript definitions
```

### Key Technologies
- **React Native 0.73**: Latest stable version
- **TypeScript**: Type safety
- **React Navigation 6**: Navigation
- **React Query**: Data fetching and caching
- **Zustand**: State management
- **MMKV**: Fast key-value storage
- **React Native Vision Camera**: Advanced camera features

## Offline Support

The app implements comprehensive offline support:

1. **Word Contributions**: Saved locally and synced when online
2. **Queue Management**: Automatic retry for failed requests
3. **Conflict Resolution**: Server handles duplicate submissions
4. **Progress Caching**: View cached data when offline

## Security

- **No Account Required**: Privacy-first design
- **Invitation-Based Access**: Temporary, limited permissions
- **Biometric Lock**: Optional additional security
- **Secure Storage**: Sensitive data in keychain/keystore
- **No Tracking**: No analytics or user tracking

## API Integration

The app connects to the Taiwan Garden backend:

- **Development**: `http://localhost:8080`
- **Production**: `https://api.taiwan-mandarin.com`

### Endpoints Used
- `/api/invite/validate/{code}` - Validate invitation
- `/api/observe/contribute/word/{code}` - Submit words
- `/api/observe/contribute/photo/{code}` - Upload photos
- `/api/observe/contribute/video/{code}` - Upload videos
- `/api/observe/progress/{code}` - Get student progress
- `/api/observe/garden/{code}` - Get garden state

## Building for Production

### iOS
```bash
# Build for App Store
cd ios
xcodebuild -workspace ObserverApp.xcworkspace \
  -scheme ObserverApp \
  -configuration Release \
  -archivePath ./build/ObserverApp.xcarchive \
  archive
```

### Android
```bash
# Build APK
cd android
./gradlew assembleRelease

# Build AAB for Play Store
./gradlew bundleRelease
```

## Testing

```bash
# Run unit tests
npm test

# Run E2E tests (Detox)
npm run e2e:ios
npm run e2e:android
```

## Performance Optimizations

- **Lazy Loading**: Screens loaded on demand
- **Image Optimization**: Automatic compression before upload
- **Memoization**: Prevent unnecessary re-renders
- **Batch Updates**: Group API calls when possible
- **Background Sync**: Process queue without blocking UI

## Contribution Guidelines

1. Follow the existing code style
2. Add tests for new features
3. Update documentation
4. Test on both iOS and Android
5. Ensure offline mode works

## License

Private - Taiwan Garden Project