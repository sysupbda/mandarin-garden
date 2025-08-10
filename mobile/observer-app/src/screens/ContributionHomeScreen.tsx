import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useAuthStore } from '@/stores/authStore';
import { RootStackParamList } from '@navigation/AppNavigator';
import HapticFeedback from 'react-native-haptic-feedback';
import { useNetInfo } from '@react-native-community/netinfo';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface ContributionOption {
  id: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  permission: string;
  route: keyof RootStackParamList;
}

const contributionOptions: ContributionOption[] = [
  {
    id: 'word',
    title: 'Add Word',
    description: 'Contribute new vocabulary',
    icon: 'text-fields',
    color: '#3B82F6',
    permission: 'contribute_words',
    route: 'WordInput',
  },
  {
    id: 'photo',
    title: 'Take Photo',
    description: 'Capture signs or menus',
    icon: 'photo-camera',
    color: '#8B5CF6',
    permission: 'upload_photos',
    route: 'PhotoCapture',
  },
  {
    id: 'video',
    title: 'Record Video',
    description: 'Demonstrate pronunciation',
    icon: 'videocam',
    color: '#EF4444',
    permission: 'upload_videos',
    route: 'VideoRecord',
  },
];

export function ContributionHomeScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { invitation } = useAuthStore();
  const netInfo = useNetInfo();
  const isOffline = !netInfo.isConnected;

  const handleContribute = (option: ContributionOption) => {
    HapticFeedback.trigger('impactLight');
    
    if (!invitation?.permissions.includes(option.permission)) {
      Alert.alert(
        'Permission Required',
        `You don't have permission to ${option.title.toLowerCase()}. Contact the student to update your permissions.`
      );
      return;
    }

    if (isOffline && option.id !== 'word') {
      Alert.alert(
        'Offline Mode',
        'Photo and video uploads require an internet connection. You can still add words offline.',
        [{ text: 'OK' }]
      );
      return;
    }

    navigation.navigate(option.route);
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.greeting}>Hello, {invitation?.observerRole || 'Observer'}!</Text>
        <Text style={styles.studentName}>Contributing to {invitation?.studentName}'s learning</Text>
        {isOffline && (
          <View style={styles.offlineBanner}>
            <Icon name="cloud-off" size={16} color="#F59E0B" />
            <Text style={styles.offlineText}>Offline - Contributions will sync when connected</Text>
          </View>
        )}
      </View>

      <View style={styles.optionsContainer}>
        <Text style={styles.sectionTitle}>How would you like to contribute?</Text>
        
        {contributionOptions.map((option) => {
          const hasPermission = invitation?.permissions.includes(option.permission);
          return (
            <TouchableOpacity
              key={option.id}
              style={[styles.optionCard, !hasPermission && styles.optionCardDisabled]}
              onPress={() => handleContribute(option)}
              disabled={!hasPermission}>
              <View style={[styles.iconContainer, { backgroundColor: `${option.color}15` }]}>
                <Icon name={option.icon} size={32} color={hasPermission ? option.color : '#9CA3AF'} />
              </View>
              <View style={styles.optionContent}>
                <Text style={[styles.optionTitle, !hasPermission && styles.textDisabled]}>
                  {option.title}
                </Text>
                <Text style={[styles.optionDescription, !hasPermission && styles.textDisabled]}>
                  {option.description}
                </Text>
              </View>
              <Icon 
                name="chevron-right" 
                size={24} 
                color={hasPermission ? '#6B7280' : '#D1D5DB'} 
              />
              {!hasPermission && (
                <View style={styles.lockedOverlay}>
                  <Icon name="lock" size={16} color="#9CA3AF" />
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.statsContainer}>
        <Text style={styles.sectionTitle}>Today's Contributions</Text>
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>3</Text>
            <Text style={styles.statLabel}>Words</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>2</Text>
            <Text style={styles.statLabel}>Photos</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>1</Text>
            <Text style={styles.statLabel}>Videos</Text>
          </View>
        </View>
      </View>

      <View style={styles.tipContainer}>
        <Icon name="lightbulb" size={20} color="#F59E0B" />
        <Text style={styles.tipText}>
          Tip: Take clear photos of signs with good lighting for better text recognition
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  header: {
    backgroundColor: '#fff',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  greeting: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 5,
  },
  studentName: {
    fontSize: 16,
    color: '#6B7280',
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    padding: 8,
    borderRadius: 6,
    marginTop: 10,
  },
  offlineText: {
    fontSize: 14,
    color: '#92400E',
    marginLeft: 6,
  },
  optionsContainer: {
    padding: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 15,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  optionCardDisabled: {
    opacity: 0.6,
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  optionContent: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  optionDescription: {
    fontSize: 14,
    color: '#6B7280',
  },
  textDisabled: {
    color: '#9CA3AF',
  },
  lockedOverlay: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  statsContainer: {
    padding: 20,
    paddingTop: 0,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 15,
    alignItems: 'center',
    marginHorizontal: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#10B981',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    color: '#6B7280',
  },
  tipContainer: {
    flexDirection: 'row',
    backgroundColor: '#FEF3C7',
    margin: 20,
    marginTop: 0,
    padding: 15,
    borderRadius: 8,
    alignItems: 'flex-start',
  },
  tipText: {
    flex: 1,
    fontSize: 14,
    color: '#92400E',
    marginLeft: 10,
    lineHeight: 20,
  },
});