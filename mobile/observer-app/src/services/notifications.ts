import PushNotification from 'react-native-push-notification';
import messaging from '@react-native-firebase/messaging';
import { Platform, PermissionsAndroid } from 'react-native';

class NotificationService {
  constructor() {
    this.configurePushNotifications();
  }

  configurePushNotifications() {
    PushNotification.configure({
      onRegister: function (token) {
        console.log('TOKEN:', token);
      },

      onNotification: function (notification) {
        console.log('NOTIFICATION:', notification);
        
        // Handle notification tap
        if (notification.userInteraction) {
          NotificationService.handleNotificationTap(notification);
        }
      },

      permissions: {
        alert: true,
        badge: true,
        sound: true,
      },

      popInitialNotification: true,
      requestPermissions: Platform.OS === 'ios',
    });

    // Create notification channels for Android
    if (Platform.OS === 'android') {
      PushNotification.createChannel(
        {
          channelId: 'contributions',
          channelName: 'Contribution Updates',
          channelDescription: 'Notifications about your contributions',
          playSound: true,
          soundName: 'default',
          importance: 4,
          vibrate: true,
        },
        (created) => console.log(`createChannel returned '${created}'`)
      );

      PushNotification.createChannel(
        {
          channelId: 'progress',
          channelName: 'Student Progress',
          channelDescription: 'Updates about student learning progress',
          playSound: false,
          importance: 3,
          vibrate: false,
        },
        (created) => console.log(`createChannel returned '${created}'`)
      );
    }
  }

  static handleNotificationTap(notification: any) {
    const { data } = notification;
    
    switch (data?.type) {
      case 'contribution_approved':
        // Navigate to contribution history
        break;
      case 'contribution_rejected':
        // Navigate to contribution with feedback
        break;
      case 'student_milestone':
        // Navigate to student progress
        break;
      default:
        break;
    }
  }

  async requestPermission() {
    if (Platform.OS === 'ios') {
      const authStatus = await messaging().requestPermission();
      const enabled =
        authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
        authStatus === messaging.AuthorizationStatus.PROVISIONAL;

      if (enabled) {
        console.log('Authorization status:', authStatus);
        return true;
      }
      return false;
    } else {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
          {
            title: 'Notification Permission',
            message: 'Taiwan Garden needs notification permission to update you about your contributions',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
        return granted === PermissionsAndroid.RESULTS.GRANTED;
      } catch (err) {
        console.warn(err);
        return false;
      }
    }
  }

  async getToken() {
    try {
      const token = await messaging().getToken();
      console.log('FCM Token:', token);
      return token;
    } catch (error) {
      console.error('Failed to get FCM token:', error);
      return null;
    }
  }

  showLocalNotification(title: string, message: string, data?: any) {
    PushNotification.localNotification({
      title,
      message,
      playSound: true,
      soundName: 'default',
      channelId: data?.channelId || 'contributions',
      data,
    });
  }

  scheduleNotification(title: string, message: string, date: Date, data?: any) {
    PushNotification.localNotificationSchedule({
      title,
      message,
      date,
      playSound: true,
      soundName: 'default',
      channelId: data?.channelId || 'contributions',
      data,
    });
  }

  cancelAllNotifications() {
    PushNotification.cancelAllLocalNotifications();
  }
}

export const notificationService = new NotificationService();

export const requestNotificationPermission = async () => {
  const hasPermission = await notificationService.requestPermission();
  if (hasPermission) {
    const token = await notificationService.getToken();
    // Send token to backend for push notifications
    return token;
  }
  return null;
};

export const showContributionSuccess = (contributionType: string) => {
  notificationService.showLocalNotification(
    'Contribution Submitted',
    `Your ${contributionType} has been submitted successfully!`,
    { channelId: 'contributions', type: 'contribution_success' }
  );
};

export const showOfflineSync = (count: number) => {
  notificationService.showLocalNotification(
    'Offline Sync Complete',
    `${count} offline contribution${count > 1 ? 's' : ''} have been synced`,
    { channelId: 'contributions', type: 'offline_sync' }
  );
};