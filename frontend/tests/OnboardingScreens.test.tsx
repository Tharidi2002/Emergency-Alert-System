import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import PasswordResetScreen from '../src/screens/PasswordResetScreen';
import LocationConsentScreen from '../src/screens/LocationConsentScreen';

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

describe('onboarding screens', () => {
  afterEach(() => jest.clearAllMocks());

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

  it('saves a manually pinned location when GPS is not used', async () => {
    const onComplete = jest.fn(async (consentGranted: boolean, location?: { latitude: number; longitude: number; accuracyMeters?: number; source: 'GPS' | 'Manual' }) => {
      void consentGranted;
      void location;
    });
    render(<LocationConsentScreen onComplete={onComplete} />);

    fireEvent.changeText(screen.getByPlaceholderText('Latitude'), '7.2906');
    fireEvent.changeText(screen.getByPlaceholderText('Longitude'), '80.6337');
    fireEvent.press(screen.getByText('Save pinned location'));

    await waitFor(() => expect(onComplete).toHaveBeenCalledWith(true, {
      latitude: 7.2906,
      longitude: 80.6337,
      source: 'Manual',
    }));
  });

  it('allows the user to continue without location tracking', async () => {
    const onComplete = jest.fn(async (consentGranted: boolean) => {
      void consentGranted;
    });
    render(<LocationConsentScreen onComplete={onComplete} />);

    fireEvent.press(screen.getByText('Not now — continue without tracking'));

    await waitFor(() => expect(onComplete).toHaveBeenCalledWith(false));
  });
});
