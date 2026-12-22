import { fireEvent, render, screen } from '@testing-library/react-native';
import { StatusMonitoringScreen } from '../src/screens/StatusMonitoringScreen';
import {
  getDisasterStatusById,
  getDisasterStatuses,
  getIncidentProgress,
  getResponderAssignments,
  getStatusTypes,
} from '../src/services/api';

jest.mock('../src/services/api', () => ({
  getDisasterStatusById: jest.fn(),
  getDisasterStatuses: jest.fn(),
  getIncidentProgress: jest.fn(),
  getResponderAssignments: jest.fn(),
  getStatusTypes: jest.fn(),
}));

const mockGetDisasterStatuses = jest.mocked(getDisasterStatuses);
const mockGetDisasterStatusById = jest.mocked(getDisasterStatusById);
const mockGetIncidentProgress = jest.mocked(getIncidentProgress);
const mockGetResponderAssignments = jest.mocked(getResponderAssignments);
const mockGetStatusTypes = jest.mocked(getStatusTypes);

describe('StatusMonitoringScreen', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders disasters with derived status and loads linked incidents on press', async () => {
    mockGetDisasterStatuses.mockResolvedValue({
      count: 2,
      items: [
        {
          disasterId: 10,
          disasterName: 'Kelani River Flood',
          description: 'Rising water levels',
          disasterType: 'Flood',
          severityLevel: 'High',
          severityNo: 3,
          severityColor: '#DC2626',
          location: { longitude: 79.8612, latitude: 6.9271 },
          eventCreatedAt: '2026-12-22T04:00:00.000Z',
          directStatus: 'Open',
          displayStatus: 'In Progress',
          statusSource: 'derived',
          eligibleForClosure: false,
          linkedIncidentCount: 1,
        },
        {
          disasterId: 12,
          disasterName: 'Hillside Landslide',
          description: null,
          disasterType: 'Landslide',
          severityLevel: 'Medium',
          severityNo: 2,
          severityColor: '#D97706',
          location: null,
          eventCreatedAt: '2026-12-21T10:00:00.000Z',
          directStatus: 'Active',
          displayStatus: 'Eligible for Closure',
          statusSource: 'derived',
          eligibleForClosure: true,
          linkedIncidentCount: 1,
        },
      ],
    });

    mockGetDisasterStatusById.mockResolvedValue({
      disasterId: 10,
      disasterName: 'Kelani River Flood',
      description: 'Rising water levels',
      disasterType: 'Flood',
      severityLevel: 'High',
      severityNo: 3,
      severityColor: '#DC2626',
      location: { longitude: 79.8612, latitude: 6.9271 },
      eventCreatedAt: '2026-12-22T04:00:00.000Z',
      directStatus: 'Open',
      displayStatus: 'In Progress',
      statusSource: 'derived',
      eligibleForClosure: false,
      linkedIncidentCount: 1,
      incidents: [
        {
          incidentId: 101,
          name: 'Bridge Submerged',
          status: 'In Progress',
          severityLevel: 'High',
          severityColor: '#DC2626',
          recordedAt: '2026-12-22T04:30:00.000Z',
        },
      ],
    });

    render(<StatusMonitoringScreen />);

    expect(await screen.findByText('Kelani River Flood')).toBeTruthy();
    expect(screen.getByText('In Progress')).toBeTruthy();
    expect(screen.getByText('Eligible for Closure')).toBeTruthy();

    fireEvent.press(screen.getByText('Kelani River Flood'));

    expect(await screen.findByText('Bridge Submerged')).toBeTruthy();
    expect(mockGetDisasterStatusById).toHaveBeenCalledWith(10);
  });

  it('shows a clean empty state when no disasters exist yet', async () => {
    mockGetDisasterStatuses.mockResolvedValue({ count: 0, items: [] });

    render(<StatusMonitoringScreen />);

    expect(await screen.findByText('No disasters recorded yet.')).toBeTruthy();
  });

  it('tracks an incident timeline and loads responder assignments', async () => {
    mockGetDisasterStatuses.mockResolvedValue({ count: 0, items: [] });
    mockGetIncidentProgress.mockResolvedValue({
      incidentId: 101,
      name: 'Bridge Submerged',
      description: 'Water rising near road',
      disasterType: 'Flood',
      severityLevel: 'High',
      severityNo: 3,
      severityColor: '#DC2626',
      currentStatus: 'In Progress',
      location: { longitude: 79.8612, latitude: 6.9271 },
      recordedAt: '2026-12-22T04:30:00.000Z',
      viewedAt: null,
      linkedDisaster: { disasterId: 10, disasterName: 'Kelani River Flood' },
      allocations: [],
      history: [
        {
          historyId: 1,
          statusName: 'Reported',
          statusScope: 'Administrator',
          previousStatus: null,
          effectedAt: '2026-12-22T04:30:00.000Z',
          changedByUserId: 7,
          changedByName: 'Admin User',
        },
        {
          historyId: 2,
          statusName: 'In Progress',
          statusScope: 'Team',
          previousStatus: 'Reported',
          effectedAt: '2026-12-22T04:45:00.000Z',
          changedByUserId: 42,
          changedByName: 'Nimal Perera',
        },
      ],
    });
    mockGetResponderAssignments.mockResolvedValue({
      count: 1,
      items: [
        {
          teamAllocationId: 5,
          allocationId: 2,
          incidentId: 101,
          incidentName: 'Bridge Submerged',
          description: 'Rescue boat needed',
          disasterType: 'Flood',
          severityLevel: 'High',
          severityNo: 3,
          severityColor: '#DC2626',
          allocationStatus: 'Active',
          currentTeamStatus: 'Dispatched',
          incidentStatus: 'In Progress',
          location: { longitude: 79.8612, latitude: 6.9271 },
          recordedAt: '2026-12-22T04:30:00.000Z',
          assignedAt: '2026-12-22T04:40:00.000Z',
        },
      ],
    });
    mockGetStatusTypes.mockResolvedValue({
      count: 1,
      items: [{ id: 1, name: 'Dispatched', scope: 'Team', isActive: true }],
    });

    render(<StatusMonitoringScreen />);
    await screen.findByText('No disasters recorded yet.');

    fireEvent.press(screen.getByText('Incident'));
    fireEvent.changeText(screen.getByPlaceholderText('Enter Incident ID (e.g. 101)'), '101');
    fireEvent.press(screen.getByText('Track Incident'));

    expect(await screen.findByText('Reported -> In Progress')).toBeTruthy();
    expect(mockGetIncidentProgress).toHaveBeenCalledWith(101);

    fireEvent.press(screen.getByText('Responder'));
    fireEvent.changeText(screen.getByPlaceholderText('Enter Responder User ID (e.g. 42)'), '42');
    fireEvent.press(screen.getByText('Load Assignments'));

    expect(await screen.findByText('Dispatched')).toBeTruthy();
    expect(mockGetResponderAssignments).toHaveBeenCalledWith(42);

    fireEvent.press(screen.getByText('Catalog'));
    expect(await screen.findByText('Status ID #1 • Active')).toBeTruthy();
    expect(mockGetStatusTypes).toHaveBeenCalledWith(undefined);
  });
});