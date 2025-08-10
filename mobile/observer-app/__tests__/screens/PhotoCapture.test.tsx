import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { PhotoCaptureScreen } from '@/screens/PhotoCaptureScreen';
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera';
import * as api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';

// Mock dependencies
jest.mock('react-native-vision-camera');
jest.mock('@/services/api');
jest.mock('@/stores/authStore');
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    goBack: jest.fn(),
  }),
}));
jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
}));

describe('PhotoCaptureScreen', () => {
  const mockDevice = { id: 'back', position: 'back' };
  const mockInvitation = {
    code: 'test-code-123',
    studentName: 'Test Student',
    permissions: ['upload_photos'],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (useCameraDevice as jest.Mock).mockReturnValue(mockDevice);
    (useCameraPermission as jest.Mock).mockReturnValue({
      hasPermission: true,
      requestPermission: jest.fn(),
    });
    (useAuthStore as jest.Mock).mockReturnValue({
      invitation: mockInvitation,
    });
  });

  it('renders camera view when permissions granted', () => {
    const { getByTestId } = render(<PhotoCaptureScreen />);
    expect(Camera).toHaveBeenCalled();
  });

  it('requests permission when not granted', () => {
    const requestPermission = jest.fn();
    (useCameraPermission as jest.Mock).mockReturnValue({
      hasPermission: false,
      requestPermission,
    });

    const { getByText } = render(<PhotoCaptureScreen />);
    
    const grantButton = getByText('Grant Permission');
    fireEvent.press(grantButton);

    expect(requestPermission).toHaveBeenCalled();
  });

  it('captures photo on button press', async () => {
    const mockTakePhoto = jest.fn().mockResolvedValue({
      path: '/tmp/photo.jpg',
      width: 1920,
      height: 1080,
    });

    const mockCamera = {
      current: {
        takePhoto: mockTakePhoto,
      },
    };

    jest.spyOn(React, 'useRef').mockReturnValue(mockCamera);

    const { getByTestId } = render(<PhotoCaptureScreen />);
    
    const captureButton = getByTestId('capture-button');
    fireEvent.press(captureButton);

    await waitFor(() => {
      expect(mockTakePhoto).toHaveBeenCalledWith({
        flash: 'off',
        qualityPrioritization: 'quality',
        enableAutoStabilization: true,
      });
    });
  });

  it('shows photo counter correctly', async () => {
    const { getByText, getByTestId } = render(<PhotoCaptureScreen />);
    
    expect(getByText('0/10')).toBeTruthy();

    // Simulate capturing photos
    const mockTakePhoto = jest.fn();
    for (let i = 0; i < 3; i++) {
      mockTakePhoto.mockResolvedValueOnce({
        path: `/tmp/photo${i}.jpg`,
        width: 1920,
        height: 1080,
      });
    }

    // After capturing 3 photos
    await waitFor(() => {
      expect(getByText('3/10')).toBeTruthy();
    });
  });

  it('toggles flash on/off', () => {
    const { getByTestId } = render(<PhotoCaptureScreen />);
    
    const flashButton = getByTestId('flash-button');
    
    // Initially off
    expect(flashButton.props.children.props.name).toBe('flash-off');
    
    // Toggle on
    fireEvent.press(flashButton);
    expect(flashButton.props.children.props.name).toBe('flash-on');
    
    // Toggle off again
    fireEvent.press(flashButton);
    expect(flashButton.props.children.props.name).toBe('flash-off');
  });

  it('shows grid overlay toggle', () => {
    const { getByTestId, queryByTestId } = render(<PhotoCaptureScreen />);
    
    // Grid should be visible by default
    expect(queryByTestId('grid-overlay')).toBeTruthy();
    
    const gridButton = getByTestId('grid-button');
    fireEvent.press(gridButton);
    
    // Grid should be hidden
    expect(queryByTestId('grid-overlay')).toBeFalsy();
  });

  it('displays detected text from frame processor', async () => {
    const { getByText } = render(<PhotoCaptureScreen />);
    
    // Mock frame processor detecting text
    await waitFor(() => {
      expect(getByText('你好')).toBeTruthy();
      expect(getByText('歡迎')).toBeTruthy();
      expect(getByText('台灣')).toBeTruthy();
    });
  });

  it('uploads batch of photos successfully', async () => {
    (api.uploadPhoto as jest.Mock).mockResolvedValue({
      success: true,
      id: 'upload-123',
    });

    const { getByText, getByTestId } = render(<PhotoCaptureScreen />);
    
    // Simulate capturing 3 photos
    // ... capture logic ...
    
    const uploadButton = getByText('Upload 3 Photos');
    fireEvent.press(uploadButton);

    await waitFor(() => {
      expect(api.uploadPhoto).toHaveBeenCalledTimes(3);
      expect(getByText('Successfully uploaded 3 photos')).toBeTruthy();
    });
  });

  it('handles upload failures gracefully', async () => {
    (api.uploadPhoto as jest.Mock)
      .mockResolvedValueOnce({ success: true })
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({ success: true });

    const { getByText } = render(<PhotoCaptureScreen />);
    
    // Simulate 3 photos captured
    // ... capture logic ...
    
    const uploadButton = getByText('Upload 3 Photos');
    fireEvent.press(uploadButton);

    await waitFor(() => {
      expect(getByText('Successfully uploaded 2 photos. 1 failed.')).toBeTruthy();
    });
  });

  it('prevents capture when at max photos', async () => {
    const { getByText, getByTestId } = render(<PhotoCaptureScreen />);
    
    // Simulate capturing 10 photos (max)
    // ... capture 10 photos ...
    
    await waitFor(() => {
      expect(getByText("You've captured 10 photos. Please upload or remove some to continue."))
        .toBeTruthy();
    });

    const captureButton = getByTestId('capture-button');
    expect(captureButton.props.disabled).toBe(true);
  });

  it('removes photo from preview', async () => {
    const { getByTestId, queryByTestId } = render(<PhotoCaptureScreen />);
    
    // Capture a photo
    // ... capture logic ...
    
    // Go to preview
    const previewButton = getByTestId('preview-button');
    fireEvent.press(previewButton);
    
    // Remove photo
    const removeButton = getByTestId('remove-photo-1');
    fireEvent.press(removeButton);
    
    await waitFor(() => {
      expect(queryByTestId('photo-1')).toBeFalsy();
    });
  });

  it('converts photo to base64 for upload', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      blob: () => Promise.resolve(new Blob(['photo data'])),
    });

    global.FileReader = jest.fn(() => ({
      readAsDataURL: jest.fn(),
      onloadend: null,
      result: 'data:image/jpeg;base64,photobase64data',
    })) as any;

    const { getByText } = render(<PhotoCaptureScreen />);
    
    // Capture and upload
    // ... capture logic ...
    
    const uploadButton = getByText('Upload 1 Photo');
    fireEvent.press(uploadButton);

    await waitFor(() => {
      expect(api.uploadPhoto).toHaveBeenCalledWith(
        'test-code-123',
        'photobase64data',
        expect.any(String)
      );
    });
  });
});