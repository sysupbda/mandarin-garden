import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
} from 'react-native';
import QRCodeScanner from 'react-native-qrcode-scanner';
import { RNCamera } from 'react-native-camera';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useAuthStore } from '@/stores/authStore';
import { validateInvitation } from '@services/api';
import HapticFeedback from 'react-native-haptic-feedback';

export function ScanInvitationScreen() {
  const [showScanner, setShowScanner] = useState(false);
  const [invitationCode, setInvitationCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { setInvitation } = useAuthStore();

  const handleValidateInvitation = useCallback(async (code: string) => {
    if (!code || code.length < 6) {
      Alert.alert('Invalid Code', 'Please enter a valid invitation code');
      return;
    }

    setIsLoading(true);
    try {
      const result = await validateInvitation(code);
      if (result.valid) {
        HapticFeedback.trigger('notificationSuccess');
        setInvitation(result);
      } else {
        HapticFeedback.trigger('notificationError');
        Alert.alert('Invalid Invitation', 'This invitation code is invalid or has expired');
      }
    } catch (error) {
      HapticFeedback.trigger('notificationError');
      Alert.alert('Error', 'Failed to validate invitation. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [setInvitation]);

  const onQRCodeRead = useCallback((e: any) => {
    const code = e.data;
    // Extract invitation code from URL if it's a full URL
    const match = code.match(/observe\/([A-Z0-9]+)/i);
    const extractedCode = match ? match[1] : code;
    
    setShowScanner(false);
    setInvitationCode(extractedCode);
    handleValidateInvitation(extractedCode);
  }, [handleValidateInvitation]);

  if (showScanner) {
    return (
      <QRCodeScanner
        onRead={onQRCodeRead}
        flashMode={RNCamera.Constants.FlashMode.off}
        topContent={
          <View style={styles.scannerHeader}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => setShowScanner(false)}>
              <Icon name="arrow-back" size={24} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.scannerTitle}>Scan Invitation QR Code</Text>
          </View>
        }
        bottomContent={
          <View style={styles.scannerBottom}>
            <Text style={styles.scannerHint}>
              Position the QR code within the frame
            </Text>
          </View>
        }
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.content}>
        <View style={styles.logoContainer}>
          <Text style={styles.logo}>🌱</Text>
          <Text style={styles.title}>Taiwan Garden</Text>
          <Text style={styles.subtitle}>Observer Portal</Text>
        </View>

        <View style={styles.formContainer}>
          <Text style={styles.instructions}>
            Enter your invitation code or scan the QR code shared by the student
          </Text>

          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Enter invitation code"
              value={invitationCode}
              onChangeText={setInvitationCode}
              autoCapitalize="characters"
              maxLength={12}
              editable={!isLoading}
            />
            <TouchableOpacity
              style={styles.scanButton}
              onPress={() => setShowScanner(true)}
              disabled={isLoading}>
              <Icon name="qr-code-scanner" size={24} color="#10B981" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.submitButton, isLoading && styles.submitButtonDisabled]}
            onPress={() => handleValidateInvitation(invitationCode)}
            disabled={isLoading}>
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitButtonText}>Validate Invitation</Text>
            )}
          </TouchableOpacity>

          <Text style={styles.helpText}>
            No invitation code? Ask the student to share one from their dashboard.
          </Text>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logo: {
    fontSize: 72,
    marginBottom: 10,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 5,
  },
  subtitle: {
    fontSize: 18,
    color: '#6B7280',
  },
  formContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  instructions: {
    fontSize: 16,
    color: '#4B5563',
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 22,
  },
  inputContainer: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#F9FAFB',
  },
  scanButton: {
    marginLeft: 10,
    justifyContent: 'center',
    alignItems: 'center',
    width: 50,
    height: 50,
    borderRadius: 8,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#10B981',
  },
  submitButton: {
    backgroundColor: '#10B981',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 15,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  helpText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 20,
  },
  scannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#10B981',
  },
  backButton: {
    marginRight: 15,
  },
  scannerTitle: {
    fontSize: 18,
    color: '#fff',
    fontWeight: 'bold',
  },
  scannerBottom: {
    padding: 20,
  },
  scannerHint: {
    fontSize: 16,
    color: '#4B5563',
    textAlign: 'center',
  },
});