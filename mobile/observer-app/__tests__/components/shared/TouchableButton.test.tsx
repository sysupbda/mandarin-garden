import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { TouchableButton, ButtonVariant } from '@/components/shared/TouchableButton';
import HapticFeedback from 'react-native-haptic-feedback';

// Mock haptic feedback
jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
  HapticFeedbackTypes: {
    impactLight: 'impactLight',
    impactMedium: 'impactMedium',
    impactHeavy: 'impactHeavy',
  },
}));

describe('TouchableButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Rendering', () => {
    it('renders with default primary variant', () => {
      const { getByText, getByTestId } = render(
        <TouchableButton onPress={jest.fn()}>
          Press Me
        </TouchableButton>
      );

      const button = getByTestId('touchable-button');
      expect(button).toBeTruthy();
      expect(getByText('Press Me')).toBeTruthy();
    });

    it('renders with secondary variant', () => {
      const { getByTestId } = render(
        <TouchableButton variant={ButtonVariant.Secondary} onPress={jest.fn()}>
          Cancel
        </TouchableButton>
      );

      const button = getByTestId('touchable-button');
      expect(button.props.style).toMatchObject(
        expect.objectContaining({
          backgroundColor: expect.stringMatching(/#[A-F0-9]{6}/i),
        })
      );
    });

    it('renders with danger variant', () => {
      const { getByTestId } = render(
        <TouchableButton variant={ButtonVariant.Danger} onPress={jest.fn()}>
          Delete
        </TouchableButton>
      );

      const button = getByTestId('touchable-button');
      expect(button.props.style).toMatchObject(
        expect.objectContaining({
          backgroundColor: expect.stringMatching(/#EF4444|#DC2626/i),
        })
      );
    });

    it('renders full width when specified', () => {
      const { getByTestId } = render(
        <TouchableButton fullWidth onPress={jest.fn()}>
          Full Width Button
        </TouchableButton>
      );

      const button = getByTestId('touchable-button');
      expect(button.props.style).toMatchObject(
        expect.objectContaining({
          width: '100%',
        })
      );
    });

    it('renders with custom style', () => {
      const customStyle = { marginTop: 20 };
      const { getByTestId } = render(
        <TouchableButton style={customStyle} onPress={jest.fn()}>
          Custom Style
        </TouchableButton>
      );

      const button = getByTestId('touchable-button');
      expect(button.props.style).toMatchObject(
        expect.objectContaining(customStyle)
      );
    });
  });

  describe('Interaction', () => {
    it('calls onPress when pressed', () => {
      const onPress = jest.fn();
      const { getByText } = render(
        <TouchableButton onPress={onPress}>
          Click Me
        </TouchableButton>
      );

      fireEvent.press(getByText('Click Me'));
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('triggers haptic feedback when pressed', () => {
      const { getByText } = render(
        <TouchableButton onPress={jest.fn()} haptic>
          Haptic Button
        </TouchableButton>
      );

      fireEvent.press(getByText('Haptic Button'));
      expect(HapticFeedback.trigger).toHaveBeenCalledWith('impactLight');
    });

    it('does not trigger haptic feedback when disabled', () => {
      const { getByText } = render(
        <TouchableButton onPress={jest.fn()} haptic={false}>
          No Haptic
        </TouchableButton>
      );

      fireEvent.press(getByText('No Haptic'));
      expect(HapticFeedback.trigger).not.toHaveBeenCalled();
    });

    it('does not call onPress when disabled', () => {
      const onPress = jest.fn();
      const { getByTestId } = render(
        <TouchableButton onPress={onPress} disabled>
          Disabled Button
        </TouchableButton>
      );

      const button = getByTestId('touchable-button');
      fireEvent.press(button);
      expect(onPress).not.toHaveBeenCalled();
    });

    it('shows disabled styling when disabled', () => {
      const { getByTestId } = render(
        <TouchableButton onPress={jest.fn()} disabled>
          Disabled
        </TouchableButton>
      );

      const button = getByTestId('touchable-button');
      expect(button.props.style).toMatchObject(
        expect.objectContaining({
          opacity: 0.5,
        })
      );
    });
  });

  describe('Loading State', () => {
    it('shows loading indicator when loading', () => {
      const { getByTestId, queryByText } = render(
        <TouchableButton onPress={jest.fn()} loading>
          Submit
        </TouchableButton>
      );

      expect(getByTestId('loading-indicator')).toBeTruthy();
      expect(queryByText('Submit')).toBeFalsy();
    });

    it('disables button when loading', () => {
      const onPress = jest.fn();
      const { getByTestId } = render(
        <TouchableButton onPress={onPress} loading>
          Loading Button
        </TouchableButton>
      );

      const button = getByTestId('touchable-button');
      fireEvent.press(button);
      expect(onPress).not.toHaveBeenCalled();
    });

    it('shows loading text when provided', () => {
      const { getByText } = render(
        <TouchableButton onPress={jest.fn()} loading loadingText="Processing...">
          Submit
        </TouchableButton>
      );

      expect(getByText('Processing...')).toBeTruthy();
    });
  });

  describe('Size Variants', () => {
    it('renders small size correctly', () => {
      const { getByTestId } = render(
        <TouchableButton onPress={jest.fn()} size="small">
          Small
        </TouchableButton>
      );

      const button = getByTestId('touchable-button');
      expect(button.props.style).toMatchObject(
        expect.objectContaining({
          paddingVertical: 6,
          paddingHorizontal: 12,
        })
      );
    });

    it('renders medium size correctly', () => {
      const { getByTestId } = render(
        <TouchableButton onPress={jest.fn()} size="medium">
          Medium
        </TouchableButton>
      );

      const button = getByTestId('touchable-button');
      expect(button.props.style).toMatchObject(
        expect.objectContaining({
          paddingVertical: 10,
          paddingHorizontal: 20,
        })
      );
    });

    it('renders large size correctly', () => {
      const { getByTestId } = render(
        <TouchableButton onPress={jest.fn()} size="large">
          Large
        </TouchableButton>
      );

      const button = getByTestId('touchable-button');
      expect(button.props.style).toMatchObject(
        expect.objectContaining({
          paddingVertical: 14,
          paddingHorizontal: 28,
        })
      );
    });
  });

  describe('Icon Support', () => {
    it('renders with left icon', () => {
      const { getByTestId } = render(
        <TouchableButton onPress={jest.fn()} leftIcon="check">
          Save
        </TouchableButton>
      );

      expect(getByTestId('left-icon')).toBeTruthy();
    });

    it('renders with right icon', () => {
      const { getByTestId } = render(
        <TouchableButton onPress={jest.fn()} rightIcon="arrow-forward">
          Next
        </TouchableButton>
      );

      expect(getByTestId('right-icon')).toBeTruthy();
    });

    it('renders with both icons', () => {
      const { getByTestId } = render(
        <TouchableButton 
          onPress={jest.fn()} 
          leftIcon="star" 
          rightIcon="arrow-forward"
        >
          Featured
        </TouchableButton>
      );

      expect(getByTestId('left-icon')).toBeTruthy();
      expect(getByTestId('right-icon')).toBeTruthy();
    });
  });

  describe('Accessibility', () => {
    it('has correct accessibility role', () => {
      const { getByRole } = render(
        <TouchableButton onPress={jest.fn()}>
          Accessible Button
        </TouchableButton>
      );

      expect(getByRole('button')).toBeTruthy();
    });

    it('has accessibility label when provided', () => {
      const { getByLabelText } = render(
        <TouchableButton 
          onPress={jest.fn()} 
          accessibilityLabel="Submit form"
        >
          Submit
        </TouchableButton>
      );

      expect(getByLabelText('Submit form')).toBeTruthy();
    });

    it('indicates disabled state for accessibility', () => {
      const { getByTestId } = render(
        <TouchableButton onPress={jest.fn()} disabled>
          Disabled
        </TouchableButton>
      );

      const button = getByTestId('touchable-button');
      expect(button.props.accessibilityState).toMatchObject({
        disabled: true,
      });
    });

    it('indicates loading state for accessibility', () => {
      const { getByTestId } = render(
        <TouchableButton onPress={jest.fn()} loading>
          Loading
        </TouchableButton>
      );

      const button = getByTestId('touchable-button');
      expect(button.props.accessibilityState).toMatchObject({
        busy: true,
      });
    });
  });
});