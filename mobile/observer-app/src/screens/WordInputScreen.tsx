import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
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
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Traditional Chinese *</Text>
            <TextInput
              style={styles.input}
              value={traditional}
              onChangeText={setTraditional}
              placeholder="e.g., 你好"
              placeholderTextColor="#9CA3AF"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Simplified Chinese (optional)</Text>
            <TextInput
              style={styles.input}
              value={simplified}
              onChangeText={setSimplified}
              placeholder="Leave empty if same as traditional"
              placeholderTextColor="#9CA3AF"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>English Translation *</Text>
            <TextInput
              style={styles.input}
              value={english}
              onChangeText={setEnglish}
              placeholder="hello, hi (comma-separated)"
              placeholderTextColor="#9CA3AF"
            />
          </View>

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

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Notes (optional)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Context or usage notes"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={3}
            />
          </View>

          <TouchableOpacity
            style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={isSubmitting}>
            <Text style={styles.submitButtonText}>
              {isSubmitting ? 'Submitting...' : 'Submit Word'}
            </Text>
          </TouchableOpacity>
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
  label: {
    fontSize: 16,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
    color: '#111827',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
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
  submitButton: {
    backgroundColor: '#10B981',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});