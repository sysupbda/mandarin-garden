import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useAuthStore } from '@/stores/authStore';

// Screens
import { ScanInvitationScreen } from '@screens/ScanInvitationScreen';
import { ContributionHomeScreen } from '@screens/ContributionHomeScreen';
import { WordInputScreen } from '@screens/WordInputScreen';
import { PhotoCaptureScreen } from '@screens/PhotoCaptureScreen';
import { VideoRecordScreen } from '@screens/VideoRecordScreen';
import { StudentProgressScreen } from '@screens/StudentProgressScreen';
import { ContributionHistoryScreen } from '@screens/ContributionHistoryScreen';
import { SettingsScreen } from '@screens/SettingsScreen';

export type RootStackParamList = {
  ScanInvitation: undefined;
  MainTabs: undefined;
  WordInput: undefined;
  PhotoCapture: undefined;
  VideoRecord: undefined;
};

export type MainTabParamList = {
  Contribute: undefined;
  Progress: undefined;
  History: undefined;
  Settings: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: '#10B981',
        tabBarInactiveTintColor: '#6B7280',
        tabBarStyle: {
          paddingBottom: 5,
          paddingTop: 5,
          height: 60,
        },
        headerStyle: {
          backgroundColor: '#10B981',
        },
        headerTintColor: '#fff',
        headerTitleStyle: {
          fontWeight: 'bold',
        },
      }}>
      <Tab.Screen
        name="Contribute"
        component={ContributionHomeScreen}
        options={{
          title: 'Contribute',
          tabBarIcon: ({ color, size }) => (
            <Icon name="add-circle" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Progress"
        component={StudentProgressScreen}
        options={{
          title: 'Progress',
          tabBarIcon: ({ color, size }) => (
            <Icon name="trending-up" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="History"
        component={ContributionHistoryScreen}
        options={{
          title: 'History',
          tabBarIcon: ({ color, size }) => (
            <Icon name="history" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => (
            <Icon name="settings" color={color} size={size} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

export function AppNavigator() {
  const { invitation } = useAuthStore();
  const hasValidInvitation = invitation && invitation.valid;

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: {
          backgroundColor: '#10B981',
        },
        headerTintColor: '#fff',
        headerTitleStyle: {
          fontWeight: 'bold',
        },
      }}>
      {!hasValidInvitation ? (
        <Stack.Screen
          name="ScanInvitation"
          component={ScanInvitationScreen}
          options={{ headerShown: false }}
        />
      ) : (
        <>
          <Stack.Screen
            name="MainTabs"
            component={MainTabs}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="WordInput"
            component={WordInputScreen}
            options={{ title: 'Add Word' }}
          />
          <Stack.Screen
            name="PhotoCapture"
            component={PhotoCaptureScreen}
            options={{ title: 'Take Photo' }}
          />
          <Stack.Screen
            name="VideoRecord"
            component={VideoRecordScreen}
            options={{ title: 'Record Pronunciation' }}
          />
        </>
      )}
    </Stack.Navigator>
  );
}