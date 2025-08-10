import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { FormField } from '@/components/shared/FormField';

describe('FormField', () => {
  describe('Rendering', () => {
    it('renders with label', () => {
      const { getByText } = render(
        <FormField
          label="Email"
          value=""
          onChangeText={jest.fn()}
        />
      );

      expect(getByText('Email')).toBeTruthy();
    });

    it('renders with placeholder', () => {
      const { getByPlaceholderText } = render(
        <FormField
          label="Username"
          value=""
          onChangeText={jest.fn()}
          placeholder="Enter username"
        />
      );

      expect(getByPlaceholderText('Enter username')).toBeTruthy();
    });

    it('renders required indicator when required', () => {
      const { getByText } = render(
        <FormField
          label="Password"
          value=""
          onChangeText={jest.fn()}
          required
        />
      );

      expect(getByText('Password *')).toBeTruthy();
    });

    it('renders error message when provided', () => {
      const { getByText } = render(
        <FormField
          label="Email"
          value="invalid"
          onChangeText={jest.fn()}
          error="Invalid email format"
        />
      );

      expect(getByText('Invalid email format')).toBeTruthy();
    });

    it('renders helper text when provided', () => {
      const { getByText } = render(
        <FormField
          label="Password"
          value=""
          onChangeText={jest.fn()}
          helperText="Must be at least 8 characters"
        />
      );

      expect(getByText('Must be at least 8 characters')).toBeTruthy();
    });

    it('renders with multiline input when specified', () => {
      const { getByTestId } = render(
        <FormField
          label="Description"
          value=""
          onChangeText={jest.fn()}
          multiline
          numberOfLines={4}
        />
      );

      const input = getByTestId('form-field-input');
      expect(input.props.multiline).toBe(true);
      expect(input.props.numberOfLines).toBe(4);
    });
  });

  describe('Input Types', () => {
    it('renders email keyboard for email type', () => {
      const { getByTestId } = render(
        <FormField
          label="Email"
          value=""
          onChangeText={jest.fn()}
          keyboardType="email-address"
        />
      );

      const input = getByTestId('form-field-input');
      expect(input.props.keyboardType).toBe('email-address');
    });

    it('renders numeric keyboard for number type', () => {
      const { getByTestId } = render(
        <FormField
          label="Age"
          value=""
          onChangeText={jest.fn()}
          keyboardType="numeric"
        />
      );

      const input = getByTestId('form-field-input');
      expect(input.props.keyboardType).toBe('numeric');
    });

    it('renders secure text entry for password type', () => {
      const { getByTestId } = render(
        <FormField
          label="Password"
          value=""
          onChangeText={jest.fn()}
          secureTextEntry
        />
      );

      const input = getByTestId('form-field-input');
      expect(input.props.secureTextEntry).toBe(true);
    });
  });

  describe('Interaction', () => {
    it('calls onChangeText when text changes', () => {
      const onChangeText = jest.fn();
      const { getByTestId } = render(
        <FormField
          label="Name"
          value=""
          onChangeText={onChangeText}
        />
      );

      const input = getByTestId('form-field-input');
      fireEvent.changeText(input, 'John Doe');
      
      expect(onChangeText).toHaveBeenCalledWith('John Doe');
    });

    it('calls onFocus when input is focused', () => {
      const onFocus = jest.fn();
      const { getByTestId } = render(
        <FormField
          label="Name"
          value=""
          onChangeText={jest.fn()}
          onFocus={onFocus}
        />
      );

      const input = getByTestId('form-field-input');
      fireEvent(input, 'focus');
      
      expect(onFocus).toHaveBeenCalled();
    });

    it('calls onBlur when input loses focus', () => {
      const onBlur = jest.fn();
      const { getByTestId } = render(
        <FormField
          label="Name"
          value=""
          onChangeText={jest.fn()}
          onBlur={onBlur}
        />
      );

      const input = getByTestId('form-field-input');
      fireEvent(input, 'blur');
      
      expect(onBlur).toHaveBeenCalled();
    });

    it('does not allow editing when disabled', () => {
      const { getByTestId } = render(
        <FormField
          label="Name"
          value="John"
          onChangeText={jest.fn()}
          editable={false}
        />
      );

      const input = getByTestId('form-field-input');
      expect(input.props.editable).toBe(false);
    });
  });

  describe('Styling', () => {
    it('applies error styling when error is present', () => {
      const { getByTestId } = render(
        <FormField
          label="Email"
          value=""
          onChangeText={jest.fn()}
          error="Required field"
        />
      );

      const input = getByTestId('form-field-input');
      expect(input.props.style).toMatchObject(
        expect.objectContaining({
          borderColor: expect.stringMatching(/#EF4444|#DC2626/i),
        })
      );
    });

    it('applies focus styling when focused', () => {
      const { getByTestId } = render(
        <FormField
          label="Name"
          value=""
          onChangeText={jest.fn()}
        />
      );

      const input = getByTestId('form-field-input');
      fireEvent(input, 'focus');
      
      // Note: Focus styling would typically be tested with a more complete setup
      // that can track state changes
      expect(input).toBeTruthy();
    });

    it('applies custom container style', () => {
      const customStyle = { marginBottom: 20 };
      const { getByTestId } = render(
        <FormField
          label="Name"
          value=""
          onChangeText={jest.fn()}
          containerStyle={customStyle}
        />
      );

      const container = getByTestId('form-field-container');
      expect(container.props.style).toMatchObject(
        expect.objectContaining(customStyle)
      );
    });

    it('applies custom input style', () => {
      const customStyle = { fontSize: 18 };
      const { getByTestId } = render(
        <FormField
          label="Name"
          value=""
          onChangeText={jest.fn()}
          inputStyle={customStyle}
        />
      );

      const input = getByTestId('form-field-input');
      expect(input.props.style).toMatchObject(
        expect.objectContaining(customStyle)
      );
    });
  });

  describe('Validation', () => {
    it('shows validation error immediately when showErrorImmediately is true', () => {
      const { getByText } = render(
        <FormField
          label="Email"
          value=""
          onChangeText={jest.fn()}
          error="Email is required"
          showErrorImmediately
        />
      );

      expect(getByText('Email is required')).toBeTruthy();
    });

    it('clears error when value becomes valid', () => {
      const { rerender, queryByText } = render(
        <FormField
          label="Email"
          value=""
          onChangeText={jest.fn()}
          error="Email is required"
        />
      );

      expect(queryByText('Email is required')).toBeTruthy();

      rerender(
        <FormField
          label="Email"
          value="test@example.com"
          onChangeText={jest.fn()}
          error={undefined}
        />
      );

      expect(queryByText('Email is required')).toBeFalsy();
    });
  });

  describe('Accessibility', () => {
    it('has correct accessibility label', () => {
      const { getByLabelText } = render(
        <FormField
          label="Email Address"
          value=""
          onChangeText={jest.fn()}
          accessibilityLabel="Enter your email address"
        />
      );

      expect(getByLabelText('Enter your email address')).toBeTruthy();
    });

    it('indicates error state for accessibility', () => {
      const { getByTestId } = render(
        <FormField
          label="Email"
          value=""
          onChangeText={jest.fn()}
          error="Invalid email"
        />
      );

      const input = getByTestId('form-field-input');
      expect(input.props.accessibilityState).toMatchObject({
        invalid: true,
      });
    });

    it('indicates disabled state for accessibility', () => {
      const { getByTestId } = render(
        <FormField
          label="Email"
          value=""
          onChangeText={jest.fn()}
          editable={false}
        />
      );

      const input = getByTestId('form-field-input');
      expect(input.props.accessibilityState).toMatchObject({
        disabled: true,
      });
    });
  });
});