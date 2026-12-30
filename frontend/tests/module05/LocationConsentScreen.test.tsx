import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import LocationConsentScreen from '../../src/module05/screens/LocationConsentScreen';

jest.mock('expo-location', () => ({
  hasServicesEnabledAsync: jest.fn().mockResolvedValue(true),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

jest.mock('../../src/module05/services/location', () => ({
  getLocationConsent: jest.fn().mockResolvedValue(null),
}));

jest.mock('react-native-maps', () => ({
  __esModule: true,
  default: 'MapView',
  Marker: 'Marker',
}));

describe('onboarding screens', () => {
  afterEach(() => jest.clearAllMocks());

  it('saves a manually pinned location when GPS is not used', async () => {
    const onComplete = jest.fn(async (consentGranted: boolean, location?: { latitude: number; longitude: number; accuracyMeters?: number; source: 'GPS' | 'Manual' }) => {
      void consentGranted;
      void location;
    });
    render(<LocationConsentScreen onComplete={onComplete} />);

    fireEvent.changeText(screen.getByPlaceholderText('Latitude'), '7.2906');
    fireEvent.changeText(screen.getByPlaceholderText('Longitude'), '80.6337');
    fireEvent.press(screen.getByText('Save pinned location'));

    await waitFor(() => expect(onComplete).toHaveBeenCalledWith(false, {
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
