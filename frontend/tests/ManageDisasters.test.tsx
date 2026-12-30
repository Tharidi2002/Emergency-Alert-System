// Tests the page where the admin manages disasters (US-DR-005). The backend is fake.

import { fireEvent, render, screen } from '@testing-library/react-native';
import { ManageDisastersScreen } from '../src/screens/ManageDisastersScreen';
import * as alertApi from '../src/services/alertApi';
import * as api from '../src/services/incidentApi';

// These parts need a real phone or browser, so they are replaced with empty ones.
jest.mock('../src/module07/services/api', () => ({ apiClient: {} }));
jest.mock('expo-location', () => ({}));
jest.mock('../src/services/incidentApi');
jest.mock('../src/services/alertApi');
// The map and the photos need a real phone or browser, so they are left out here.
jest.mock('../src/components/LocationMap', () => ({ LocationMap: () => null }));
jest.mock('../src/components/EvidenceList', () => ({ EvidenceList: () => null }));

jest.setTimeout(30000); // Gives slow computers enough time

const mockApi = jest.mocked(api);
const mockDeliveries = jest.mocked(alertApi.getAlertDeliveries);

const disaster = {
  id: 3,
  name: 'Colombo Flood',
  description: 'Roads are under water.',
  typeId: 1,
  type: 'Flood',
  severityId: 2,
  severity: 'High',
  latitude: 6.9271,
  longitude: 79.8612,
  createdAt: '2026-12-28T10:00:00Z',
  reportCount: 1,
};

const report = {
  id: 5,
  name: 'Water in houses',
  description: 'Two houses are flooded.',
  type: 'Flood',
  severity: 'Medium',
  reportedAt: '2026-12-28T10:00:00Z',
};

beforeEach(() => {
  mockDeliveries.mockResolvedValue([]);
  mockApi.getDisasters.mockResolvedValue([disaster]);
  mockApi.getDisaster.mockResolvedValue({ ...disaster, reports: [report] });
  mockApi.getReportOptions.mockResolvedValue([
    { id: 1, name: 'Flood', severities: [{ id: 2, name: 'High' }] },
  ]);
  mockApi.updateDisaster.mockResolvedValue(undefined);
});

it('shows a disaster together with its reports', async () => {
  render(<ManageDisastersScreen />);

  fireEvent.press(await screen.findByText('Colombo Flood'));

  expect(await screen.findByText('Reports (1)')).toBeTruthy();
  expect(screen.getByText('Water in houses')).toBeTruthy();
});

it('shows who got the alert, and why one failed (US-AN-003)', async () => {
  const triedAt = '2026-12-30T08:36:00Z';
  mockDeliveries.mockResolvedValue([
    { userId: 1, username: 'jane', sent: true, reason: null, read: true, triedAt },
    { userId: 2, username: 'sam', sent: false, reason: 'No device.', read: false, triedAt },
  ]);
  render(<ManageDisastersScreen />);

  fireEvent.press(await screen.findByText('Colombo Flood'));

  expect(await screen.findByText('jane')).toBeTruthy();
  expect(screen.getByText('Push sent')).toBeTruthy();
  expect(screen.getByText(/No device\./)).toBeTruthy();
  expect(mockDeliveries).toHaveBeenCalledWith(3);
});

it('saves the changes and shows a message box', async () => {
  render(<ManageDisastersScreen />);

  fireEvent.press(await screen.findByText('Colombo Flood'));
  fireEvent.press(await screen.findByText('Edit'));
  await screen.findByText('High'); // The form has finished loading
  fireEvent.changeText(screen.getByLabelText('Disaster name'), 'Colombo Flood 2');
  fireEvent.press(screen.getByText('Save Changes'));

  expect(await screen.findByText('Disaster #3 was updated.')).toBeTruthy();
  // Only the name changed. Everything else stayed the same.
  expect(mockApi.updateDisaster).toHaveBeenCalledWith(3, {
    name: 'Colombo Flood 2',
    description: 'Roads are under water.',
    latitude: 6.9271,
    longitude: 79.8612,
    disasterTypeId: 1,
    severityLevelId: 2,
  });
});

it('shows a message box when the disasters cannot be loaded', async () => {
  mockApi.getDisasters.mockRejectedValue(new Error('No connection'));
  render(<ManageDisastersScreen />);

  expect(await screen.findByText(/Could not load the disasters/)).toBeTruthy();
});

it('moves a report to another disaster', async () => {
  mockApi.getDisasters.mockResolvedValue([disaster, { ...disaster, id: 4, name: 'Kandy Flood' }]);
  mockApi.moveReport.mockResolvedValue(undefined);
  render(<ManageDisastersScreen />);

  fireEvent.press(await screen.findByText('Colombo Flood'));
  fireEvent.press(await screen.findByText('Move'));
  expect(screen.queryByText('#3 Colombo Flood')).toBeNull(); // It is already there
  fireEvent.press(screen.getByText('#4 Kandy Flood'));
  fireEvent.press(screen.getByText('Confirm'));

  expect(await screen.findByText('Report #5 was moved to disaster #4.')).toBeTruthy();
  expect(mockApi.moveReport).toHaveBeenCalledWith(5, 4);
});
