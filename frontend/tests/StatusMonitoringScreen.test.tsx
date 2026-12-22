import { fireEvent, render, screen } from '@testing-library/react-native';
import { StatusMonitoringScreen } from '../src/screens/StatusMonitoringScreen';
import {
  createStatusType,
  getAuthorityAllocations,
  getDisasterStatusById,
  getDisasterStatuses,
  getIncidentProgress,
  getIncidents,
  getResponderAssignments,
  getStatusTypes,
  updateAllocationStatus,
  updateDisasterStatus,
  updateIncidentStatus,
  updateStatusTypeState,
  updateTeamAllocationStatus,
} from '../src/services/api';

jest.mock('../src/services/api', () => ({
  createStatusType: jest.fn(),
  getAuthorityAllocations: jest.fn(),
  getDisasterStatusById: jest.fn(),
  getDisasterStatuses: jest.fn(),
  getIncidentProgress: jest.fn(),
  getIncidents: jest.fn(),
  getResponderAssignments: jest.fn(),
  getStatusTypes: jest.fn(),
  updateAllocationStatus: jest.fn(),
  updateDisasterStatus: jest.fn(),
  updateIncidentStatus: jest.fn(),
  updateStatusTypeState: jest.fn(),
  updateTeamAllocationStatus: jest.fn(),
}));

const mockGetDisasterStatuses = jest.mocked(getDisasterStatuses);
const mockGetDisasterStatusById = jest.mocked(getDisasterStatusById);
const mockGetIncidents = jest.mocked(getIncidents);
const mockGetIncidentProgress = jest.mocked(getIncidentProgress);
const mockGetResponderAssignments = jest.mocked(getResponderAssignments);
const mockGetAuthorityAllocations = jest.mocked(getAuthorityAllocations);
const mockGetStatusTypes = jest.mocked(getStatusTypes);
const mockUpdateIncidentStatus = jest.mocked(updateIncidentStatus);
const mockUpdateAllocationStatus = jest.mocked(updateAllocationStatus);
const mockUpdateDisasterStatus = jest.mocked(updateDisasterStatus);

// Keep unused mocks referenced cleanly
void createStatusType;
void updateStatusTypeState;
void updateTeamAllocationStatus;

describe('StatusMonitoringScreen (Complete Module 04)', () => {
  beforeEach(() => {
    mockGetStatusTypes.mockResolvedValue({
      count: 3,
      items: [
        { id: 3, name: 'Closed', scope: 'Administrator', isActive: true },
        { id: 4, name: 'Dispatched', scope: 'Authorities', isActive: true },
        { id: 8, name: 'Resolved', scope: 'Team', isActive: true },
      ],
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders disasters, derived status, and allows admin direct update on standalone disaster', async () => {
    mockGetDisasterStatuses.mockResolvedValue({
      count: 1,
      items: [
        {
          disasterId: 11,
          disasterName: 'Western Coast Storm Watch',
          description: 'Awaiting incident reports',
          disasterType: 'Storm',
          severityLevel: 'Medium',
          severityNo: 2,
          severityColor: '#D97706',
          location: { longitude: 79.8478, latitude: 6.9319 },
          eventCreatedAt: '2026-12-22T03:00:00.000Z',
          directStatusId: 2,
          directStatus: 'Monitoring',
          displayStatus: 'Monitoring',
          statusSource: 'direct',
          eligibleForClosure: false,
          linkedIncidentCount: 0,
        },
      ],
    });

    mockGetDisasterStatusById.mockResolvedValue({
      disasterId: 11,
      disasterName: 'Western Coast Storm Watch',
      description: 'Awaiting incident reports',
      disasterType: 'Storm',
      severityLevel: 'Medium',
      severityNo: 2,
      severityColor: '#D97706',
      location: { longitude: 79.8478, latitude: 6.9319 },
      eventCreatedAt: '2026-12-22T03:00:00.000Z',
      directStatusId: 2,
      directStatus: 'Monitoring',
      displayStatus: 'Monitoring',
      statusSource: 'direct',
      eligibleForClosure: false,
      linkedIncidentCount: 0,
      incidents: [],
      history: [],
    });

    mockUpdateDisasterStatus.mockResolvedValue({
      entityType: 'disaster',
      entityId: 11,
      previousStatus: 'Monitoring',
      newStatus: 'Closed',
      changedByUserId: 7,
      changedAt: '2026-12-22T06:00:00.000Z',
    });

    render(<StatusMonitoringScreen />);

    expect(await screen.findByText('Western Coast Storm Watch')).toBeTruthy();
    fireEvent.press(screen.getByText('Western Coast Storm Watch'));

    expect(await screen.findByText('Apply Disaster Status')).toBeTruthy();
    fireEvent.press(screen.getByText('Closed'));
    fireEvent.press(screen.getByText('Apply Disaster Status'));

    expect(await screen.findByText('Disaster #11 updated: Monitoring -> Closed')).toBeTruthy();
    expect(mockUpdateDisasterStatus).toHaveBeenCalledWith(11, 3, expect.objectContaining({ role: 'Administrator' }));
  });

  it('supports browsable incident progress, responder status update, and officer allocation update', async () => {
    mockGetDisasterStatuses.mockResolvedValue({ count: 0, items: [] });
    mockGetIncidents.mockResolvedValue({
      count: 1,
      items: [
        {
          incidentId: 101,
          name: 'Bridge Submerged',
          description: 'Water rising near road',
          disasterType: 'Flood',
          severityLevel: 'High',
          severityNo: 3,
          severityColor: '#DC2626',
          currentStatusId: 7,
          currentStatus: 'In Progress',
          location: { longitude: 79.8612, latitude: 6.9271 },
          recordedAt: '2026-12-22T04:30:00.000Z',
          linkedDisaster: { disasterId: 10, disasterName: 'Kelani River Flood' },
        },
      ],
    });
    mockGetIncidentProgress.mockResolvedValue({
      incidentId: 101,
      name: 'Bridge Submerged',
      description: 'Water rising near road',
      disasterType: 'Flood',
      severityLevel: 'High',
      severityNo: 3,
      severityColor: '#DC2626',
      currentStatusId: 7,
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
          changedByName: 'System Admin',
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
      teamHistory: [],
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
          currentTeamStatusId: 6,
          currentTeamStatus: 'On Scene',
          incidentStatusId: 7,
          incidentStatus: 'In Progress',
          location: { longitude: 79.8612, latitude: 6.9271 },
          recordedAt: '2026-12-22T04:30:00.000Z',
          assignedAt: '2026-12-22T04:40:00.000Z',
        },
      ],
    });
    mockUpdateIncidentStatus.mockResolvedValue({
      entityType: 'incident',
      entityId: 101,
      previousStatus: 'In Progress',
      newStatus: 'Resolved',
      changedByUserId: 42,
      changedAt: '2026-12-22T05:00:00.000Z',
      derivedDisasterStatus: {
        disasterId: 10,
        displayStatus: 'Eligible for Closure',
        statusSource: 'derived',
        eligibleForClosure: true,
      },
    });
    mockGetAuthorityAllocations.mockResolvedValue({
      count: 1,
      items: [
        {
          allocationId: 2,
          incidentId: 101,
          incidentName: 'Bridge Submerged',
          disasterType: 'Flood',
          severityLevel: 'High',
          severityColor: '#DC2626',
          incidentStatus: 'In Progress',
          authorityUserId: 19,
          authorityOfficerName: 'Colombo DMC Officer',
          allocationStatus: 'Assigned',
          addedAt: '2026-12-22T04:40:00.000Z',
          teams: [],
        },
      ],
    });
    mockUpdateAllocationStatus.mockResolvedValue({
      entityType: 'allocation',
      entityId: 2,
      previousStatus: 'Assigned',
      newStatus: 'Active',
      changedByUserId: 19,
      changedAt: '2026-12-22T05:05:00.000Z',
    });

    render(<StatusMonitoringScreen />);
    await screen.findByText('No disasters recorded yet.');

    // Browse incidents and inspect timeline
    fireEvent.press(screen.getByText('Incidents'));
    expect(await screen.findByText('Bridge Submerged')).toBeTruthy();
    fireEvent.press(screen.getByText('Bridge Submerged'));
    expect(await screen.findByText('Reported -> In Progress')).toBeTruthy();

    // Switch to Responder role and save operational status
    fireEvent.press(screen.getByText('Responder'));
    expect(await screen.findByText('Save Operational Status')).toBeTruthy();
    fireEvent.press(screen.getByText('Resolved'));
    fireEvent.press(screen.getByText('Save Operational Status'));
    expect(
      await screen.findByText(
        'Incident #101: In Progress -> Resolved | Parent disaster #10 is now "Eligible for Closure"',
      ),
    ).toBeTruthy();

    // Switch to Gov. Officer and update allocation status
    fireEvent.press(screen.getByText('Gov. Officer'));
    expect(await screen.findByText('Update Allocation Status (US-SM-003)')).toBeTruthy();
    fireEvent.press(screen.getByText('Active'));
    expect(await screen.findByText('Allocation #2: Assigned -> Active')).toBeTruthy();
  });
});
