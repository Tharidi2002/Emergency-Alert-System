import { fireEvent, render, screen } from '@testing-library/react-native';
import { RadiusSettingsScreen } from '../src/screens/RadiusSettingsScreen';

function setup(): {
  saveConfiguration: jest.Mock;
  saveOverride: jest.Mock;
  getRadius: jest.Mock;
} {
  const saveConfiguration = jest.fn().mockResolvedValue(undefined);
  const saveOverride = jest.fn().mockResolvedValue(undefined);
  const getRadius = jest.fn().mockResolvedValue(8);

  render(<RadiusSettingsScreen
    saveConfiguration={saveConfiguration}
    saveOverride={saveOverride}
    getRadius={getRadius}
  />);

  return { saveConfiguration, saveOverride, getRadius };
}

function enterCategory(): void {
  fireEvent.changeText(screen.getByLabelText('Disaster type ID'), '1');
  fireEvent.changeText(screen.getByLabelText('Severity ID'), '2');
}

describe('RadiusSettingsScreen', () => {
  it('saves a valid configuration', async () => {
    const { saveConfiguration } = setup();
    enterCategory();
    fireEvent.changeText(screen.getByLabelText('Notification radius'), '5');
    fireEvent.press(screen.getByText('Save configuration'));
    expect(await screen.findByText('Configuration saved.')).toBeTruthy();
    expect(saveConfiguration).toHaveBeenCalledWith(1, 2, 5);
  });

  it('saves a disaster-specific override', async () => {
    const { saveOverride } = setup();
    fireEvent.changeText(screen.getByLabelText('Disaster ID'), '10');
    fireEvent.changeText(screen.getByLabelText('Notification radius'), '8');
    fireEvent.press(screen.getByText('Save override'));
    expect(await screen.findByText('Override saved.')).toBeTruthy();
    expect(saveOverride).toHaveBeenCalledWith(10, 8);
  });

  it('retrieves the effective radius', async () => {
    const { getRadius } = setup();
    enterCategory();
    fireEvent.changeText(screen.getByLabelText('Disaster ID'), '10');
    fireEvent.press(screen.getByText('Retrieve radius'));
    expect(await screen.findByText('Effective radius: 8')).toBeTruthy();
    expect(getRadius).toHaveBeenCalledWith(1, 2, 10);
  });

  it('rejects a negative radius', () => {
    const { saveConfiguration } = setup();
    enterCategory();
    fireEvent.changeText(screen.getByLabelText('Notification radius'), '-5');
    fireEvent.press(screen.getByText('Save configuration'));
    expect(screen.getByText('Enter a positive radius.')).toBeTruthy();
    expect(saveConfiguration).not.toHaveBeenCalled();
  });
});