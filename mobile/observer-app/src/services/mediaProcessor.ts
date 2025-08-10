import { Platform } from 'react-native';
import { manipulateAsync, FlipType, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { FFmpegKit, FFmpegKitConfig, ReturnCode } from 'ffmpeg-kit-react-native';

export interface ProcessedMedia {
  id: string;
  type: 'image' | 'video';
  originalUri: string;
  processedUri: string;
  thumbnailUri?: string;
  size: number;
  width: number;
  height: number;
  duration?: number;
  metadata: MediaMetadata;
}

export interface MediaMetadata {
  timestamp: string;
  location?: {
    latitude: number;
    longitude: number;
  };
  detectedText?: string[];
  quality: number;
  processingTime: number;
}

export interface CompressionOptions {
  quality?: number; // 0-1 for images
  maxWidth?: number;
  maxHeight?: number;
  format?: 'jpeg' | 'png' | 'webp';
  bitrate?: number; // for videos
}

class MediaProcessorService {
  private readonly cacheDir: string;
  private readonly maxImageSize = 1920; // Max dimension for images
  private readonly defaultQuality = 0.8;
  private readonly maxVideoDuration = 30; // seconds

  constructor() {
    this.cacheDir = `${FileSystem.cacheDirectory}media_processing/`;
    this.initializeCacheDir();
  }

  private async initializeCacheDir() {
    const dirInfo = await FileSystem.getInfoAsync(this.cacheDir);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(this.cacheDir, { intermediates: true });
    }
  }

  // ==========================================
  // Image Processing
  // ==========================================

  async compressImage(
    uri: string,
    options: CompressionOptions = {}
  ): Promise<ProcessedMedia> {
    const startTime = Date.now();
    const {
      quality = this.defaultQuality,
      maxWidth = this.maxImageSize,
      maxHeight = this.maxImageSize,
      format = 'jpeg',
    } = options;

    try {
      // Get original image info
      const originalInfo = await FileSystem.getInfoAsync(uri);
      
      // Compress and resize
      const result = await manipulateAsync(
        uri,
        [{ resize: { width: maxWidth, height: maxHeight } }],
        {
          compress: quality,
          format: format === 'jpeg' ? SaveFormat.JPEG : 
                  format === 'png' ? SaveFormat.PNG : 
                  SaveFormat.WEBP,
        }
      );

      // Get compressed size
      const compressedInfo = await FileSystem.getInfoAsync(result.uri);
      
      const processingTime = Date.now() - startTime;

      return {
        id: this.generateId(),
        type: 'image',
        originalUri: uri,
        processedUri: result.uri,
        size: compressedInfo.size || 0,
        width: result.width,
        height: result.height,
        metadata: {
          timestamp: new Date().toISOString(),
          quality,
          processingTime,
        },
      };
    } catch (error) {
      console.error('Image compression failed:', error);
      throw new Error('Failed to compress image');
    }
  }

  async enhanceTextReadability(uri: string): Promise<string> {
    try {
      // Apply image filters to enhance text
      const enhanced = await manipulateAsync(
        uri,
        [],
        {
          compress: 1,
          format: SaveFormat.PNG,
        }
      );

      // In a real implementation, you would apply filters like:
      // - Increase contrast
      // - Convert to grayscale
      // - Apply sharpening
      // - Adjust brightness
      // This would require native module integration

      return enhanced.uri;
    } catch (error) {
      console.error('Text enhancement failed:', error);
      return uri; // Return original if enhancement fails
    }
  }

  async extractTextFromImage(uri: string): Promise<string[]> {
    // This would integrate with ML Kit (Android) or Vision (iOS)
    // For now, return mock data
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve(['你好', '歡迎光臨', '台灣美食']);
      }, 500);
    });
  }

  async processBatchImages(
    uris: string[],
    options: CompressionOptions = {}
  ): Promise<ProcessedMedia[]> {
    const results: ProcessedMedia[] = [];
    
    // Process in parallel with concurrency limit
    const concurrencyLimit = 3;
    for (let i = 0; i < uris.length; i += concurrencyLimit) {
      const batch = uris.slice(i, i + concurrencyLimit);
      const batchResults = await Promise.all(
        batch.map(uri => this.compressImage(uri, options))
      );
      results.push(...batchResults);
    }
    
    return results;
  }

  // ==========================================
  // Video Processing
  // ==========================================

  async compressVideo(
    uri: string,
    options: CompressionOptions = {}
  ): Promise<ProcessedMedia> {
    const startTime = Date.now();
    const { bitrate = 1000000, maxWidth = 1280, maxHeight = 720 } = options;

    try {
      const outputPath = `${this.cacheDir}video_${Date.now()}.mp4`;
      
      // FFmpeg command for video compression
      const command = `-i ${uri} -c:v libx264 -preset fast -crf 28 -b:v ${bitrate} -vf scale=${maxWidth}:${maxHeight} -c:a aac -b:a 128k ${outputPath}`;
      
      const session = await FFmpegKit.execute(command);
      const returnCode = await session.getReturnCode();
      
      if (ReturnCode.isSuccess(returnCode)) {
        const info = await FileSystem.getInfoAsync(outputPath);
        const thumbnail = await this.generateThumbnail(outputPath);
        
        const processingTime = Date.now() - startTime;
        
        return {
          id: this.generateId(),
          type: 'video',
          originalUri: uri,
          processedUri: outputPath,
          thumbnailUri: thumbnail,
          size: info.size || 0,
          width: maxWidth,
          height: maxHeight,
          duration: await this.getVideoDuration(outputPath),
          metadata: {
            timestamp: new Date().toISOString(),
            quality: bitrate,
            processingTime,
          },
        };
      } else {
        throw new Error('Video compression failed');
      }
    } catch (error) {
      console.error('Video compression error:', error);
      throw new Error('Failed to compress video');
    }
  }

  async generateThumbnail(videoUri: string): Promise<string> {
    try {
      const { uri } = await VideoThumbnails.getThumbnailAsync(videoUri, {
        time: 1000, // 1 second into video
        quality: 0.8,
      });
      return uri;
    } catch (error) {
      console.error('Thumbnail generation failed:', error);
      return '';
    }
  }

  async extractAudioWaveform(videoUri: string): Promise<number[]> {
    // This would extract audio and generate waveform data
    // Requires FFmpeg and audio processing
    const waveformLength = 100;
    const waveform: number[] = [];
    
    for (let i = 0; i < waveformLength; i++) {
      waveform.push(Math.random());
    }
    
    return waveform;
  }

  private async getVideoDuration(uri: string): Promise<number> {
    // Use FFprobe to get video duration
    try {
      const command = `-i ${uri} -show_entries format=duration -v quiet -of csv="p=0"`;
      const session = await FFmpegKit.execute(command);
      const output = await session.getOutput();
      return parseFloat(output || '0');
    } catch {
      return 0;
    }
  }

  // ==========================================
  // Utility Methods
  // ==========================================

  async queueForUpload(media: ProcessedMedia): Promise<void> {
    // Save media info to upload queue
    const queuePath = `${this.cacheDir}upload_queue.json`;
    
    try {
      let queue: ProcessedMedia[] = [];
      
      // Load existing queue
      const queueInfo = await FileSystem.getInfoAsync(queuePath);
      if (queueInfo.exists) {
        const queueData = await FileSystem.readAsStringAsync(queuePath);
        queue = JSON.parse(queueData);
      }
      
      // Add to queue
      queue.push(media);
      
      // Save updated queue
      await FileSystem.writeAsStringAsync(queuePath, JSON.stringify(queue));
    } catch (error) {
      console.error('Failed to queue media for upload:', error);
    }
  }

  async getUploadQueue(): Promise<ProcessedMedia[]> {
    const queuePath = `${this.cacheDir}upload_queue.json`;
    
    try {
      const queueInfo = await FileSystem.getInfoAsync(queuePath);
      if (queueInfo.exists) {
        const queueData = await FileSystem.readAsStringAsync(queuePath);
        return JSON.parse(queueData);
      }
    } catch (error) {
      console.error('Failed to load upload queue:', error);
    }
    
    return [];
  }

  async clearUploadQueue(): Promise<void> {
    const queuePath = `${this.cacheDir}upload_queue.json`;
    
    try {
      await FileSystem.deleteAsync(queuePath, { idempotent: true });
    } catch (error) {
      console.error('Failed to clear upload queue:', error);
    }
  }

  async cleanupCache(olderThan?: Date): Promise<void> {
    try {
      const files = await FileSystem.readDirectoryAsync(this.cacheDir);
      const cutoffTime = olderThan?.getTime() || Date.now() - 24 * 60 * 60 * 1000; // 24 hours
      
      for (const file of files) {
        const filePath = `${this.cacheDir}${file}`;
        const info = await FileSystem.getInfoAsync(filePath);
        
        if (info.modificationTime && info.modificationTime < cutoffTime) {
          await FileSystem.deleteAsync(filePath, { idempotent: true });
        }
      }
    } catch (error) {
      console.error('Cache cleanup failed:', error);
    }
  }

  async getMediaInfo(uri: string): Promise<any> {
    const info = await FileSystem.getInfoAsync(uri);
    
    if (uri.match(/\.(jpg|jpeg|png|gif|webp)$/i)) {
      // Image info
      return {
        type: 'image',
        size: info.size,
        uri,
        modificationTime: info.modificationTime,
      };
    } else if (uri.match(/\.(mp4|mov|avi|mkv)$/i)) {
      // Video info
      const duration = await this.getVideoDuration(uri);
      const thumbnail = await this.generateThumbnail(uri);
      
      return {
        type: 'video',
        size: info.size,
        uri,
        duration,
        thumbnail,
        modificationTime: info.modificationTime,
      };
    }
    
    return info;
  }

  private generateId(): string {
    return `media_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // ==========================================
  // Platform-specific optimizations
  // ==========================================

  async applyPlatformOptimizations(media: ProcessedMedia): Promise<ProcessedMedia> {
    if (Platform.OS === 'ios') {
      // iOS-specific optimizations
      // - Use HEIC format for better compression
      // - Leverage Core Image filters
      return media;
    } else if (Platform.OS === 'android') {
      // Android-specific optimizations
      // - Use WebP format
      // - Leverage RenderScript for processing
      return media;
    }
    
    return media;
  }
}

export const mediaProcessor = new MediaProcessorService();

// Export convenience functions
export const compressImage = (uri: string, options?: CompressionOptions) =>
  mediaProcessor.compressImage(uri, options);

export const compressVideo = (uri: string, options?: CompressionOptions) =>
  mediaProcessor.compressVideo(uri, options);

export const processBatchImages = (uris: string[], options?: CompressionOptions) =>
  mediaProcessor.processBatchImages(uris, options);

export const extractTextFromImage = (uri: string) =>
  mediaProcessor.extractTextFromImage(uri);

export const generateThumbnail = (videoUri: string) =>
  mediaProcessor.generateThumbnail(videoUri);

export const cleanupCache = (olderThan?: Date) =>
  mediaProcessor.cleanupCache(olderThan);