import React, { useEffect } from 'react';
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from 'react-query';
import { NetworkProvider } from 'react-native-offline';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import SplashScreen from 'react-native-splash-screen';
import { requestNotificationPermission } from '@services/notifications';
import { AppNavigator } from '@navigation/AppNavigator';
import { useAuthStore } from '@/stores/authStore';
import { StyleSheet } from 'react-native';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 5 * 60 * 1000, // 5 minutes
      cacheTime: 10 * 60 * 1000, // 10 minutes
    },
  },
});

function App(): React.JSX.Element {
  const { loadInvitation } = useAuthStore();

  useEffect(() => {
    // Hide splash screen
    SplashScreen?.hide();

    // Load saved invitation
    loadInvitation();

    // Request notification permissions
    requestNotificationPermission();
  }, [loadInvitation]);

  return (
    <GestureHandlerRootView style={styles.container}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <QueryClientProvider client={queryClient}>
          <NetworkProvider>
            <NavigationContainer>
              <AppNavigator />
            </NavigationContainer>
          </NetworkProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default App;