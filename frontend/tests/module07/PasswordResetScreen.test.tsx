import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import PasswordResetScreen from '../../src/module07/screens/PasswordResetScreen';

describe('password reset screen', () => {
  it('validates password confirmation before submitting a reset', async () => {
    const onSubmit = jest.fn<Promise<void>, [string, string]>().mockResolvedValue(undefined);
    render(<PasswordResetScreen onSubmit={onSubmit} />);

    fireEvent.changeText(screen.getByPlaceholderText('Current password'), 'temporary');
    fireEvent.changeText(screen.getByPlaceholderText('New password'), 'new-password');
    fireEvent.changeText(screen.getByPlaceholderText('Confirm new password'), 'different');
    fireEvent.press(screen.getByText('Save new password'));

    expect(await screen.findByText('The new passwords do not match.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits a valid password reset', async () => {
    const onSubmit = jest.fn<Promise<void>, [string, string]>().mockResolvedValue(undefined);
    render(<PasswordResetScreen onSubmit={onSubmit} />);

    fireEvent.changeText(screen.getByPlaceholderText('Current password'), 'temporary');
    fireEvent.changeText(screen.getByPlaceholderText('New password'), 'new-password');
    fireEvent.changeText(screen.getByPlaceholderText('Confirm new password'), 'new-password');
    fireEvent.press(screen.getByText('Save new password'));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('temporary', 'new-password'));
  });
});
