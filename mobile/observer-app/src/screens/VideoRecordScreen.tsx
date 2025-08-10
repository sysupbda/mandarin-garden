import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Dimensions,
  Platform,
} from 'react-native';
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  useMicrophonePermission,
  VideoFile,
} from 'react-native-vision-camera';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import Video from 'react-native-video';
import { useAuthStore } from '@/stores/authStore';
import { uploadVideo } from '@services/api';
import { showContributionSuccess } from '@services/notifications';
import { compressVideo, generateThumbnail } from '@services/mediaProcessor';
import HapticFeedback from 'react-native-haptic-feedback';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  cancelAnimation,
} from 'react-native-reanimated';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const MAX_DURATION = 30; // seconds

interface RecordedVideo {
  uri: string;
  duration: number;
  thumbnail?: string;
  word: string;
}

export function VideoRecordScreen() {
  const navigation = useNavigation();
  const { invitation } = useAuthStore();
  const camera = useRef<Camera>(null);
  
  const [isRecording, setIsRecording] = useState(false);
  const [recordedVideo, setRecordedVideo] = useState<RecordedVideo | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [currentWord, setCurrentWord] = useState('');
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  
  const device = useCameraDevice('front'); // Front camera for pronunciation
  const { hasPermission: hasCameraPermission, requestPermission: requestCameraPermission } = useCameraPermission();
  const { hasPermission: hasMicPermission, requestPermission: requestMicPermission } = useMicrophonePermission();
  
  const pulseAnimation = useSharedValue(1);
  const audioAnimation = useSharedValue(0);
  const timerRef = useRef<NodeJS.Timeout>();

  useEffect(() => {
    // Request permissions on mount
    if (!hasCameraPermission) {
      requestCameraPermission();
    }
    if (!hasMicPermission) {
      requestMicPermission();
    }
  }, [hasCameraPermission, hasMicPermission]);

  useEffect(() => {
    // Cleanup timer on unmount
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  // Animated styles for recording indicator
  const recordingIndicatorStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseAnimation.value }],
  }));

  const audioLevelStyle = useAnimatedStyle(() => ({
    height: `${audioAnimation.value}%`,
  }));

  const startRecording = useCallback(async () => {
    if (!camera.current || !currentWord.trim()) {
      Alert.alert('Word Required', 'Please enter the word you want to demonstrate');
      return;
    }

    try {
      setIsRecording(true);
      setRecordingDuration(0);
      HapticFeedback.trigger('impactMedium');

      // Start pulse animation
      pulseAnimation.value = withRepeat(
        withTiming(1.3, { duration: 1000 }),
        -1,
        true
      );

      // Start recording
      camera.current.startRecording({
        onRecordingFinished: async (video: VideoFile) => {
          console.log('Recording finished:', video);
          
          // Generate thumbnail
          const thumbnail = await generateThumbnail(video.path);
          
          setRecordedVideo({
            uri: `file://${video.path}`,
            duration: video.duration || 0,
            thumbnail,
            word: currentWord,
          });
          setShowPreview(true);
        },
        onRecordingError: (error) => {
          console.error('Recording error:', error);
          Alert.alert('Recording Failed', 'Failed to record video. Please try again.');
          setIsRecording(false);
        },
      });

      // Start duration timer
      let seconds = 0;
      timerRef.current = setInterval(() => {
        seconds += 1;
        setRecordingDuration(seconds);
        
        // Auto-stop at max duration
        if (seconds >= MAX_DURATION) {
          stopRecording();
        }

        // Simulate audio level animation
        audioAnimation.value = withTiming(20 + Math.random() * 60, { duration: 100 });
      }, 1000);
    } catch (error) {
      console.error('Failed to start recording:', error);
      Alert.alert('Error', 'Failed to start recording. Please try again.');
      setIsRecording(false);
    }
  }, [camera, currentWord, pulseAnimation, audioAnimation]);

  const stopRecording = useCallback(async () => {
    if (!camera.current || !isRecording) return;

    try {
      await camera.current.stopRecording();
      setIsRecording(false);
      HapticFeedback.trigger('impactLight');

      // Stop animations
      cancelAnimation(pulseAnimation);
      pulseAnimation.value = 1;
      audioAnimation.value = 0;

      // Clear timer
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    } catch (error) {
      console.error('Failed to stop recording:', error);
    }
  }, [camera, isRecording, pulseAnimation, audioAnimation]);

  const retakeVideo = useCallback(() => {
    setRecordedVideo(null);
    setShowPreview(false);
    setRecordingDuration(0);
  }, []);

  const uploadRecording = useCallback(async () => {
    if (!recordedVideo) return;

    setIsUploading(true);
    try {
      // Compress video
      const compressed = await compressVideo(recordedVideo.uri, {
        bitrate: 800000, // 800 kbps
        maxWidth: 720,
        maxHeight: 1280,
      });

      // Convert to base64
      const response = await fetch(compressed.processedUri);
      const blob = await response.blob();
      const base64 = await blobToBase64(blob);

      // Upload
      await uploadVideo(
        invitation!.code,
        base64,
        recordedVideo.word
      );

      HapticFeedback.trigger('notificationSuccess');
      showContributionSuccess('pronunciation video');

      Alert.alert(
        'Upload Successful',
        'Your pronunciation demonstration has been uploaded!',
        [
          { text: 'Record Another', onPress: retakeVideo },
          { text: 'Done', onPress: () => navigation.goBack() },
        ]
      );
    } catch (error) {
      console.error('Upload failed:', error);
      HapticFeedback.trigger('notificationError');
      Alert.alert('Upload Failed', 'Failed to upload video. Please try again.');
    } finally {
      setIsUploading(false);
    }
  }, [recordedVideo, invitation, navigation, retakeVideo]);

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        resolve(base64.split(',')[1]);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (!device) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>No camera device found</Text>
      </View>
    );
  }

  if (!hasCameraPermission || !hasMicPermission) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Camera and microphone permissions required</Text>
        <TouchableOpacity 
          style={styles.button} 
          onPress={() => {
            requestCameraPermission();
            requestMicPermission();
          }}>
          <Text style={styles.buttonText}>Grant Permissions</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (showPreview && recordedVideo) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Review Recording</Text>
        </View>

        <Video
          source={{ uri: recordedVideo.uri }}
          style={styles.videoPreview}
          controls
          resizeMode="contain"
          paused={false}
          repeat
        />

        <View style={styles.previewInfo}>
          <Text style={styles.wordLabel}>Word Demonstrated:</Text>
          <Text style={styles.wordValue}>{recordedVideo.word}</Text>
          <Text style={styles.durationText}>
            Duration: {formatDuration(Math.floor(recordedVideo.duration))}
          </Text>
        </View>

        <View style={styles.previewActions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.retakeButton]}
            onPress={retakeVideo}
            disabled={isUploading}>
            <Icon name="refresh" size={24} color="#fff" />
            <Text style={styles.actionButtonText}>Retake</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.uploadButton]}
            onPress={uploadRecording}
            disabled={isUploading}>
            {isUploading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Icon name="cloud-upload" size={24} color="#fff" />
                <Text style={styles.actionButtonText}>Upload</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Camera
        ref={camera}
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={true}
        video={true}
        audio={true}
      />

      {/* Header */}
      <View style={styles.topContainer}>
        <TouchableOpacity
          style={styles.closeButton}
          onPress={() => navigation.goBack()}>
          <Icon name="close" size={24} color="#fff" />
        </TouchableOpacity>

        <View style={styles.wordInputContainer}>
          <Text style={styles.wordInputLabel}>Word to demonstrate:</Text>
          <TextInput
            style={styles.wordInput}
            value={currentWord}
            onChangeText={setCurrentWord}
            placeholder="e.g., 你好"
            placeholderTextColor="rgba(255, 255, 255, 0.5)"
            editable={!isRecording}
          />
        </View>
      </View>

      {/* Recording Indicator */}
      {isRecording && (
        <View style={styles.recordingIndicatorContainer}>
          <Animated.View style={[styles.recordingDot, recordingIndicatorStyle]} />
          <Text style={styles.recordingText}>Recording</Text>
          <Text style={styles.timerText}>{formatDuration(recordingDuration)}</Text>
        </View>
      )}

      {/* Audio Level Indicator */}
      {isRecording && (
        <View style={styles.audioLevelContainer}>
          <View style={styles.audioLevelBar}>
            <Animated.View style={[styles.audioLevelFill, audioLevelStyle]} />
          </View>
          <Text style={styles.audioLevelLabel}>Audio Level</Text>
        </View>
      )}

      {/* Word Display */}
      {currentWord && !isRecording && (
        <View style={styles.wordDisplayContainer}>
          <Text style={styles.wordDisplayLabel}>Say this word clearly:</Text>
          <Text style={styles.wordDisplayText}>{currentWord}</Text>
        </View>
      )}

      {/* Bottom Controls */}
      <View style={styles.bottomControls}>
        <View style={styles.durationIndicator}>
          <Text style={styles.durationText}>
            {isRecording ? `${MAX_DURATION - recordingDuration}s remaining` : `Max ${MAX_DURATION}s`}
          </Text>
        </View>

        <TouchableOpacity
          style={[
            styles.recordButton,
            isRecording && styles.recordButtonActive,
          ]}
          onPress={isRecording ? stopRecording : startRecording}
          disabled={!currentWord.trim()}>
          <View style={[
            styles.recordButtonInner,
            isRecording && styles.recordButtonInnerActive,
          ]} />
        </TouchableOpacity>

        <View style={styles.tipContainer}>
          <Icon name="info" size={16} color="rgba(255, 255, 255, 0.7)" />
          <Text style={styles.tipText}>Speak clearly and slowly</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  errorText: {
    color: '#fff',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 20,
  },
  button: {
    backgroundColor: '#10B981',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  header: {
    backgroundColor: '#10B981',
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    paddingBottom: 15,
    paddingHorizontal: 20,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  topContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    paddingHorizontal: 20,
    zIndex: 1,
  },
  closeButton: {
    width: 44,
    height: 44,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  wordInputContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 12,
    padding: 15,
  },
  wordInputLabel: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    marginBottom: 8,
  },
  wordInput: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '600',
    borderBottomWidth: 2,
    borderBottomColor: '#10B981',
    paddingVertical: 5,
  },
  recordingIndicatorContainer: {
    position: 'absolute',
    top: screenHeight * 0.3,
    alignSelf: 'center',
    alignItems: 'center',
  },
  recordingDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    marginBottom: 10,
  },
  recordingText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 5,
  },
  timerText: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
  },
  audioLevelContainer: {
    position: 'absolute',
    right: 20,
    top: '40%',
    alignItems: 'center',
  },
  audioLevelBar: {
    width: 6,
    height: 100,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  audioLevelFill: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#10B981',
    borderRadius: 3,
  },
  audioLevelLabel: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 10,
    marginTop: 8,
    transform: [{ rotate: '-90deg' }],
    width: 80,
  },
  wordDisplayContainer: {
    position: 'absolute',
    top: '45%',
    alignSelf: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: 30,
    paddingVertical: 20,
    borderRadius: 12,
  },
  wordDisplayLabel: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    marginBottom: 10,
  },
  wordDisplayText: {
    color: '#fff',
    fontSize: 36,
    fontWeight: 'bold',
  },
  bottomControls: {
    position: 'absolute',
    bottom: 30,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  durationIndicator: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: 20,
  },
  durationText: {
    color: '#fff',
    fontSize: 14,
  },
  recordButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  recordButtonActive: {
    backgroundColor: 'rgba(239, 68, 68, 0.3)',
  },
  recordButtonInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EF4444',
  },
  recordButtonInnerActive: {
    borderRadius: 8,
    width: 32,
    height: 32,
  },
  tipContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
  },
  tipText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    marginLeft: 5,
  },
  videoPreview: {
    flex: 1,
    backgroundColor: '#000',
  },
  previewInfo: {
    backgroundColor: '#fff',
    padding: 20,
    alignItems: 'center',
  },
  wordLabel: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 5,
  },
  wordValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 10,
  },
  previewActions: {
    flexDirection: 'row',
    padding: 20,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 8,
    marginHorizontal: 5,
  },
  retakeButton: {
    backgroundColor: '#6B7280',
  },
  uploadButton: {
    backgroundColor: '#10B981',
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
});

// Add TextInput import at the top
import { TextInput } from 'react-native';