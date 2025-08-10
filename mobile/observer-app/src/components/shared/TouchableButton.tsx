import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  View,
  ViewStyle,
  TextStyle,
  TouchableOpacityProps,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import HapticFeedback from 'react-native-haptic-feedback';

export enum ButtonVariant {
  Primary = 'primary',
  Secondary = 'secondary',
  Danger = 'danger',
}

type ButtonSize = 'small' | 'medium' | 'large';

interface TouchableButtonProps extends Omit<TouchableOpacityProps, 'style'> {
  children: React.ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  loadingText?: string;
  disabled?: boolean;
  haptic?: boolean;
  leftIcon?: string;
  rightIcon?: string;
  style?: ViewStyle;
  textStyle?: TextStyle;
  onPress: () => void;
}

export function TouchableButton({
  children,
  variant = ButtonVariant.Primary,
  size = 'medium',
  fullWidth = false,
  loading = false,
  loadingText,
  disabled = false,
  haptic = true,
  leftIcon,
  rightIcon,
  style,
  textStyle,
  onPress,
  accessibilityLabel,
  ...rest
}: TouchableButtonProps) {
  const isDisabled = disabled || loading;

  const handlePress = () => {
    if (isDisabled) return;
    
    if (haptic) {
      HapticFeedback.trigger('impactLight');
    }
    
    onPress();
  };

  const getVariantStyles = (): ViewStyle => {
    switch (variant) {
      case ButtonVariant.Primary:
        return {
          backgroundColor: '#10B981',
        };
      case ButtonVariant.Secondary:
        return {
          backgroundColor: '#E5E7EB',
        };
      case ButtonVariant.Danger:
        return {
          backgroundColor: '#EF4444',
        };
      default:
        return {
          backgroundColor: '#10B981',
        };
    }
  };

  const getTextColor = (): string => {
    switch (variant) {
      case ButtonVariant.Secondary:
        return '#374151';
      default:
        return '#FFFFFF';
    }
  };

  const getSizeStyles = (): ViewStyle => {
    switch (size) {
      case 'small':
        return {
          paddingVertical: 6,
          paddingHorizontal: 12,
        };
      case 'large':
        return {
          paddingVertical: 14,
          paddingHorizontal: 28,
        };
      case 'medium':
      default:
        return {
          paddingVertical: 10,
          paddingHorizontal: 20,
        };
    }
  };

  const getTextSizeStyles = (): TextStyle => {
    switch (size) {
      case 'small':
        return {
          fontSize: 14,
        };
      case 'large':
        return {
          fontSize: 18,
        };
      case 'medium':
      default:
        return {
          fontSize: 16,
        };
    }
  };

  const buttonStyles: ViewStyle[] = [
    styles.button,
    getVariantStyles(),
    getSizeStyles(),
    fullWidth && styles.fullWidth,
    isDisabled && styles.disabled,
    style,
  ].filter(Boolean) as ViewStyle[];

  const textStyles: TextStyle[] = [
    styles.text,
    { color: getTextColor() },
    getTextSizeStyles(),
    textStyle,
  ].filter(Boolean) as TextStyle[];

  return (
    <TouchableOpacity
      testID="touchable-button"
      style={buttonStyles}
      onPress={handlePress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{
        disabled: isDisabled,
        busy: loading,
      }}
      {...rest}
    >
      <View style={styles.content}>
        {leftIcon && !loading && (
          <Icon
            testID="left-icon"
            name={leftIcon}
            size={size === 'small' ? 16 : size === 'large' ? 24 : 20}
            color={getTextColor()}
            style={styles.leftIcon}
          />
        )}
        
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator
              testID="loading-indicator"
              size="small"
              color={getTextColor()}
            />
            {loadingText && (
              <Text style={[textStyles, styles.loadingText]}>
                {loadingText}
              </Text>
            )}
          </View>
        ) : (
          <Text style={textStyles}>
            {children}
          </Text>
        )}
        
        {rightIcon && !loading && (
          <Icon
            testID="right-icon"
            name={rightIcon}
            size={size === 'small' ? 16 : size === 'large' ? 24 : 20}
            color={getTextColor()}
            style={styles.rightIcon}
          />
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.5,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontWeight: '600',
  },
  leftIcon: {
    marginRight: 8,
  },
  rightIcon: {
    marginLeft: 8,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loadingText: {
    marginLeft: 8,
  },
});