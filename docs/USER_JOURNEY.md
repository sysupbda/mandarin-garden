# Taiwan Mandarin Learning System - Complete User Journey

## Table of Contents
1. [Overview](#overview)
2. [Journey A: Web Landing Page Discovery](#journey-a-web-landing-page-discovery)
3. [Journey B: App Store Discovery](#journey-b-app-store-discovery)
4. [Backend Orchestration](#backend-orchestration)
5. [Cross-Platform Continuity](#cross-platform-continuity)
6. [Technical Implementation](#technical-implementation)

## Overview

The Taiwan Mandarin Learning System provides two primary entry points for users:
- **Web Journey**: Discovery through website → Web trial → Registration → iOS app download
- **App Journey**: App Store discovery → iOS app download → In-app registration

Both journeys converge into a unified learning experience with voice-controlled games, personalized scheduling, and 3D progress visualization.

## Journey A: Web Landing Page Discovery

### Step 1: Landing Page Arrival

**URL**: `https://taiwan-mandarin.com`

Users arrive via:
- Search engines (SEO optimized for "ADHD language learning", "Taiwan Mandarin")
- Social media advertisements
- Word-of-mouth referrals
- Educational resource directories

**Landing Page Elements**:
```html
<!-- Hero Section -->
<section class="hero">
  <h1>Taiwan Mandarin Garden 🌸</h1>
  <h2>Learn Mandarin Through Voice-Controlled Games</h2>
  <p>Designed specifically for ADHD learners</p>
  
  <div class="cta-buttons">
    <button class="try-now">Try Now - No Login Required</button>
    <button class="download-ios">Download for iPad</button>
  </div>
  
  <div class="features">
    • Voice-controlled gameplay
    • 3D progress visualization
    • Authentic Taiwan pronunciation
    • 5-minute micro-sessions
  </div>
</section>
```

### Step 2: Instant Trial Experience

**No Registration Required**

When user clicks "Try Now", the web app immediately presents:

```javascript
// Trial word group: Basic greetings
const trialWords = [
  {
    traditional: "你好",
    simplified: "你好",
    bopomofo: "ㄋㄧˇ ㄏㄠˇ",
    pinyin: "nǐ hǎo",
    english: "Hello",
    audioUrl: "/audio/ni-hao-tw.mp3"
  },
  {
    traditional: "謝謝",
    bopomofo: "ㄒㄧㄝˋ ㄒㄧㄝˋ",
    pinyin: "xiè xiè",
    english: "Thank you"
  },
  // ... more trial words
];
```

**User Interaction Flow**:

1. **Audio Playback**: System plays "你好" with Taiwan accent
2. **Visual Guide**: Shows tone markers and mouth position hints
3. **First Attempt**: 
   - User holds microphone button
   - Says "nee how" (incorrect tones)
   - System shows 65% accuracy with yellow indicator
4. **Feedback**: 
   - Tone graph displays expected vs actual
   - Hint: "Try raising your voice on 'hǎo'"
5. **Retry**: 
   - User attempts with correct tones
   - 92% accuracy - green indicator
   - Confetti animation plays

### Step 3: Trial Completion & Registration Prompt

After completing 5 trial words:

```
┌─────────────────────────────────────────┐
│  Excellent Progress! 🎉                │
│                                         │
│  You learned: 5 words                  │
│  Average accuracy: 78%                 │
│  Best pronunciation: 你好 (92%)        │
│                                         │
│  Create a free account to:             │
│  ✓ Save your progress forever          │
│  ✓ Unlock voice-controlled games       │
│  ✓ Grow your personal 3D garden        │
│  ✓ Access 5000+ words                  │
│                                         │
│  [Sign Up with Email]                  │
│  [Continue with Apple]                 │
│  [Continue with Google]                │
│                                         │
│  Already have an account? [Sign In]    │
└─────────────────────────────────────────┘
```

### Step 4: Registration Process

**Data Collection**:
```yaml
Registration Form:
  email: user@example.com
  password: ********
  confirm_password: ********
  
  # Personalization
  source_languages:
    - [x] English
    - [x] French
    - [ ] German
    - [ ] Persian
  
  learning_goal:
    ( ) Conversational - Daily communication
    (•) Business - Professional vocabulary
    ( ) Travel - Tourism essentials
    ( ) Culture - Deep cultural understanding
  
  time_commitment:
    ( ) 5 minutes/day
    (•) 15 minutes/day
    ( ) 30+ minutes/day
```

**Backend Processing**:
```mermaid
sequenceDiagram
    participant Browser
    participant WebApp
    participant AuthService
    participant Cognito
    participant NATS
    participant DynamoDB
    
    Browser->>WebApp: Submit registration
    WebApp->>AuthService: POST /auth/register
    AuthService->>Cognito: Create user account
    AuthService->>NATS: Provision user namespace
    AuthService->>DynamoDB: Initialize user profile
    AuthService->>WebApp: Return JWT + credentials
    WebApp->>Browser: Show welcome screen
```

### Step 5: Personalization Through Journaling

**Interest Capture Interface**:
```
┌─────────────────────────────────────────┐
│  Tell us about yourself 📝             │
│                                         │
│  What brings you to learn Mandarin?    │
│  ┌───────────────────────────────────┐ │
│  │ I love Taiwanese food and want    │ │
│  │ to order in restaurants when I    │ │
│  │ visit Taiwan next year...         │ │
│  └───────────────────────────────────┘ │
│                                         │
│  Or select your interests:             │
│  [🍜 Food] [🏮 Culture] [💼 Business] │
│  [🎮 Gaming] [🎨 Art] [📚 Literature]  │
│  [Selected: Food, Culture]             │
│                                         │
│  [Continue →]                          │
└─────────────────────────────────────────┘
```

**LLM Processing for Personalization**:
```python
async def analyze_user_interests(journal_entry: str, selected_tags: List[str]):
    # Send to LLM for analysis
    prompt = f"""
    User journal: {journal_entry}
    Interests: {', '.join(selected_tags)}
    
    Extract relevant Mandarin vocabulary categories and 
    prioritize learning topics for this user.
    Focus on Taiwan-specific vocabulary.
    """
    
    response = await llm_service.analyze(prompt)
    
    # Returns prioritized vocabulary
    return {
        "priority_categories": ["restaurant", "food_ordering", "taiwanese_dishes"],
        "suggested_words": [
            {"word": "餐廳", "reason": "restaurant - directly mentioned"},
            {"word": "菜單", "reason": "menu - needed for ordering"},
            {"word": "滷肉飯", "reason": "taiwanese dish - cultural interest"},
            # ... more personalized suggestions
        ]
    }
```

### Step 6: First Real Learning Session

**Session Configuration Based on Profile**:
```javascript
// Generated session based on interests
const personalizedSession = {
  theme: "Ordering Food in Taiwan",
  duration: 300, // 5 minutes
  words: [
    {
      word: "餐廳",
      pinyin: "cān tīng",
      meaning: "restaurant",
      context: "我們去餐廳吃飯", // Let's go to a restaurant to eat
      difficulty: 1
    },
    // ... 9 more words
  ]
};
```

**Learning Interface**:
```
┌─────────────────────────────────────────┐
│  Today's Focus: Restaurant Basics 🍜   │
│  Word 1 of 10 | 5:00 remaining         │
│                                         │
│         餐廳                           │
│       cān tīng                         │
│      (restaurant)                      │
│                                         │
│  [Audio wave visualization playing]    │
│     ∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿               │
│                                         │
│  Context: 我們去餐廳吃飯                │
│  "Let's go to a restaurant to eat"     │
│                                         │
│  [🎤 Hold to Practice]                 │
│                                         │
│  Your attempt: ████████░░ 84%          │
│  Tone: ✓ ✗  |  Consonants: ✓ ✓        │
└─────────────────────────────────────────┘
```

### Step 7: Voice-Controlled Game Experience

**Voice Snake Game During Practice**:
```
Game State During Pronunciation:
┌─────────────────────────────────────────┐
│  Voice Snake 🐍                        │
│                                         │
│  ╔═══════════════════════════════════╗ │
│  ║        🍎                          ║ │
│  ║         ↑ Say: 好吃 (hǎo chī)     ║ │
│  ║     🐍═══╝                         ║ │
│  ║                                    ║ │
│  ╚═══════════════════════════════════╝ │
│                                         │
│  Movement Control:                     │
│  Your pronunciation = Snake speed      │
│  Current accuracy: 73% = Slow motion   │
│                                         │
│  Perfect streak: 0 | Best: 3           │
└─────────────────────────────────────────┘
```

**Pronunciation-to-Movement Mapping**:
- **0-60% accuracy**: Snake doesn't move (struggles in place)
- **60-70% accuracy**: 30% movement speed
- **70-80% accuracy**: 60% movement speed  
- **80-90% accuracy**: Normal movement
- **90-95% accuracy**: 150% speed + particle trail
- **95%+ accuracy**: 200% speed + rainbow effects

### Step 8: Session Completion & 3D Garden

**Post-Session Summary**:
```
┌─────────────────────────────────────────┐
│  Session Complete! 🎊                  │
│                                         │
│  Duration: 5:00                        │
│  Words Practiced: 10                   │
│  New Words Learned: 6                  │
│  Words Reviewed: 4                     │
│                                         │
│  Performance:                          │
│  Average Accuracy: 87%                 │
│  Perfect Pronunciations: 4 🌟          │
│  Best Streak: 3 in a row              │
│                                         │
│  XP Earned: 450                       │
│  Flowers Earned: 10 🌸                │
│                                         │
│  [View Your Garden →]                  │
└─────────────────────────────────────────┘
```

**3D Garden Visualization**:
```
┌─────────────────────────────────────────┐
│  Your Learning Garden                  │
│                                         │
│           🌳  <- Tree grows            │
│          /║\     (New branch!)         │
│         / ║ \                          │
│        /  ║  \                         │
│       /___|___\                        │
│          |||                           │
│                                         │
│  🌸 🌺 🌼 🌻 🌷 🌸 🌺 🌼 🌻 🌷        │
│  (10 new flowers added)                │
│                                         │
│  ┌─ Statistics Overlay ──────────────┐ │
│  │ Total Words: 16                   │ │
│  │ This Week: +10                    │ │
│  │ Daily Streak: 🔥 1                │ │
│  │ Garden Age: Day 1                 │ │
│  │ Next Session: in 3 hours          │ │
│  └───────────────────────────────────┘ │
│                                         │
│  [Download iOS App for Full Experience]│
└─────────────────────────────────────────┘
```

---

## Journey B: App Store Discovery

### Step 1: App Store Discovery

**Discovery Methods**:
- Search: "Mandarin learning", "ADHD language app", "Taiwan Chinese"
- Browse: Education category, Editor's Choice
- Recommendations: Based on other language apps

**App Store Listing**:
```
┌─────────────────────────────────────────┐
│ Taiwan Mandarin Garden                 │
│ Learn Through Voice-Controlled Games   │
│                                         │
│ Anthropic Inc.          4+             │
│ ⭐⭐⭐⭐⭐ 4.8 (2,341 Ratings)          │
│ #3 in Education                        │
│                                         │
│ [    GET    ]     Offers In-App        │
│                   Purchases            │
│                                         │
│ Screenshots:                           │
│ [Garden] [Games] [Learning] [Stats]   │
│                                         │
│ Description:                           │
│ Learn Mandarin with a Taiwan accent   │
│ through innovative voice-controlled    │
│ games. Designed for ADHD learners...  │
│                                         │
│ What's New - Version 2.1:             │
│ • Enhanced voice recognition          │
│ • New 3D garden environments          │
│ • 500+ new vocabulary words           │
└─────────────────────────────────────────┘
```

### Step 2: App Download & Installation

**System Requirements Check**:
```swift
// Automatic compatibility verification
let device = UIDevice.current
let isCompatible = device.userInterfaceIdiom == .pad && 
                   device.systemVersion >= "18.6"

if !isCompatible {
    showAlert("This app is optimized for iPad Pro with iOS 18.6+")
}
```

**First Launch Experience**:
```
┌─────────────────────────────────────────┐
│                                         │
│         🌸 Taiwan Mandarin Garden      │
│                                         │
│     Learn Mandarin Through Voice       │
│                                         │
│         [Start Learning]               │
│         [I Have an Account]            │
│                                         │
└─────────────────────────────────────────┘
```

### Step 3: iOS Trial Experience

**Immediate Trial (No Registration)**:
```swift
// Trial mode initialization
struct TrialExperience {
    let words = ["你好", "謝謝", "再見", "好", "不好"]
    let allowedSessions = 1
    let features = [
        "basic_pronunciation",
        "instant_feedback",
        "simple_animations"
    ]
}
```

**First Word Presentation**:
```
┌─────────────────────────────────────────┐
│  Let's try your first word! 🎯         │
│                                         │
│         你好                           │
│        nǐ hǎo                          │
│       (Hello)                          │
│                                         │
│    [Tap to hear 🔊]                    │
│                                         │
│    [🎤 Hold to speak]                  │
│                                         │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━         │
│  Ready when you are!                   │
└─────────────────────────────────────────┘
```

**iOS-Specific Features During Trial**:
- Haptic feedback on correct pronunciation
- ProMotion 120Hz smooth animations
- Spatial audio for directional learning
- Face ID attention detection for engagement

### Step 4: Trial Completion & Registration

**Conversion Screen**:
```
┌─────────────────────────────────────────┐
│  Fantastic Start! 🌟                   │
│                                         │
│  You've completed the trial:           │
│  • 5 words learned                     │
│  • 76% average accuracy                │
│  • Ready for more!                     │
│                                         │
│  Create your free account to unlock:   │
│  ✓ Unlimited vocabulary                │
│  ✓ Voice-controlled games              │
│  ✓ Your personal 3D garden             │
│  ✓ Progress sync across devices        │
│  ✓ Offline learning mode               │
│                                         │
│  [Sign in with Apple]                  │
│  [Sign up with Email]                  │
│  [Restore Purchase]                    │
│                                         │
│  Privacy Policy | Terms of Service     │
└─────────────────────────────────────────┘
```

### Step 5: iOS Native Registration

**Sign in with Apple (Preferred)**:
```swift
// Native Apple Sign In
func handleAppleSignIn() {
    let request = ASAuthorizationAppleIDProvider().createRequest()
    request.requestedScopes = [.fullName, .email]
    
    let controller = ASAuthorizationController(authorizationRequests: [request])
    controller.delegate = self
    controller.performRequests()
}

// Biometric Setup
func setupBiometrics() {
    let context = LAContext()
    if context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) {
        UserDefaults.standard.set(true, forKey: "biometricsEnabled")
    }
}
```

**Permission Requests**:
```swift
// Microphone permission (Required)
AVAudioSession.sharedInstance().requestRecordPermission { granted in
    if !granted {
        showMicrophoneRequiredAlert()
    }
}

// Notification permission (Optional)
UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound]) { granted, _ in
    if granted {
        schedulelearningReminders()
    }
}
```

### Step 6: Personalized Onboarding

**Interest Selection (Native iOS UI)**:
```swift
// Native collection view for interest selection
struct InterestCell: UICollectionViewCell {
    let interests = [
        Interest(emoji: "🍜", title: "Food", id: "food"),
        Interest(emoji: "🏮", title: "Culture", id: "culture"),
        Interest(emoji: "💼", title: "Business", id: "business"),
        Interest(emoji: "🎮", title: "Gaming", id: "gaming"),
        Interest(emoji: "📱", title: "Tech", id: "technology"),
        Interest(emoji: "🎨", title: "Art", id: "art")
    ]
}
```

**Learning Schedule Setup**:
```
┌─────────────────────────────────────────┐
│  When would you like to practice? ⏰   │
│                                         │
│  Morning    [07:00]                    │
│  Lunch      [12:30]                    │
│  Evening    [19:00]                    │
│                                         │
│  Session Length:                       │
│  ● 5 minutes (Recommended for ADHD)    │
│  ○ 10 minutes                          │
│  ○ 15 minutes                          │
│                                         │
│  [Set Schedule]                        │
└─────────────────────────────────────────┘
```

### Step 7: iOS Learning Session

**Enhanced Mobile Experience**:
```swift
// Full-screen immersive mode
override var prefersStatusBarHidden: Bool { return true }
override var prefersHomeIndicatorAutoHidden: Bool { return true }

// Landscape orientation for games
override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
    return .landscape
}
```

**Pronunciation Practice Interface**:
```
┌─────────────────────────────────────────┐
│         餐廳 (cān tīng)                │
│         Restaurant                      │
│                                         │
│    ┌─────────────────────────────┐    │
│    │   Tone Visualization        │    │
│    │     ˧˥  ˧˥                  │    │
│    │    ╱    ╱                   │    │
│    │   ╱    ╱                    │    │
│    │  cān  tīng                  │    │
│    └─────────────────────────────┘    │
│                                         │
│  Your Attempt:                         │
│  ┌─────────────────────────────┐      │
│  │ ████████████████░░░░ 84%    │      │
│  └─────────────────────────────┘      │
│                                         │
│  Tone: ✓ ✗  |  Clarity: ✓ ✓           │
│                                         │
│    [🎤 Hold to Practice]               │
│                                         │
│  (Haptic feedback on hold)             │
└─────────────────────────────────────────┘
```

### Step 8: Voice-Controlled Game (iPad Optimized)

**Voice Snake - Full Screen Game**:
```swift
// Metal-accelerated rendering for 120fps
class VoiceSnakeGame: MTKView {
    private let commandQueue: MTLCommandQueue
    private let pipelineState: MTLRenderPipelineState
    
    // Game state updated by voice input
    var snakeSpeed: Float = 0.0 {
        didSet {
            updateParticleEffects()
        }
    }
    
    func updateFromPronunciation(accuracy: Float) {
        switch accuracy {
        case 0..<0.6:
            snakeSpeed = 0.0
            showStruggleAnimation()
        case 0.6..<0.8:
            snakeSpeed = 0.5
        case 0.8..<0.95:
            snakeSpeed = 1.0
        case 0.95...1.0:
            snakeSpeed = 2.0
            showBoostEffects()
        default:
            snakeSpeed = 0.0
        }
    }
}
```

**Game Visual During Play**:
```
┌─────────────────────────────────────────┐
│  Voice Snake Adventure                 │
│  ╔═══════════════════════════════════╗ │
│  ║                 🍎                 ║ │
│  ║                 ↑                  ║ │
│  ║           Say: 好吃                ║ │
│  ║             (hǎo chī)              ║ │
│  ║                                    ║ │
│  ║     🐍══════════╗                 ║ │
│  ║                 ║                  ║ │
│  ║                 ╚══                ║ │
│  ╚═══════════════════════════════════╝ │
│                                         │
│  Accuracy: ████████░░░░ 73%           │
│  Speed: SLOW                           │
│  Score: 1,250                          │
│  Combo: x2                             │
└─────────────────────────────────────────┘
```

### Step 9: 3D Garden Review (iPad Pro M1+)

**Leveraging Hardware Capabilities**:
```swift
// Check for M1+ chip
let isM1OrNewer = checkForAppleSilicon()

if isM1OrNewer {
    // Enable premium graphics
    enableRayTracing()
    setParticleCount(50000)
    enableHDRRendering()
} else {
    // Standard graphics
    setParticleCount(5000)
}
```

**3D Garden Visualization**:
```
Full iPad Pro Display (2732 x 2048):
┌─────────────────────────────────────────┐
│                                         │
│         Your Learning Garden           │
│               Day 1                     │
│                                         │
│              🌳                        │
│             ╱║╲                        │
│            ╱ ║ ╲  <- New branch!       │
│           ╱  ║  ╲                      │
│          ╱   ║   ╲                     │
│         ╱____║____╲                    │
│             |||                        │
│                                         │
│   🌸 🌺 🌼 🌻 🌷 🌸 🌺 🌼 🌻 🌷 🌸    │
│         (Particles floating)           │
│                                         │
│  ┌─────────────────────────────────┐  │
│  │ Today's Progress                │  │
│  │ ▓▓▓▓▓▓▓▓░░ 80%                │  │
│  │                                 │  │
│  │ Words Learned: 16               │  │
│  │ Perfect: 6                      │  │
│  │ Accuracy: 87%                   │  │
│  │ Streak: 🔥 1 day                │  │
│  │                                 │  │
│  │ Tree Height: 1.2m               │  │
│  │ Flowers: 16                     │  │
│  │ Next Reward: 4 words away       │  │
│  └─────────────────────────────────┘  │
│                                         │
│  [Continue Learning] [Share] [Stats]   │
└─────────────────────────────────────────┘
```

---

## Backend Orchestration

### Real-Time Event Processing

**NATS Event Flow**:
```yaml
# User learning events
learning.user123.word.started:
  word_id: "word_456"
  timestamp: 1234567890
  device_id: "ipad_pro"

learning.user123.word.attempted:
  word_id: "word_456"
  pronunciation_accuracy: 0.73
  attempt_number: 1
  audio_sample: "base64_encoded_audio"

learning.user123.word.completed:
  word_id: "word_456"
  final_accuracy: 0.87
  attempts: 3
  time_spent_ms: 4500
  
progress.user123.session.completed:
  words_practiced: 10
  average_accuracy: 0.85
  xp_earned: 450
  flowers_earned: 10
```

### Intelligent Scheduling Algorithm

**Spaced Repetition with Interest Weighting**:
```python
class SchedulingService:
    async def generate_next_session(self, user_id: str) -> Session:
        # 1. Get user profile and interests
        profile = await self.get_user_profile(user_id)
        interests = profile.interests  # ['food', 'culture']
        
        # 2. Analyze recent performance
        recent_words = await self.get_recent_words(user_id, days=7)
        avg_accuracy = calculate_average_accuracy(recent_words)
        
        # 3. Apply SM-2 algorithm for review scheduling
        due_reviews = []
        for word in recent_words:
            if self.is_due_for_review(word):
                due_reviews.append(word)
        
        # 4. Select new words based on interests
        new_words = await self.select_new_words(
            interests=interests,
            difficulty=self.calculate_difficulty_level(avg_accuracy),
            count=10 - len(due_reviews)
        )
        
        # 5. Mix review (70%) and new (30%)
        session_words = due_reviews[:7] + new_words[:3]
        
        # 6. Order by progressive difficulty
        session_words.sort(key=lambda w: w.difficulty)
        
        return Session(
            words=session_words,
            theme=self.generate_theme(interests),
            duration_minutes=5
        )
    
    def is_due_for_review(self, word: Word) -> bool:
        # SM-2 algorithm implementation
        days_since_last = (datetime.now() - word.last_seen).days
        
        if word.repetition_count == 0:
            return days_since_last >= 1
        elif word.repetition_count == 1:
            return days_since_last >= 3
        elif word.repetition_count == 2:
            return days_since_last >= 7
        else:
            interval = word.easiness_factor * (word.repetition_count - 1)
            return days_since_last >= interval
```

### LLM-Powered Content Analysis

**Journal Entry Processing**:
```python
async def analyze_journal_entry(self, entry: str, user_id: str):
    # Send to Claude for analysis
    prompt = f"""
    Analyze this journal entry from a Mandarin learner:
    "{entry}"
    
    Extract:
    1. Specific vocabulary needs
    2. Cultural interests
    3. Learning goals
    4. Relevant Taiwan-specific terms
    
    Return as structured JSON.
    """
    
    response = await self.claude_api.complete(prompt)
    
    # Parse and store insights
    insights = json.loads(response)
    
    # Update user's learning profile
    await self.update_user_interests(user_id, insights)
    
    # Queue relevant vocabulary
    for word in insights['recommended_vocabulary']:
        await self.queue_word_for_user(user_id, word, priority=HIGH)
    
    return insights
```

### Progress Tracking & Analytics

**Session Analytics Pipeline**:
```python
class ProgressService:
    async def process_session_completion(self, session_data: dict):
        user_id = session_data['user_id']
        
        # Calculate metrics
        metrics = {
            'accuracy_trend': self.calculate_accuracy_trend(session_data),
            'learning_velocity': self.calculate_learning_speed(session_data),
            'retention_rate': await self.calculate_retention(user_id),
            'engagement_score': self.calculate_engagement(session_data)
        }
        
        # Update tree growth
        tree_growth = self.calculate_tree_growth(metrics)
        
        # Generate flowers based on performance
        flowers = self.calculate_flower_rewards(
            perfect_pronunciations=session_data['perfect_count'],
            streak_bonus=session_data['streak_length']
        )
        
        # Store in DynamoDB
        await self.store_progress(user_id, metrics, tree_growth, flowers)
        
        # Publish to NATS for real-time update
        await self.nats.publish(
            f"progress.{user_id}.update",
            {
                'tree_growth': tree_growth,
                'flowers_earned': flowers,
                'metrics': metrics
            }
        )
    
    def calculate_tree_growth(self, metrics: dict) -> dict:
        # Tree grows based on consistency and accuracy
        growth_rate = metrics['accuracy_trend'] * metrics['engagement_score']
        
        return {
            'height_increase': growth_rate * 0.1,  # meters
            'new_branches': 1 if growth_rate > 0.8 else 0,
            'leaf_density': min(1.0, growth_rate * 1.2)
        }
```

---

## Cross-Platform Continuity

### Web to iOS Transition

**Seamless Handoff**:
```javascript
// Web generates secure handoff token
async function generateHandoffToken() {
    const token = await fetch('/api/handoff/create', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${sessionToken}`
        },
        body: JSON.stringify({
            current_progress: getCurrentProgress(),
            device_id: 'web_browser'
        })
    });
    
    const data = await token.json();
    
    // Generate QR code with deep link
    const deepLink = `mandaringarden://handoff?token=${data.token}`;
    showQRCode(deepLink);
}
```

**iOS Receives Handoff**:
```swift
// iOS handles deep link
func handleDeepLink(_ url: URL) {
    if url.scheme == "mandaringarden" && url.host == "handoff" {
        let token = url.queryParameters["token"]
        
        // Exchange token for full credentials
        AuthService.shared.completeHandoff(token: token) { result in
            switch result {
            case .success(let credentials):
                // Sync progress from web
                syncProgress(credentials)
                // Continue where user left off
                resumeFromLastWord()
            case .failure(let error):
                showError(error)
            }
        }
    }
}
```

### iOS to Web Transition

**Generate Web Session**:
```swift
// iOS creates web session link
func createWebSessionLink() -> URL {
    let sessionToken = AuthService.shared.generateWebToken()
    let baseURL = "https://taiwan-mandarin.com/continue"
    
    var components = URLComponents(string: baseURL)!
    components.queryItems = [
        URLQueryItem(name: "token", value: sessionToken),
        URLQueryItem(name: "source", value: "ios"),
        URLQueryItem(name: "progress", value: encodeProgress())
    ]
    
    return components.url!
}
```

### Offline to Online Sync

**NATS Leaf Node Synchronization**:
```swift
// iOS offline queue management
class OfflineQueue {
    private var pendingEvents: [LearningEvent] = []
    
    func queueEvent(_ event: LearningEvent) {
        pendingEvents.append(event)
        saveToLocalStorage()
    }
    
    func syncWhenOnline() {
        NetworkMonitor.shared.onConnectionRestored = {
            for event in self.pendingEvents {
                NATSService.shared.publish(event)
            }
            self.pendingEvents.removeAll()
        }
    }
}
```

---

## Technical Implementation

### Database Schema

**DynamoDB Tables**:
```yaml
Users Table:
  PK: USER#<user_id>
  SK: PROFILE | DEVICE#<device_id> | SETTINGS
  Attributes:
    email, subscription_tier, interests,
    created_at, last_active, total_words_learned

Progress Table:
  PK: USER#<user_id>
  SK: PROGRESS#<date>
  Attributes:
    words_practiced, accuracy, time_spent,
    tree_height, flowers_earned, streak_days

Words Table:
  PK: WORD#<word_id>
  SK: META | AUDIO#<accent> | USER#<user_id>
  Attributes:
    traditional, simplified, bopomofo, pinyin,
    english, difficulty, category, frequency
```

### API Endpoints

**Core Learning APIs**:
```yaml
Authentication:
  POST /auth/register
  POST /auth/login  
  POST /auth/refresh
  DELETE /auth/logout

Learning:
  GET /api/session/next
  POST /api/pronunciation/analyze
  POST /api/word/complete
  GET /api/progress/summary

Garden:
  GET /api/garden/state
  POST /api/garden/update
  GET /api/garden/render

Sync:
  POST /api/sync/upload
  GET /api/sync/download
  GET /api/sync/conflicts
```

### Performance Optimizations

**iOS Optimizations**:
```swift
// Preload next session while user reviews garden
func preloadNextSession() {
    DispatchQueue.global(qos: .background).async {
        let nextWords = SchedulingService.shared.getNextWords(count: 10)
        
        // Preload audio files
        for word in nextWords {
            AudioService.shared.preloadAudio(for: word)
        }
        
        // Pre-render UI elements
        UIService.shared.prepareWordCards(nextWords)
    }
}

// Use Metal for 3D rendering
class GardenRenderer {
    private let device: MTLDevice
    private let commandQueue: MTLCommandQueue
    
    func renderGarden(tree: TreeModel, flowers: [Flower]) {
        // Hardware-accelerated rendering
        let renderPass = createRenderPass()
        renderPass.setVertexBuffer(tree.vertexBuffer)
        renderPass.setFragmentTexture(flowers.texture)
        renderPass.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: tree.vertexCount)
    }
}
```

### Security Measures

**Data Protection**:
```swift
// Encrypt sensitive data
extension KeychainService {
    func storeCredentials(_ credentials: Credentials) {
        let data = try! JSONEncoder().encode(credentials)
        
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: "nats_credentials",
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        ]
        
        SecItemAdd(query as CFDictionary, nil)
    }
}
```

---

## Metrics & Success Tracking

### Key Performance Indicators

**User Engagement**:
- Daily Active Users (DAU)
- Session completion rate
- Average session duration
- Words learned per session
- Pronunciation accuracy improvement

**Learning Outcomes**:
- Vocabulary retention rate (tested after 1, 3, 7, 30 days)
- Speaking confidence score
- Time to first conversation
- Cultural knowledge assessment

**Technical Metrics**:
- API response time (<100ms p99)
- Voice recognition accuracy (>95%)
- App crash rate (<0.1%)
- Offline sync success rate (>99%)

### A/B Testing Framework

**Current Experiments**:
```python
experiments = {
    "session_length": {
        "control": 5,  # 5 minutes
        "variant_a": 7,  # 7 minutes
        "variant_b": 3,  # 3 minutes
        "metric": "completion_rate"
    },
    "gamification": {
        "control": "voice_snake",
        "variant_a": "voice_pacman",
        "variant_b": "voice_tower_defense",
        "metric": "engagement_score"
    }
}
```

---

## Summary

The Taiwan Mandarin Learning System provides a comprehensive, multi-platform learning experience optimized for ADHD learners. The system seamlessly guides users from discovery through active learning, leveraging voice control, gamification, and beautiful 3D visualizations to maintain engagement and track progress. The backend orchestration ensures personalized, adaptive learning while maintaining consistency across all platforms.