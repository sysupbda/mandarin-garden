import axios, { AxiosInstance } from 'axios';
import NetInfo from '@react-native-community/netinfo';
import { MMKV } from 'react-native-mmkv';
import { Platform } from 'react-native';

const storage = new MMKV();
const API_BASE_URL = __DEV__ 
  ? Platform.OS === 'ios' 
    ? 'http://localhost:8080' 
    : 'http://10.0.2.2:8080'
  : 'https://api.taiwan-mandarin.com';

class ApiService {
  private client: AxiosInstance;
  private offlineQueue: any[] = [];

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Load offline queue
    const queueStr = storage.getString('offline_queue');
    if (queueStr) {
      this.offlineQueue = JSON.parse(queueStr);
    }

    // Listen for network changes
    NetInfo.addEventListener((state) => {
      if (state.isConnected) {
        this.processOfflineQueue();
      }
    });
  }

  private async processOfflineQueue() {
    if (this.offlineQueue.length === 0) return;

    console.log(`Processing ${this.offlineQueue.length} offline requests`);
    const queue = [...this.offlineQueue];
    this.offlineQueue = [];
    storage.delete('offline_queue');

    for (const request of queue) {
      try {
        await this.client.request(request);
      } catch (error) {
        console.error('Failed to process offline request:', error);
        // Re-add to queue if failed
        this.offlineQueue.push(request);
      }
    }

    if (this.offlineQueue.length > 0) {
      storage.set('offline_queue', JSON.stringify(this.offlineQueue));
    }
  }

  private async queueOfflineRequest(config: any) {
    this.offlineQueue.push(config);
    storage.set('offline_queue', JSON.stringify(this.offlineQueue));
  }

  async validateInvitation(code: string) {
    try {
      const response = await this.client.get(`/api/invite/validate/${code}`);
      return response.data;
    } catch (error) {
      throw new Error('Failed to validate invitation');
    }
  }

  async contributeWord(invitationCode: string, wordData: any) {
    const config = {
      method: 'POST',
      url: `/api/observe/contribute/word/${invitationCode}`,
      data: wordData,
    };

    const netState = await NetInfo.fetch();
    if (!netState.isConnected) {
      await this.queueOfflineRequest(config);
      return { 
        contribution_id: `offline_${Date.now()}`,
        status: 'queued',
        message: 'Contribution saved offline and will be submitted when connected',
      };
    }

    try {
      const response = await this.client.request(config);
      return response.data;
    } catch (error) {
      // Queue for retry if network error
      await this.queueOfflineRequest(config);
      throw error;
    }
  }

  async uploadPhoto(invitationCode: string, photoData: string, context: string) {
    const config = {
      method: 'POST',
      url: `/api/observe/contribute/photo/${invitationCode}`,
      data: {
        image_base64: photoData,
        context,
        timestamp: new Date().toISOString(),
      },
    };

    try {
      const response = await this.client.request(config);
      return response.data;
    } catch (error) {
      throw new Error('Failed to upload photo');
    }
  }

  async uploadVideo(invitationCode: string, videoData: string, word: string) {
    const config = {
      method: 'POST',
      url: `/api/observe/contribute/video/${invitationCode}`,
      data: {
        video_base64: videoData,
        word,
        dialect: 'taiwan',
        timestamp: new Date().toISOString(),
      },
    };

    try {
      const response = await this.client.request(config);
      return response.data;
    } catch (error) {
      throw new Error('Failed to upload video');
    }
  }

  async getStudentProgress(invitationCode: string) {
    try {
      const response = await this.client.get(`/api/observe/progress/${invitationCode}`);
      return response.data;
    } catch (error) {
      throw new Error('Failed to fetch student progress');
    }
  }

  async getStudentGarden(invitationCode: string) {
    try {
      const response = await this.client.get(`/api/observe/garden/${invitationCode}`);
      return response.data;
    } catch (error) {
      throw new Error('Failed to fetch garden state');
    }
  }

  async getContributions(invitationCode: string) {
    try {
      const response = await this.client.get(`/api/observe/contributions/${invitationCode}`);
      return response.data;
    } catch (error) {
      // Return cached data if available
      const cached = storage.getString(`contributions_${invitationCode}`);
      if (cached) {
        return JSON.parse(cached);
      }
      throw new Error('Failed to fetch contributions');
    }
  }

  async getPermissions(invitationCode: string) {
    try {
      const response = await this.client.get(`/api/observe/permissions/${invitationCode}`);
      return response.data;
    } catch (error) {
      throw new Error('Failed to fetch permissions');
    }
  }
}

export const apiService = new ApiService();

// Export convenience functions
export const validateInvitation = (code: string) => apiService.validateInvitation(code);
export const contributeWord = (invitationCode: string, wordData: any) => 
  apiService.contributeWord(invitationCode, wordData);
export const uploadPhoto = (invitationCode: string, photoData: string, context: string) => 
  apiService.uploadPhoto(invitationCode, photoData, context);
export const uploadVideo = (invitationCode: string, videoData: string, word: string) => 
  apiService.uploadVideo(invitationCode, videoData, word);
export const getStudentProgress = (invitationCode: string) => 
  apiService.getStudentProgress(invitationCode);
export const getStudentGarden = (invitationCode: string) => 
  apiService.getStudentGarden(invitationCode);
export const getContributions = (invitationCode: string) => 
  apiService.getContributions(invitationCode);
export const getPermissions = (invitationCode: string) => 
  apiService.getPermissions(invitationCode);