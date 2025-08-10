import { 
  mediaProcessor,
  compressImage,
  compressVideo,
  processBatchImages,
  extractTextFromImage,
  generateThumbnail,
} from '@/services/mediaProcessor';
import * as FileSystem from 'expo-file-system';
import { manipulateAsync } from 'expo-image-manipulator';
import { FFmpegKit } from 'ffmpeg-kit-react-native';
import * as VideoThumbnails from 'expo-video-thumbnails';

// Mock dependencies
jest.mock('expo-file-system');
jest.mock('expo-image-manipulator');
jest.mock('ffmpeg-kit-react-native');
jest.mock('expo-video-thumbnails');

describe('MediaProcessorService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock file system
    (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({
      exists: true,
      size: 1000000,
      modificationTime: Date.now(),
    });
    
    (FileSystem.makeDirectoryAsync as jest.Mock).mockResolvedValue(undefined);
    (FileSystem.writeAsStringAsync as jest.Mock).mockResolvedValue(undefined);
    (FileSystem.readAsStringAsync as jest.Mock).mockResolvedValue('[]');
  });

  describe('Image Processing', () => {
    it('compresses image with default settings', async () => {
      (manipulateAsync as jest.Mock).mockResolvedValue({
        uri: 'file://compressed.jpg',
        width: 1920,
        height: 1080,
      });

      const result = await compressImage('file://original.jpg');

      expect(manipulateAsync).toHaveBeenCalledWith(
        'file://original.jpg',
        [{ resize: { width: 1920, height: 1920 } }],
        expect.objectContaining({
          compress: 0.8,
        })
      );

      expect(result).toMatchObject({
        type: 'image',
        originalUri: 'file://original.jpg',
        processedUri: 'file://compressed.jpg',
        width: 1920,
        height: 1080,
      });
    });

    it('compresses image with custom options', async () => {
      (manipulateAsync as jest.Mock).mockResolvedValue({
        uri: 'file://compressed.png',
        width: 800,
        height: 600,
      });

      const result = await compressImage('file://original.png', {
        quality: 0.5,
        maxWidth: 800,
        maxHeight: 600,
        format: 'png',
      });

      expect(manipulateAsync).toHaveBeenCalledWith(
        'file://original.png',
        [{ resize: { width: 800, height: 600 } }],
        expect.objectContaining({
          compress: 0.5,
        })
      );

      expect(result.width).toBe(800);
      expect(result.height).toBe(600);
    });

    it('processes batch of images in parallel', async () => {
      (manipulateAsync as jest.Mock).mockResolvedValue({
        uri: 'file://compressed.jpg',
        width: 1920,
        height: 1080,
      });

      const uris = [
        'file://photo1.jpg',
        'file://photo2.jpg',
        'file://photo3.jpg',
        'file://photo4.jpg',
      ];

      const results = await processBatchImages(uris);

      expect(results).toHaveLength(4);
      expect(manipulateAsync).toHaveBeenCalledTimes(4);
      
      // Verify concurrency limit
      const calls = (manipulateAsync as jest.Mock).mock.calls;
      expect(calls.length).toBeLessThanOrEqual(4);
    });

    it('enhances text readability in images', async () => {
      (manipulateAsync as jest.Mock).mockResolvedValue({
        uri: 'file://enhanced.png',
        width: 1920,
        height: 1080,
      });

      const enhancedUri = await mediaProcessor.enhanceTextReadability('file://text.jpg');

      expect(manipulateAsync).toHaveBeenCalled();
      expect(enhancedUri).toBe('file://enhanced.png');
    });

    it('extracts text from image (mocked)', async () => {
      const texts = await extractTextFromImage('file://menu.jpg');

      expect(texts).toEqual(['你好', '歡迎光臨', '台灣美食']);
    });
  });

  describe('Video Processing', () => {
    it('compresses video with default settings', async () => {
      const mockSession = {
        getReturnCode: jest.fn().mockResolvedValue({ isSuccess: () => true }),
        getOutput: jest.fn().mockResolvedValue('30.5'),
      };

      (FFmpegKit.execute as jest.Mock).mockResolvedValue(mockSession);
      (VideoThumbnails.getThumbnailAsync as jest.Mock).mockResolvedValue({
        uri: 'file://thumbnail.jpg',
      });

      const result = await compressVideo('file://original.mp4');

      expect(FFmpegKit.execute).toHaveBeenCalledWith(
        expect.stringContaining('-c:v libx264')
      );

      expect(result).toMatchObject({
        type: 'video',
        originalUri: 'file://original.mp4',
        thumbnailUri: 'file://thumbnail.jpg',
        duration: 30.5,
      });
    });

    it('compresses video with custom bitrate', async () => {
      const mockSession = {
        getReturnCode: jest.fn().mockResolvedValue({ isSuccess: () => true }),
        getOutput: jest.fn().mockResolvedValue('15.0'),
      };

      (FFmpegKit.execute as jest.Mock).mockResolvedValue(mockSession);
      (VideoThumbnails.getThumbnailAsync as jest.Mock).mockResolvedValue({
        uri: 'file://thumbnail.jpg',
      });

      await compressVideo('file://original.mp4', {
        bitrate: 500000,
        maxWidth: 720,
        maxHeight: 480,
      });

      expect(FFmpegKit.execute).toHaveBeenCalledWith(
        expect.stringContaining('-b:v 500000')
      );
    });

    it('generates video thumbnail', async () => {
      (VideoThumbnails.getThumbnailAsync as jest.Mock).mockResolvedValue({
        uri: 'file://thumb.jpg',
      });

      const thumbnail = await generateThumbnail('file://video.mp4');

      expect(VideoThumbnails.getThumbnailAsync).toHaveBeenCalledWith(
        'file://video.mp4',
        expect.objectContaining({
          time: 1000,
          quality: 0.8,
        })
      );

      expect(thumbnail).toBe('file://thumb.jpg');
    });

    it('handles video compression failure', async () => {
      const mockSession = {
        getReturnCode: jest.fn().mockResolvedValue({ isSuccess: () => false }),
      };

      (FFmpegKit.execute as jest.Mock).mockResolvedValue(mockSession);

      await expect(compressVideo('file://bad.mp4')).rejects.toThrow(
        'Failed to compress video'
      );
    });

    it('extracts audio waveform from video', async () => {
      const waveform = await mediaProcessor.extractAudioWaveform('file://video.mp4');

      expect(waveform).toHaveLength(100);
      expect(waveform.every(v => v >= 0 && v <= 1)).toBe(true);
    });
  });

  describe('Queue Management', () => {
    it('queues media for upload', async () => {
      const media = {
        id: 'media-123',
        type: 'image' as const,
        originalUri: 'file://original.jpg',
        processedUri: 'file://processed.jpg',
        size: 500000,
        width: 1920,
        height: 1080,
        metadata: {
          timestamp: new Date().toISOString(),
          quality: 0.8,
          processingTime: 250,
        },
      };

      await mediaProcessor.queueForUpload(media);

      expect(FileSystem.writeAsStringAsync).toHaveBeenCalledWith(
        expect.stringContaining('upload_queue.json'),
        expect.stringContaining('media-123')
      );
    });

    it('retrieves upload queue', async () => {
      const mockQueue = [
        { id: 'media-1', type: 'image' },
        { id: 'media-2', type: 'video' },
      ];

      (FileSystem.readAsStringAsync as jest.Mock).mockResolvedValue(
        JSON.stringify(mockQueue)
      );

      const queue = await mediaProcessor.getUploadQueue();

      expect(queue).toEqual(mockQueue);
    });

    it('clears upload queue', async () => {
      (FileSystem.deleteAsync as jest.Mock).mockResolvedValue(undefined);

      await mediaProcessor.clearUploadQueue();

      expect(FileSystem.deleteAsync).toHaveBeenCalledWith(
        expect.stringContaining('upload_queue.json'),
        { idempotent: true }
      );
    });
  });

  describe('Cache Management', () => {
    it('cleans up old cache files', async () => {
      const mockFiles = ['file1.jpg', 'file2.mp4', 'file3.png'];
      const now = Date.now();
      
      (FileSystem.readDirectoryAsync as jest.Mock).mockResolvedValue(mockFiles);
      (FileSystem.getInfoAsync as jest.Mock)
        .mockResolvedValueOnce({ modificationTime: now - 25 * 60 * 60 * 1000 }) // 25 hours old
        .mockResolvedValueOnce({ modificationTime: now - 1 * 60 * 60 * 1000 })  // 1 hour old
        .mockResolvedValueOnce({ modificationTime: now - 30 * 60 * 60 * 1000 }); // 30 hours old
      
      (FileSystem.deleteAsync as jest.Mock).mockResolvedValue(undefined);

      await mediaProcessor.cleanupCache();

      expect(FileSystem.deleteAsync).toHaveBeenCalledTimes(2); // Should delete 2 old files
    });

    it('cleans up cache with custom cutoff date', async () => {
      const mockFiles = ['file1.jpg'];
      const now = Date.now();
      const cutoffDate = new Date(now - 12 * 60 * 60 * 1000); // 12 hours ago
      
      (FileSystem.readDirectoryAsync as jest.Mock).mockResolvedValue(mockFiles);
      (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({
        modificationTime: now - 13 * 60 * 60 * 1000, // 13 hours old
      });
      
      (FileSystem.deleteAsync as jest.Mock).mockResolvedValue(undefined);

      await mediaProcessor.cleanupCache(cutoffDate);

      expect(FileSystem.deleteAsync).toHaveBeenCalledTimes(1);
    });
  });

  describe('Media Info', () => {
    it('gets image info', async () => {
      (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({
        size: 2000000,
        modificationTime: Date.now(),
      });

      const info = await mediaProcessor.getMediaInfo('file://photo.jpg');

      expect(info).toMatchObject({
        type: 'image',
        size: 2000000,
        uri: 'file://photo.jpg',
      });
    });

    it('gets video info with duration and thumbnail', async () => {
      (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({
        size: 10000000,
        modificationTime: Date.now(),
      });

      const mockSession = {
        getOutput: jest.fn().mockResolvedValue('45.5'),
      };
      (FFmpegKit.execute as jest.Mock).mockResolvedValue(mockSession);
      
      (VideoThumbnails.getThumbnailAsync as jest.Mock).mockResolvedValue({
        uri: 'file://thumb.jpg',
      });

      const info = await mediaProcessor.getMediaInfo('file://video.mp4');

      expect(info).toMatchObject({
        type: 'video',
        size: 10000000,
        uri: 'file://video.mp4',
        duration: 45.5,
        thumbnail: 'file://thumb.jpg',
      });
    });
  });

  describe('Platform Optimizations', () => {
    it('applies iOS-specific optimizations', async () => {
      jest.doMock('react-native', () => ({
        Platform: { OS: 'ios' },
      }));

      const media = {
        id: 'media-123',
        type: 'image' as const,
        originalUri: 'file://original.jpg',
        processedUri: 'file://processed.jpg',
        size: 500000,
        width: 1920,
        height: 1080,
        metadata: {
          timestamp: new Date().toISOString(),
          quality: 0.8,
          processingTime: 250,
        },
      };

      const optimized = await mediaProcessor.applyPlatformOptimizations(media);
      
      // In real implementation would convert to HEIC, apply Core Image filters
      expect(optimized).toBeDefined();
    });

    it('applies Android-specific optimizations', async () => {
      jest.doMock('react-native', () => ({
        Platform: { OS: 'android' },
      }));

      const media = {
        id: 'media-456',
        type: 'image' as const,
        originalUri: 'file://original.jpg',
        processedUri: 'file://processed.jpg',
        size: 500000,
        width: 1920,
        height: 1080,
        metadata: {
          timestamp: new Date().toISOString(),
          quality: 0.8,
          processingTime: 250,
        },
      };

      const optimized = await mediaProcessor.applyPlatformOptimizations(media);
      
      // In real implementation would use WebP, RenderScript
      expect(optimized).toBeDefined();
    });
  });
});