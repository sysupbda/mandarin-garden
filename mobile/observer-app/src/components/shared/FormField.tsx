import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TextInputProps,
  ViewStyle,
  TextStyle,
} from 'react-native';

interface FormFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  helperText?: string;
  required?: boolean;
  containerStyle?: ViewStyle;
  inputStyle?: TextStyle;
  labelStyle?: TextStyle;
  showErrorImmediately?: boolean;
}

export function FormField({
  label,
  value,
  onChangeText,
  error,
  helperText,
  required = false,
  containerStyle,
  inputStyle,
  labelStyle,
  showErrorImmediately = false,
  editable = true,
  onFocus,
  onBlur,
  accessibilityLabel,
  ...rest
}: FormFieldProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [hasBeenTouched, setHasBeenTouched] = useState(false);

  const handleFocus = (e: any) => {
    setIsFocused(true);
    onFocus?.(e);
  };

  const handleBlur = (e: any) => {
    setIsFocused(false);
    setHasBeenTouched(true);
    onBlur?.(e);
  };

  const shouldShowError = error && (showErrorImmediately || hasBeenTouched);

  const getInputBorderColor = () => {
    if (shouldShowError) return '#EF4444';
    if (isFocused) return '#10B981';
    return '#D1D5DB';
  };

  return (
    <View 
      testID="form-field-container"
      style={[styles.container, containerStyle]}
    >
      <Text style={[styles.label, labelStyle]}>
        {label}{required && ' *'}
      </Text>
      
      <TextInput
        testID="form-field-input"
        style={[
          styles.input,
          {
            borderColor: getInputBorderColor(),
            backgroundColor: editable ? '#FFFFFF' : '#F3F4F6',
          },
          isFocused && styles.inputFocused,
          shouldShowError && styles.inputError,
          inputStyle,
        ]}
        value={value}
        onChangeText={onChangeText}
        onFocus={handleFocus}
        onBlur={handleBlur}
        editable={editable}
        accessibilityLabel={accessibilityLabel || label}
        accessibilityState={{
          invalid: !!shouldShowError,
          disabled: !editable,
        }}
        {...rest}
      />
      
      {shouldShowError && (
        <Text style={styles.errorText} accessibilityRole="alert">
          {error}
        </Text>
      )}
      
      {helperText && !shouldShowError && (
        <Text style={styles.helperText}>
          {helperText}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: '#111827',
    backgroundColor: '#FFFFFF',
  },
  inputFocused: {
    borderWidth: 2,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  inputError: {
    borderColor: '#EF4444',
  },
  errorText: {
    fontSize: 12,
    color: '#EF4444',
    marginTop: 4,
  },
  helperText: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
  },
});