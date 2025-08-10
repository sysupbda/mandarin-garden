import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
  Dimensions,
  Platform,
} from 'react-native';
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  PhotoFile,
  useFrameProcessor,
  Frame,
} from 'react-native-vision-camera';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useAuthStore } from '@/stores/authStore';
import { uploadPhoto } from '@services/api';
import { showContributionSuccess } from '@services/notifications';
import HapticFeedback from 'react-native-haptic-feedback';
import { runOnJS } from 'react-native-reanimated';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const MAX_PHOTOS = 10;

interface CapturedPhoto {
  id: string;
  uri: string;
  width: number;
  height: number;
  context?: string;
  detectedText?: string[];
}

export function PhotoCaptureScreen() {
  const navigation = useNavigation();
  const { invitation } = useAuthStore();
  const camera = useRef<Camera>(null);
  
  const [capturedPhotos, setCapturedPhotos] = useState<CapturedPhoto[]>([]);
  const [currentContext, setCurrentContext] = useState('');
  const [isCapturing, setIsCapturing] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<CapturedPhoto | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [flashEnabled, setFlashEnabled] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [detectedText, setDetectedText] = useState<string[]>([]);
  
  const device = useCameraDevice('back');
  const { hasPermission, requestPermission } = useCameraPermission();

  useEffect(() => {
    if (!hasPermission) {
      requestPermission();
    }
  }, [hasPermission, requestPermission]);

  // Text detection frame processor
  const frameProcessor = useFrameProcessor((frame: Frame) => {
    'worklet';
    // This would use ML Kit or Vision for text detection
    // For now, we'll simulate text detection
    const mockDetectedText = ['你好', '歡迎', '台灣'];
    runOnJS(setDetectedText)(mockDetectedText);
  }, []);

  const takePhoto = useCallback(async () => {
    if (!camera.current || isCapturing) return;
    
    setIsCapturing(true);
    HapticFeedback.trigger('impactLight');
    
    try {
      const photo: PhotoFile = await camera.current.takePhoto({
        flash: flashEnabled ? 'on' : 'off',
        qualityPrioritization: 'quality',
        enableAutoStabilization: true,
      });
      
      const newPhoto: CapturedPhoto = {
        id: Date.now().toString(),
        uri: `file://${photo.path}`,
        width: photo.width,
        height: photo.height,
        detectedText: detectedText.length > 0 ? [...detectedText] : undefined,
      };
      
      setCapturedPhotos(prev => [...prev, newPhoto]);
      
      if (capturedPhotos.length + 1 >= MAX_PHOTOS) {
        Alert.alert(
          'Photo Limit Reached',
          `You've captured ${MAX_PHOTOS} photos. Please upload or remove some to continue.`
        );
        setShowPreview(true);
      }
    } catch (error) {
      console.error('Failed to take photo:', error);
      Alert.alert('Error', 'Failed to capture photo. Please try again.');
    } finally {
      setIsCapturing(false);
    }
  }, [camera, isCapturing, flashEnabled, detectedText, capturedPhotos.length]);

  const removePhoto = useCallback((photoId: string) => {
    setCapturedPhotos(prev => prev.filter(p => p.id !== photoId));
    HapticFeedback.trigger('impactLight');
  }, []);

  const uploadPhotos = useCallback(async () => {
    if (capturedPhotos.length === 0) {
      Alert.alert('No Photos', 'Please capture at least one photo before uploading.');
      return;
    }
    
    setIsUploading(true);
    let successCount = 0;
    let failedCount = 0;
    
    for (const photo of capturedPhotos) {
      try {
        // Convert photo to base64
        const response = await fetch(photo.uri);
        const blob = await response.blob();
        const base64 = await blobToBase64(blob);
        
        await uploadPhoto(
          invitation!.code,
          base64,
          photo.context || currentContext || 'Street sign or menu'
        );
        
        successCount++;
      } catch (error) {
        console.error('Failed to upload photo:', error);
        failedCount++;
      }
    }
    
    setIsUploading(false);
    
    if (successCount > 0) {
      HapticFeedback.trigger('notificationSuccess');
      showContributionSuccess(`${successCount} photo${successCount > 1 ? 's' : ''}`);
      
      Alert.alert(
        'Upload Complete',
        `Successfully uploaded ${successCount} photo${successCount > 1 ? 's' : ''}${failedCount > 0 ? `. ${failedCount} failed.` : '.'}`,
        [
          { text: 'Take More', onPress: () => setCapturedPhotos([]) },
          { text: 'Done', onPress: () => navigation.goBack() },
        ]
      );
    } else {
      HapticFeedback.trigger('notificationError');
      Alert.alert('Upload Failed', 'Failed to upload photos. Please try again.');
    }
  }, [capturedPhotos, currentContext, invitation, navigation]);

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

  if (!device) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>No camera device found</Text>
      </View>
    );
  }

  if (!hasPermission) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Camera permission required</Text>
        <TouchableOpacity style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (showPreview) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setShowPreview(false)}>
            <Icon name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Review Photos ({capturedPhotos.length})</Text>
          <TouchableOpacity onPress={uploadPhotos} disabled={isUploading}>
            {isUploading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Icon name="cloud-upload" size={24} color="#fff" />
            )}
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.previewScroll}>
          <View style={styles.photoGrid}>
            {capturedPhotos.map((photo) => (
              <View key={photo.id} style={styles.photoItem}>
                <Image source={{ uri: photo.uri }} style={styles.photoThumbnail} />
                <TouchableOpacity
                  style={styles.removeButton}
                  onPress={() => removePhoto(photo.id)}>
                  <Icon name="close" size={20} color="#fff" />
                </TouchableOpacity>
                {photo.detectedText && photo.detectedText.length > 0 && (
                  <View style={styles.detectedTextBadge}>
                    <Text style={styles.detectedTextCount}>
                      {photo.detectedText.length} words
                    </Text>
                  </View>
                )}
              </View>
            ))}
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={[styles.actionButton, styles.uploadButton]}
            onPress={uploadPhotos}
            disabled={isUploading}>
            <Icon name="cloud-upload" size={24} color="#fff" />
            <Text style={styles.actionButtonText}>
              {isUploading ? 'Uploading...' : `Upload ${capturedPhotos.length} Photos`}
            </Text>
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
        photo={true}
        frameProcessor={frameProcessor}
        enableZoomGesture
      />

      {/* Grid Overlay */}
      {showGrid && (
        <View style={styles.gridOverlay} pointerEvents="none">
          <View style={styles.gridRow}>
            <View style={styles.gridCell} />
            <View style={[styles.gridCell, styles.gridCellCenter]} />
            <View style={styles.gridCell} />
          </View>
          <View style={styles.gridRow}>
            <View style={styles.gridCell} />
            <View style={[styles.gridCell, styles.gridCellCenter]} />
            <View style={styles.gridCell} />
          </View>
          <View style={styles.gridRow}>
            <View style={styles.gridCell} />
            <View style={[styles.gridCell, styles.gridCellCenter]} />
            <View style={styles.gridCell} />
          </View>
        </View>
      )}

      {/* Top Controls */}
      <View style={styles.topControls}>
        <TouchableOpacity
          style={styles.controlButton}
          onPress={() => navigation.goBack()}>
          <Icon name="close" size={24} color="#fff" />
        </TouchableOpacity>
        
        <View style={styles.photoCounter}>
          <Text style={styles.photoCounterText}>
            {capturedPhotos.length}/{MAX_PHOTOS}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.controlButton}
          onPress={() => setFlashEnabled(!flashEnabled)}>
          <Icon
            name={flashEnabled ? 'flash-on' : 'flash-off'}
            size={24}
            color="#fff"
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.controlButton}
          onPress={() => setShowGrid(!showGrid)}>
          <Icon
            name={showGrid ? 'grid-on' : 'grid-off'}
            size={24}
            color="#fff"
          />
        </TouchableOpacity>
      </View>

      {/* Detected Text Display */}
      {detectedText.length > 0 && (
        <View style={styles.detectedTextContainer}>
          <Text style={styles.detectedTextLabel}>Detected:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {detectedText.map((text, index) => (
              <View key={index} style={styles.detectedTextChip}>
                <Text style={styles.detectedTextValue}>{text}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Bottom Controls */}
      <View style={styles.bottomControls}>
        {capturedPhotos.length > 0 && (
          <TouchableOpacity
            style={styles.thumbnailButton}
            onPress={() => setShowPreview(true)}>
            <Image
              source={{ uri: capturedPhotos[capturedPhotos.length - 1].uri }}
              style={styles.lastPhotoThumbnail}
            />
            <View style={styles.photoBadge}>
              <Text style={styles.photoBadgeText}>{capturedPhotos.length}</Text>
            </View>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[styles.captureButton, isCapturing && styles.captureButtonDisabled]}
          onPress={takePhoto}
          disabled={isCapturing}>
          <View style={styles.captureButtonInner} />
        </TouchableOpacity>

        {capturedPhotos.length > 0 && (
          <TouchableOpacity style={styles.uploadButton} onPress={uploadPhotos}>
            <Icon name="cloud-upload" size={32} color="#fff" />
          </TouchableOpacity>
        )}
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#10B981',
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    paddingBottom: 15,
    paddingHorizontal: 20,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  gridOverlay: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'column',
  },
  gridRow: {
    flex: 1,
    flexDirection: 'row',
  },
  gridCell: {
    flex: 1,
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  gridCellCenter: {
    borderColor: 'rgba(255, 255, 255, 0.5)',
  },
  topControls: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 50 : 20,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  controlButton: {
    width: 44,
    height: 44,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoCounter: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  photoCounterText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  detectedTextContainer: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 110 : 80,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    padding: 10,
    borderRadius: 8,
  },
  detectedTextLabel: {
    color: '#10B981',
    fontSize: 12,
    marginBottom: 5,
  },
  detectedTextChip: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    marginRight: 8,
  },
  detectedTextValue: {
    color: '#fff',
    fontSize: 14,
  },
  bottomControls: {
    position: 'absolute',
    bottom: 30,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  captureButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 20,
  },
  captureButtonDisabled: {
    opacity: 0.5,
  },
  captureButtonInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#fff',
  },
  thumbnailButton: {
    width: 50,
    height: 50,
    borderRadius: 8,
    overflow: 'hidden',
  },
  lastPhotoThumbnail: {
    width: '100%',
    height: '100%',
  },
  photoBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    backgroundColor: '#10B981',
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  uploadButton: {
    width: 50,
    height: 50,
    backgroundColor: '#10B981',
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewScroll: {
    flex: 1,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 10,
  },
  photoItem: {
    width: (screenWidth - 30) / 2,
    height: (screenWidth - 30) / 2,
    margin: 5,
    borderRadius: 8,
    overflow: 'hidden',
  },
  photoThumbnail: {
    width: '100%',
    height: '100%',
  },
  removeButton: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 30,
    height: 30,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detectedTextBadge: {
    position: 'absolute',
    bottom: 5,
    left: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.9)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  detectedTextCount: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  bottomBar: {
    backgroundColor: '#fff',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 8,
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
});