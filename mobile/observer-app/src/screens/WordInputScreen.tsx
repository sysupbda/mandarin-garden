import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAuthStore } from '@/stores/authStore';
import { contributeWord } from '@services/api';
import { showContributionSuccess } from '@services/notifications';
import HapticFeedback from 'react-native-haptic-feedback';
import { TouchableButton, ButtonVariant, FormField, Card } from '@/components/shared';

export function WordInputScreen() {
  const navigation = useNavigation();
  const { invitation } = useAuthStore();
  const [traditional, setTraditional] = useState('');
  const [simplified, setSimplified] = useState('');
  const [english, setEnglish] = useState('');
  const [category, setCategory] = useState('general');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!traditional || !english) {
      Alert.alert('Missing Information', 'Please fill in at least Traditional Chinese and English translation');
      return;
    }

    setIsSubmitting(true);
    try {
      await contributeWord(invitation!.code, {
        traditional,
        simplified: simplified || traditional,
        english: english.split(',').map(s => s.trim()),
        category,
        notes: notes || undefined,
      });
      
      HapticFeedback.trigger('notificationSuccess');
      showContributionSuccess('word');
      
      // Clear form
      setTraditional('');
      setSimplified('');
      setEnglish('');
      setNotes('');
      
      Alert.alert('Success', 'Word contributed successfully!', [
        { text: 'Add Another', style: 'cancel' },
        { text: 'Done', onPress: () => navigation.goBack() },
      ]);
    } catch (error) {
      HapticFeedback.trigger('notificationError');
      Alert.alert('Error', 'Failed to submit word. It will be retried when connection is available.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView style={styles.scrollView}>
        <View style={styles.form}>
          <FormField
            label="Traditional Chinese"
            value={traditional}
            onChangeText={setTraditional}
            placeholder="e.g., 你好"
            required
          />

          <FormField
            label="Simplified Chinese (optional)"
            value={simplified}
            onChangeText={setSimplified}
            placeholder="Leave empty if same as traditional"
          />

          <FormField
            label="English Translation"
            value={english}
            onChangeText={setEnglish}
            placeholder="hello, hi (comma-separated)"
            required
          />

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Category</Text>
            <View style={styles.categoryContainer}>
              {['general', 'food', 'transport', 'daily'].map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[
                    styles.categoryButton,
                    category === cat && styles.categoryButtonActive,
                  ]}
                  onPress={() => setCategory(cat)}>
                  <Text
                    style={[
                      styles.categoryText,
                      category === cat && styles.categoryTextActive,
                    ]}>
                    {cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <FormField
            label="Notes (optional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Context or usage notes"
            multiline
            numberOfLines={3}
          />

          <TouchableButton
            variant={ButtonVariant.Primary}
            onPress={handleSubmit}
            loading={isSubmitting}
            loadingText="Submitting..."
            fullWidth
          >
            Submit Word
          </TouchableButton>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  scrollView: {
    flex: 1,
  },
  form: {
    padding: 20,
  },
  inputGroup: {
    marginBottom: 20,
  },
  categoryContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#fff',
  },
  categoryButtonActive: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  categoryText: {
    fontSize: 14,
    color: '#6B7280',
  },
  categoryTextActive: {
    color: '#fff',
  },
});