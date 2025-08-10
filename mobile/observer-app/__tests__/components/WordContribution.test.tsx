import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { WordContributionForm } from '@/components/WordContributionForm';
import { useAuthStore } from '@/stores/authStore';
import * as api from '@/services/api';

// Mock dependencies
jest.mock('@/stores/authStore');
jest.mock('@/services/api');
jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
}));

describe('WordContributionForm', () => {
  const mockInvitation = {
    code: 'test-code-123',
    studentName: 'Test Student',
    permissions: ['contribute_words'],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (useAuthStore as jest.Mock).mockReturnValue({
      invitation: mockInvitation,
    });
  });

  it('renders all input fields correctly', () => {
    const { getByPlaceholderText, getByText } = render(
      <WordContributionForm onSuccess={jest.fn()} />
    );

    expect(getByPlaceholderText('e.g., 你好')).toBeTruthy();
    expect(getByPlaceholderText('e.g., 你好 (simplified)')).toBeTruthy();
    expect(getByPlaceholderText('hello, hi')).toBeTruthy();
    expect(getByText('Add Word')).toBeTruthy();
  });

  it('validates required fields before submission', async () => {
    const { getByText, getByPlaceholderText } = render(
      <WordContributionForm onSuccess={jest.fn()} />
    );

    const submitButton = getByText('Add Word');
    fireEvent.press(submitButton);

    await waitFor(() => {
      expect(api.contributeWord).not.toHaveBeenCalled();
    });
  });

  it('submits word contribution successfully', async () => {
    const onSuccess = jest.fn();
    (api.contributeWord as jest.Mock).mockResolvedValue({
      contribution_id: 'contrib-123',
      status: 'pending',
    });

    const { getByText, getByPlaceholderText } = render(
      <WordContributionForm onSuccess={onSuccess} />
    );

    // Fill in form
    fireEvent.changeText(getByPlaceholderText('e.g., 你好'), '早安');
    fireEvent.changeText(getByPlaceholderText('e.g., 你好 (simplified)'), '早安');
    fireEvent.changeText(getByPlaceholderText('hello, hi'), 'good morning');

    // Submit
    const submitButton = getByText('Add Word');
    fireEvent.press(submitButton);

    await waitFor(() => {
      expect(api.contributeWord).toHaveBeenCalledWith(
        'test-code-123',
        {
          traditional: '早安',
          simplified: '早安',
          english: ['good morning'],
          category: 'general',
        }
      );
      expect(onSuccess).toHaveBeenCalled();
    });
  });

  it('handles multiple English translations', async () => {
    const { getByPlaceholderText, getByText } = render(
      <WordContributionForm onSuccess={jest.fn()} />
    );

    const englishInput = getByPlaceholderText('hello, hi');
    fireEvent.changeText(englishInput, 'thank you, thanks, appreciate');

    fireEvent.changeText(getByPlaceholderText('e.g., 你好'), '謝謝');
    fireEvent.changeText(getByPlaceholderText('e.g., 你好 (simplified)'), '谢谢');

    fireEvent.press(getByText('Add Word'));

    await waitFor(() => {
      expect(api.contributeWord).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          english: ['thank you', 'thanks', 'appreciate'],
        })
      );
    });
  });

  it('shows loading state during submission', async () => {
    (api.contributeWord as jest.Mock).mockImplementation(
      () => new Promise(resolve => setTimeout(resolve, 100))
    );

    const { getByText, getByPlaceholderText, queryByTestId } = render(
      <WordContributionForm onSuccess={jest.fn()} />
    );

    fireEvent.changeText(getByPlaceholderText('e.g., 你好'), '測試');
    fireEvent.changeText(getByPlaceholderText('e.g., 你好 (simplified)'), '测试');
    fireEvent.changeText(getByPlaceholderText('hello, hi'), 'test');

    fireEvent.press(getByText('Add Word'));

    await waitFor(() => {
      expect(queryByTestId('loading-indicator')).toBeTruthy();
    });
  });

  it('handles API errors gracefully', async () => {
    const mockError = new Error('Network error');
    (api.contributeWord as jest.Mock).mockRejectedValue(mockError);

    const { getByText, getByPlaceholderText } = render(
      <WordContributionForm onSuccess={jest.fn()} />
    );

    fireEvent.changeText(getByPlaceholderText('e.g., 你好'), '錯誤');
    fireEvent.changeText(getByPlaceholderText('e.g., 你好 (simplified)'), '错误');
    fireEvent.changeText(getByPlaceholderText('hello, hi'), 'error');

    fireEvent.press(getByText('Add Word'));

    await waitFor(() => {
      expect(getByText('Failed to add word. Please try again.')).toBeTruthy();
    });
  });

  it('clears form after successful submission', async () => {
    (api.contributeWord as jest.Mock).mockResolvedValue({
      contribution_id: 'contrib-456',
      status: 'pending',
    });

    const { getByText, getByPlaceholderText } = render(
      <WordContributionForm onSuccess={jest.fn()} />
    );

    const traditionalInput = getByPlaceholderText('e.g., 你好');
    const simplifiedInput = getByPlaceholderText('e.g., 你好 (simplified)');
    const englishInput = getByPlaceholderText('hello, hi');

    fireEvent.changeText(traditionalInput, '再見');
    fireEvent.changeText(simplifiedInput, '再见');
    fireEvent.changeText(englishInput, 'goodbye');

    fireEvent.press(getByText('Add Word'));

    await waitFor(() => {
      expect(traditionalInput.props.value).toBe('');
      expect(simplifiedInput.props.value).toBe('');
      expect(englishInput.props.value).toBe('');
    });
  });

  it('disables form when no permissions', () => {
    (useAuthStore as jest.Mock).mockReturnValue({
      invitation: {
        ...mockInvitation,
        permissions: ['view_progress'], // No contribute_words permission
      },
    });

    const { getByText } = render(
      <WordContributionForm onSuccess={jest.fn()} />
    );

    expect(getByText('You do not have permission to contribute words')).toBeTruthy();
  });
});