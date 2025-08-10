import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';

interface ErrorMessageProps {
  message: string | null | undefined;
  style?: any;
}

export function ErrorMessage({ message, style }: ErrorMessageProps) {
  if (!message) return null;

  return (
    <View style={[styles.container, style]} accessibilityRole="alert">
      <Icon name="error-outline" size={20} color="#DC2626" />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  text: {
    color: '#DC2626',
    fontSize: 14,
    marginLeft: 8,
    flex: 1,
  },
});