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
    // Issue: The mock used void statements only to suppress unused parameter warnings.
    // This fix leaves parameters unconsumed and verifies the exact call below.
    const onComplete = jest.fn(async () => undefined);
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
    // Issue: The mock used a void statement that did not add an assertion.
    // This fix leaves the mock callback minimal and verifies the call below.
    const onComplete = jest.fn(async () => undefined);
    render(<LocationConsentScreen onComplete={onComplete} />);

    fireEvent.press(screen.getByText('Not now — continue without tracking'));

    await waitFor(() => expect(onComplete).toHaveBeenCalledWith(false));
  });

  it('rejects whitespace-only manual coordinates', async () => {
    // Issue: Number(" ") was converted to valid zero and could submit an unintended location.
    // This test verifies that whitespace-only coordinates are blocked.
    const onComplete = jest.fn(async () => undefined);
    render(<LocationConsentScreen onComplete={onComplete} />);

    fireEvent.changeText(screen.getByPlaceholderText('Latitude'), ' ');
    fireEvent.changeText(screen.getByPlaceholderText('Longitude'), ' ');
    fireEvent.press(screen.getByText('Save pinned location'));

    expect(await screen.findByText('Enter a valid latitude and longitude.')).toBeTruthy();
    expect(onComplete).not.toHaveBeenCalled();
  });
});
