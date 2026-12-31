import { fireEvent, render, screen } from '@testing-library/react-native';
import {
  AdminStatusDashboardScreen,
  CivilianIncidentProgressScreen,
  OfficerDispatchMonitorScreen,
  ResponderAssignmentsScreen,
} from '../src/screens/status';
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
import type { ActorSession } from '../src/types/status';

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

void createStatusType;
void updateStatusTypeState;
const mockUpdateTeamAllocationStatus = jest.mocked(updateTeamAllocationStatus);

const ADMIN_ACTOR: ActorSession = {
  userId: 7,
  role: 'Administrator',
  displayName: 'System Admin',
};

const OFFICER_ACTOR: ActorSession = {
  userId: 19,
  role: 'Government_Officer',
  displayName: 'Colombo DMC Officer',
  authorityTypeId: 3,
};

const RESPONDER_ACTOR: ActorSession = {
  userId: 42,
  role: 'Emergency_Team',
  displayName: 'Nimal Perera',
};

const CIVILIAN_ACTOR: ActorSession = {
  userId: 99,
  role: 'Civilian',
  displayName: 'Civilian Viewer',
};

describe('Module 04 Dedicated Role Screens', () => {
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

  it('AdminStatusDashboardScreen manages standalone disaster status without any role switcher', async () => {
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

    render(<AdminStatusDashboardScreen actor={ADMIN_ACTOR} />);

    expect(await screen.findByText('Western Coast Storm Watch')).toBeTruthy();
    expect(screen.queryByText('Active Role Workspace')).toBeNull();

    fireEvent.press(screen.getByText('Western Coast Storm Watch'));
    expect(await screen.findByText('Apply Disaster Status')).toBeTruthy();

    fireEvent.press(screen.getByText('Closed'));
    fireEvent.press(screen.getByText('Apply Disaster Status'));

    expect(await screen.findByText('Disaster #11 updated: Monitoring -> Closed')).toBeTruthy();
    expect(mockUpdateDisasterStatus).toHaveBeenCalledWith(11, 3, ADMIN_ACTOR);
  });

  it('OfficerDispatchMonitorScreen updates authority allocations and hides admin catalog controls', async () => {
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

    render(<OfficerDispatchMonitorScreen actor={OFFICER_ACTOR} />);

    expect(await screen.findByText('Update Allocation Status')).toBeTruthy();
    expect(screen.queryByText('Status Catalog')).toBeNull();

    fireEvent.press(screen.getByText('Active'));
    expect(await screen.findByText('Allocation #2: Assigned -> Active')).toBeTruthy();
    expect(mockUpdateAllocationStatus).toHaveBeenCalledWith(2, 'Active', OFFICER_ACTOR);
  });

  it('ResponderAssignmentsScreen loads own assignments and recalculates disaster status on update', async () => {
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

    render(<ResponderAssignmentsScreen actor={RESPONDER_ACTOR} />);

    expect(await screen.findByText('Save Operational Status')).toBeTruthy();
    expect(mockGetResponderAssignments).toHaveBeenCalledWith(42, RESPONDER_ACTOR);

    fireEvent.press(screen.getByText('Resolved'));
    fireEvent.press(screen.getByText('Save Operational Status'));

    expect(
      await screen.findByText(
        'Incident #101: In Progress -> Resolved | Parent disaster #10 is now "Eligible for Closure"',
      ),
    ).toBeTruthy();
  });

  it('allows a responder to update their own team dispatch status independently without closing a shared incident', async () => {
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
          severityColor: null,
          incidentStatusId: 4,
          incidentStatus: 'In Progress',
          allocationStatus: 'Active',
          currentTeamStatusId: 5,
          currentTeamStatus: 'On Scene',
          assignedAt: '2026-12-22T04:40:00.000Z',
          recordedAt: '2026-12-22T04:30:00.000Z',
          location: { longitude: 79.8612, latitude: 6.9271 },
        },
      ],
    });
    mockUpdateTeamAllocationStatus.mockResolvedValue({
      entityType: 'team_allocation',
      entityId: 5,
      previousStatus: 'On Scene',
      newStatus: 'Resolved',
      changedByUserId: 42,
      changedAt: '2026-12-22T05:05:00.000Z',
    });

    render(<ResponderAssignmentsScreen actor={RESPONDER_ACTOR} />);

    expect(await screen.findByText('Update My Team Status')).toBeTruthy();
    fireEvent.press(screen.getByText('Resolved'));
    fireEvent.press(screen.getByText('Update My Team Status'));

    expect(await screen.findByText('Team assignment #5: On Scene -> Resolved')).toBeTruthy();
    expect(mockUpdateTeamAllocationStatus).toHaveBeenCalledWith(
      5,
      { statusId: 8, notes: undefined },
      RESPONDER_ACTOR,
    );
  });

  it('CivilianIncidentProgressScreen displays read-only incident progress with no write controls', async () => {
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
      allocations: [
        {
          teamAllocationId: 5,
          allocationId: 2,
          allocationStatus: 'Active',
          allocatedToUserId: null,
          responderName: 'Assigned Response Team',
          currentTeamStatusId: 6,
          currentTeamStatus: 'On Scene',
          addedAt: '2026-12-22T04:40:00.000Z',
        },
      ],
      history: [
        {
          historyId: 1,
          statusName: 'Reported',
          statusScope: 'Administrator',
          previousStatus: null,
          effectedAt: '2026-12-22T04:30:00.000Z',
          changedByUserId: null,
          changedByName: 'Administrator',
        },
      ],
      teamHistory: [],
    });

    render(<CivilianIncidentProgressScreen actor={CIVILIAN_ACTOR} />);
    await screen.findByText('No active disasters reported.');

    fireEvent.press(screen.getByText('Incident Progress'));
    expect(await screen.findByText('Bridge Submerged')).toBeTruthy();

    fireEvent.press(screen.getByText('Bridge Submerged'));
    expect(await screen.findByText('Assigned Response Team')).toBeTruthy();
    expect(screen.queryByText('Save Operational Status')).toBeNull();
    expect(screen.queryByText('Apply Disaster Status')).toBeNull();
  });

  it('CivilianIncidentProgressScreen filters closed/unverified records publicly and loads My Reports for the reporter', async () => {
    mockGetDisasterStatuses.mockResolvedValue({
      count: 2,
      items: [
        {
          disasterId: 10,
          disasterName: 'Active Port Fire',
          description: 'Ongoing emergency',
          disasterType: 'Fire',
          severityLevel: 'High',
          severityNo: 3,
          severityColor: '#DC2626',
          location: { longitude: 79.845, latitude: 6.9497 },
          eventCreatedAt: '2026-12-22T03:00:00.000Z',
          directStatusId: 2,
          directStatus: 'Verified',
          displayStatus: 'On Scene',
          statusSource: 'derived',
          eligibleForClosure: false,
          linkedIncidentCount: 1,
        },
        {
          disasterId: 12,
          disasterName: 'Finished Flood Event',
          description: 'All incidents resolved',
          disasterType: 'Flood',
          severityLevel: 'High',
          severityNo: 3,
          severityColor: '#DC2626',
          location: { longitude: 79.8612, latitude: 6.9271 },
          eventCreatedAt: '2026-11-12T07:45:00.000Z',
          directStatusId: 2,
          directStatus: 'Verified',
          displayStatus: 'Eligible for Closure',
          statusSource: 'derived',
          eligibleForClosure: true,
          linkedIncidentCount: 1,
        },
      ],
    });
    mockGetIncidents.mockImplementation(async (filters) => {
      if (filters?.recordedBy === 99) {
        return {
          count: 1,
          items: [
            {
              incidentId: 202,
              name: 'My Pending Report',
              description: 'Awaiting review',
              disasterType: 'Flood',
              severityLevel: 'Low',
              severityNo: 1,
              severityColor: '#16A34A',
              currentStatusId: 1,
              currentStatus: 'Reported',
              location: { longitude: 79.8612, latitude: 6.9271 },
              recordedAt: '2026-12-27T04:30:00.000Z',
              linkedDisaster: null,
            },
          ],
        };
      }
      return {
        count: 2,
        items: [
          {
            incidentId: 201,
            name: 'Unverified Submission',
            description: 'Not verified yet',
            disasterType: 'Fire',
            severityLevel: 'Low',
            severityNo: 1,
            severityColor: '#16A34A',
            currentStatusId: 1,
            currentStatus: 'Incident Recorded',
            location: { longitude: 79.8612, latitude: 6.9271 },
            recordedAt: '2026-12-27T04:00:00.000Z',
            linkedDisaster: null,
          },
          {
            incidentId: 203,
            name: 'Verified Fire Response',
            description: 'Responders active',
            disasterType: 'Fire',
            severityLevel: 'High',
            severityNo: 3,
            severityColor: '#DC2626',
            currentStatusId: 6,
            currentStatus: 'On Scene',
            location: { longitude: 79.8475, latitude: 6.951 },
            recordedAt: '2026-12-27T05:00:00.000Z',
            linkedDisaster: { disasterId: 10, disasterName: 'Active Port Fire' },
          },
        ],
      };
    });

    render(<CivilianIncidentProgressScreen actor={CIVILIAN_ACTOR} />);
    expect(await screen.findByText('Active Port Fire')).toBeTruthy();
    expect(screen.queryByText('Finished Flood Event')).toBeNull();

    fireEvent.press(screen.getByText('Incident Progress'));
    expect(await screen.findByText('Verified Fire Response')).toBeTruthy();
    expect(screen.queryByText('Unverified Submission')).toBeNull();

    fireEvent.press(screen.getByText('My Reports'));
    expect(await screen.findByText('My Pending Report')).toBeTruthy();
    expect(mockGetIncidents).toHaveBeenCalledWith({
      recordedBy: 99,
      search: undefined,
      severity: undefined,
    });
  });

  it('shows linked M01 reports as Verified and hides unrelated pending or rejected reports', async () => {
    const report = {
      incidentId: 34, name: 'Linked flood', description: null, disasterType: 'Flood',
      severityLevel: 'High', severityNo: 3, severityColor: null, location: null,
      currentStatus: 'Incident Recorded', currentStatusId: 1,
      recordedAt: '2026-12-27T04:00:00.000Z',
      linkedDisaster: { disasterId: 8, disasterName: 'River flood' },
    };
    mockGetDisasterStatuses.mockResolvedValue({ count: 0, items: [] });
    mockGetIncidents.mockResolvedValue({
      count: 3,
      items: [
        report,
        { ...report, incidentId: 35, name: 'Pending flood', linkedDisaster: null },
        { ...report, incidentId: 36, name: 'Rejected flood', currentStatus: 'Rejected' },
      ],
    });
    render(<CivilianIncidentProgressScreen actor={CIVILIAN_ACTOR} />);
    await screen.findByText('No active disasters reported.');
    fireEvent.press(screen.getByText('Incident Progress'));
    expect(await screen.findByText('Linked flood')).toBeTruthy();
    expect(screen.getByText('Verified')).toBeTruthy();
    expect(screen.queryByText('Pending flood')).toBeNull();
    expect(screen.queryByText('Rejected flood')).toBeNull();
  });

  it('requires an explicit changed selection on each assignment before saving', async () => {
    const assignment = {
      teamAllocationId: 44, allocationId: 3, incidentId: 101, incidentName: 'Bridge rescue',
      description: null, disasterType: 'Flood', severityLevel: 'High', severityNo: 3,
      severityColor: null, allocationStatus: 'Active' as const, location: null,
      currentTeamStatusId: 5, currentTeamStatus: 'On Scene',
      incidentStatusId: 6, incidentStatus: 'In Progress',
      assignedAt: '2026-12-22T04:40:00.000Z', recordedAt: '2026-12-22T04:30:00.000Z',
    };
    mockGetResponderAssignments.mockResolvedValue({
      count: 2, items: [assignment, { ...assignment, teamAllocationId: 45, allocationId: 4 }],
    });
    mockGetStatusTypes.mockResolvedValue({
      count: 3,
      items: [
        { id: 5, name: 'On Scene', scope: 'Team', isActive: true },
        { id: 6, name: 'In Progress', scope: 'Team', isActive: true },
        { id: 8, name: 'Resolved', scope: 'Team', isActive: true },
      ],
    });
    render(<ResponderAssignmentsScreen actor={RESPONDER_ACTOR} />);
    const actions = () => screen.getAllByRole('button', { name: 'Save Operational Status' });
    const teamActions = () => screen.getAllByRole('button', { name: 'Update My Team Status' });
    const options = await screen.findAllByRole('button', { name: 'Resolved' });
    expect(actions()[0]).toBeDisabled();
    expect(teamActions()[0]).toBeDisabled();
    fireEvent.press(actions()[0]);
    expect(mockUpdateIncidentStatus).not.toHaveBeenCalled();
    fireEvent.press(options[0]);
    expect(actions()[0]).toBeEnabled();
    expect(teamActions()[0]).toBeEnabled();
    expect(actions()[1]).toBeDisabled();
    expect(teamActions()[1]).toBeDisabled();
    fireEvent.press(screen.getAllByRole('button', { name: 'In Progress' })[0]);
    expect(actions()[0]).toBeDisabled();
    expect(teamActions()[0]).toBeEnabled();
  });

  it('counts unique team IDs across allocations while keeping every assignment visible', async () => {
    const addedAt = '2026-12-22T04:40:00.000Z';
    mockGetAuthorityAllocations.mockResolvedValue({
      count: 3,
      items: [42, 42, 43].map((allocatedToUserId, index) => ({
        allocationId: index + 1, incidentId: index + 8, incidentName: 'Flood ' + index,
        disasterType: 'Flood', severityLevel: 'High', severityColor: null,
        incidentStatus: 'Resolved', authorityUserId: 19, authorityOfficerName: 'Officer',
        allocationStatus: 'Released' as const, addedAt,
        teams: [{
          teamAllocationId: index + 1, allocatedToUserId, responderName: 'Rescue',
          currentTeamStatusId: 8, currentTeamStatus: 'Resolved', addedAt,
        }],
      })),
    });
    render(<OfficerDispatchMonitorScreen actor={OFFICER_ACTOR} />);
    expect(await screen.findByText('Flood 2')).toBeTruthy();
    expect(screen.getAllByText('Rescue')).toHaveLength(3);
    expect(screen.getByText('Unique Response Teams')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
  });

  it('shows non-interactive image and video metadata only under My Reports', async () => {
    const report = {
      incidentId: 14, name: 'Test cyclone', description: null, disasterType: 'Cyclone',
      severityLevel: 'High', severityNo: 3, severityColor: null, location: null,
      currentStatus: 'Verified', currentStatusId: 4, recordedAt: '2026-12-30T19:28:37Z',
      linkedDisaster: { disasterId: 10, disasterName: 'Storm' },
    };
    mockGetDisasterStatuses.mockResolvedValue({ count: 0, items: [] });
    mockGetIncidents.mockResolvedValue({ count: 1, items: [report] });
    mockGetIncidentProgress.mockResolvedValue({
      ...report, viewedAt: null, allocations: [], history: [], teamHistory: [],
      attachments: [
        { name: 'scene.png', type: 'Image', format: 'PNG', status: 'Uploaded' },
        { name: 'rain.mp4', type: 'Video', format: 'MP4', status: 'Pending' },
        { name: 'cyclone.jpg', type: 'Image', format: 'JPEG', status: 'Failed' },
      ],
    });
    render(<CivilianIncidentProgressScreen actor={CIVILIAN_ACTOR} />);
    await screen.findByText('No active disasters reported.');
    fireEvent.press(screen.getByText('My Reports'));
    fireEvent.press(await screen.findByText('Test cyclone'));
    expect(await screen.findByText('Attachments (3)')).toBeTruthy();
    for (const text of ['scene.png', 'Image (PNG)', 'Uploaded', 'Video (MP4)', 'Pending',
      'rain.mp4', 'cyclone.jpg', 'Upload failed']) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button', { name: /scene.png|rain.mp4/ })).toBeNull();
    fireEvent.press(screen.getByText('Incident Progress'));
    fireEvent.press(await screen.findByText('Test cyclone'));
    expect(await screen.findByText('Awaiting emergency team deployment.')).toBeTruthy();
    expect(screen.queryByText('scene.png')).toBeNull();
  });

  it('shows an empty attachment state without blocking the report timeline', async () => {
    const report = {
      incidentId: 17, name: 'Flood report', description: null, disasterType: 'Flood',
      severityLevel: 'High', severityNo: 3, severityColor: null, location: null,
      currentStatus: 'Incident Recorded', currentStatusId: 1,
      recordedAt: '2026-12-30T19:28:37Z', linkedDisaster: null,
    };
    mockGetDisasterStatuses.mockResolvedValue({ count: 0, items: [] });
    mockGetIncidents.mockResolvedValue({ count: 1, items: [report] });
    mockGetIncidentProgress.mockResolvedValue({
      ...report, viewedAt: null, allocations: [], history: [], teamHistory: [], attachments: [],
    });
    render(<CivilianIncidentProgressScreen actor={CIVILIAN_ACTOR} />);
    await screen.findByText('No active disasters reported.');
    fireEvent.press(screen.getByText('My Reports'));
    fireEvent.press(await screen.findByText('Flood report'));
    expect(await screen.findByText('No attachments recorded.')).toBeTruthy();
    expect(screen.getByText('Awaiting emergency team deployment.')).toBeTruthy();
  });
});
