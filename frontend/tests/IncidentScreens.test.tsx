// Tests the Module 1 screens. The backend is replaced with fake answers.

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { NotificationBell } from '../src/components/NotificationBell';
import { NewReportsScreen } from '../src/screens/NewReportsScreen';
import { ReportIncidentScreen } from '../src/screens/ReportIncidentScreen';
import * as api from '../src/services/incidentApi';

// These parts need a real phone or browser, so they are replaced with empty ones.
jest.mock('../src/module07/services/api', () => ({ apiClient: {} }));
jest.mock('expo-location', () => ({}));
jest.mock('../src/services/incidentApi');
// The map and the photo parts need a real phone or browser, so they are left out here.
jest.mock('../src/components/LocationMap', () => ({ LocationMap: () => null }));
jest.mock('../src/components/EvidencePicker', () => ({ EvidencePicker: () => null }));
jest.mock('../src/components/EvidenceList', () => ({ EvidenceList: () => null }));

jest.setTimeout(30000); // Gives slow computers enough time

const mockApi = jest.mocked(api);

const report = {
  id: 5,
  name: 'House on fire',
  description: 'Smoke is coming from the roof.',
  type: 'Fire',
  severity: 'High',
  latitude: 6.9271,
  longitude: 79.8612,
  reportedAt: '2026-12-28T10:00:00Z',
};

const notification = {
  id: 1,
  message: 'New incident report: House on fire',
  incidentId: 5,
  createdAt: '2026-12-28T10:00:00Z',
  viewed: false,
};

beforeEach(() => {
  jest.useFakeTimers(); // Lets a test skip the 15 second wait of the bell
  mockApi.getReportOptions.mockResolvedValue([
    { id: 1, name: 'Fire', severities: [{ id: 3, name: 'High' }] },
  ]);
  mockApi.getDisasterChoices.mockResolvedValue([{ id: 2, name: 'City Fire', type: 'Fire' }]);
  mockApi.getNewIncidents.mockResolvedValue([report]);
  mockApi.getNotifications.mockResolvedValue([]);
  mockApi.rejectIncident.mockResolvedValue(undefined);
  mockApi.verifyIncident.mockResolvedValue(undefined);
  mockApi.markReportViewed.mockResolvedValue(undefined);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Report an incident (US-DR-001)', () => {
  it('sends the report and shows its number in a message box', async () => {
    mockApi.submitIncident.mockResolvedValue(12);
    render(<ReportIncidentScreen />);

    fireEvent.press(await screen.findByText('Fire'));
    fireEvent.press(screen.getByText('High'));
    fireEvent.changeText(screen.getByLabelText('What happened?'), 'House on fire');
    fireEvent.changeText(screen.getByLabelText('Latitude'), '6.9271');
    fireEvent.changeText(screen.getByLabelText('Longitude'), '79.8612');
    fireEvent.changeText(screen.getByLabelText('Description'), 'Smoke from the roof');
    fireEvent.press(screen.getByText('Submit Report'));

    expect(await screen.findByText(/reference number is 12/)).toBeTruthy();
    expect(mockApi.submitIncident).toHaveBeenCalledWith({
      name: 'House on fire',
      description: 'Smoke from the roof',
      latitude: 6.9271,
      longitude: 79.8612,
      disasterTypeId: 1,
      severityLevelId: 3,
    });
  });

  it('shows the mistakes in a message box', async () => {
    mockApi.submitIncident.mockRejectedValue({
      isAxiosError: true,
      response: { data: { details: ['Name is required.'] } },
    });
    render(<ReportIncidentScreen />);
    await screen.findByText('Fire');

    fireEvent.press(screen.getByText('Submit Report'));

    expect(await screen.findByText('Name is required.')).toBeTruthy();
  });
});

describe('Check new reports (US-DR-004)', () => {
  it('shows the details of a waiting report', async () => {
    render(<NewReportsScreen />);

    expect(await screen.findByText('House on fire')).toBeTruthy();
    expect(screen.getByText('Smoke is coming from the roof.')).toBeTruthy();
    expect(screen.getByText('Location: 6.9271, 79.8612')).toBeTruthy();
  });

  it('links a report to an existing disaster', async () => {
    render(<NewReportsScreen />);

    fireEvent.press(await screen.findByText('Verify'));
    fireEvent.press(await screen.findByText('Existing disaster'));
    fireEvent.press(await screen.findByText('#2 City Fire'));
    fireEvent.press(screen.getByText('Confirm'));

    expect(await screen.findByText('Report #5 was verified.')).toBeTruthy();
    expect(mockApi.verifyIncident).toHaveBeenCalledWith(5, { kind: 'existing', disasterId: 2 });
    expect(screen.queryByText('House on fire')).toBeNull(); // It left the list
  });

  it('does not reject a report without a reason', async () => {
    render(<NewReportsScreen />);

    fireEvent.press(await screen.findByText('Reject'));
    // The last "Reject" button is the one inside the box.
    fireEvent.press(screen.getAllByText('Reject').slice(-1)[0]);

    expect(await screen.findByText('Reason needed')).toBeTruthy();
    expect(mockApi.rejectIncident).not.toHaveBeenCalled();
  });
});

describe('Notify the admin (US-DR-003)', () => {
  it('pops up for a new report and opens it', async () => {
    const onOpen = jest.fn();
    render(<NotificationBell busy={false} reportCount={0} onOpen={onOpen} />);
    await screen.findByLabelText('Notifications, 0 new');

    // A new report arrives, and the bell checks again after 15 seconds.
    mockApi.getNotifications.mockResolvedValue([notification]);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(15000);
    });
    expect(await screen.findByText('A new report has arrived')).toBeTruthy();
    expect(screen.getByLabelText('Notifications, 1 new')).toBeTruthy();

    fireEvent.press(screen.getByText('New incident report: House on fire'));

    expect(await screen.findByLabelText('Notifications, 0 new')).toBeTruthy();
    expect(onOpen).toHaveBeenCalledWith(5);
    expect(mockApi.markReportViewed).toHaveBeenCalledWith(5);
  });
});
