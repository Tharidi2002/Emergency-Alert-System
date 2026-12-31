import type mysql from 'mysql2/promise';
import request from 'supertest';
import { app } from '../src/app';
import { closeDatabase, executeReadQuery } from '../src/config/db';
import { createAccessToken } from '../src/modules/module07/auth/auth.token';
import type { UserRole } from '../src/modules/module07/auth/auth.types';

const mockUsers = new Map<
  number,
  { U_ID: number; Username: string; UserType: UserRole; AuthorityTypeID: number | null }
>();

const mockRecordAuditEvent = jest.fn().mockResolvedValue(undefined);
jest.mock('../src/modules/module07/audit/audit.service', () => ({
  recordAuditEvent: (...args: unknown[]): Promise<void> => mockRecordAuditEvent(...args),
}));

jest.mock('../src/modules/module07/auth/auth.repository', () => ({
  findActiveUserById: async (id: number): Promise<{ U_ID: number; Username: string; UserType: UserRole; AuthorityTypeID: number | null } | null> => mockUsers.get(id) ?? null,
}));

function authHeader(userId: number, role: UserRole, authorityTypeId: number | null = null): string {
  mockUsers.set(userId, {
    U_ID: userId,
    Username: `user_${userId}`,
    UserType: role,
    AuthorityTypeID: authorityTypeId,
  });
  return `Bearer ${createAccessToken({
    userId,
    username: `user_${userId}`,
    role,
    authorityTypeId,
  })}`;
}

jest.mock('../src/config/db', () => ({
  closeDatabase: jest.fn().mockResolvedValue(undefined),
  executeReadQuery: jest.fn(),
  executeWriteQuery: jest.fn(),
  pingDatabase: jest.fn().mockResolvedValue(undefined),
  runInTransaction: jest.fn(),
}));

const mockExecuteReadQuery = jest.mocked(executeReadQuery);

function asRows<T>(rows: T[]): mysql.RowDataPacket[] {
  return rows as unknown as mysql.RowDataPacket[];
}

const SAMPLE_DISASTERS = [
  {
    DI_ID: 10,
    DisasterName: 'Kelani River Flood',
    EventCreatedAt: '2026-12-15T08:00:00.000Z',
    TypeName: 'Flood',
    Level_Name: 'High',
    Level_No: 3,
    Color: '#DC2626',
    StatusName: 'In Progress',
    Longitude: 79.8612,
    Latitude: 6.9271,
    RegionNames: 'Colombo North, Kaduwela',
    LinkedIncidentCount: 2,
  },
  {
    DI_ID: 12,
    DisasterName: 'Kandy Hillside Landslide',
    EventCreatedAt: '2026-11-20T10:30:00.000Z',
    TypeName: 'Landslide',
    Level_Name: 'Medium',
    Level_No: 2,
    Color: '#D97706',
    StatusName: 'Closed',
    Longitude: 80.6337,
    Latitude: 7.2906,
    RegionNames: 'Kandy Central',
    LinkedIncidentCount: 1,
  },
];

const SAMPLE_INCIDENTS = [
  {
    IN_ID: 101,
    Name: 'Bridge Approach Submerged',
    RecordedAt: '2026-12-15T08:10:00.000Z',
    ViewedAt: '2026-12-15T08:20:00.000Z',
    VerifiedAt: '2026-12-15T08:20:00.000Z',
    TypeName: 'Flood',
    Level_Name: 'High',
    Level_No: 3,
    Color: '#DC2626',
    StatusName: 'Resolved',
    DI_ID: 10,
    DisasterName: 'Kelani River Flood',
    Longitude: 79.8612,
    Latitude: 6.9271,
    FirstAllocatedAt: '2026-12-15T08:25:00.000Z',
    FirstDispatchedAt: '2026-12-15T08:30:00.000Z',
    ResolvedAt: '2026-12-15T10:10:00.000Z',
    RegionNames: 'Colombo North',
  },
  {
    IN_ID: 102,
    Name: 'Main Road Blocked',
    RecordedAt: '2026-11-20T11:00:00.000Z',
    ViewedAt: '2026-11-20T11:15:00.000Z',
    VerifiedAt: '2026-11-20T11:15:00.000Z',
    TypeName: 'Landslide',
    Level_Name: 'Medium',
    Level_No: 2,
    Color: '#D97706',
    StatusName: 'In Progress',
    DI_ID: 12,
    DisasterName: 'Kandy Hillside Landslide',
    Longitude: 80.6337,
    Latitude: 7.2906,
    FirstAllocatedAt: '2026-11-20T11:25:00.000Z',
    FirstDispatchedAt: '2026-11-20T11:40:00.000Z',
    ResolvedAt: null,
    RegionNames: 'Kandy Central',
  },
];

const SAMPLE_ALLOCATIONS = [
  {
    AL_ID: 501,
    IN_ID: 101,
    AllocationStatus: 'Active',
    AllocationAddedAt: '2026-12-15T08:25:00.000Z',
    AuthorityTypeID: 3,
    AuthorityName: 'Disaster Management Centre',
    TA_ID: 701,
    AllocatedTo: 42,
    ResponderName: 'Alpha Rescue Team',
    ResponderUsername: 'alpha_rescue',
    TeamAddedAt: '2026-12-15T08:30:00.000Z',
    TeamStatusName: 'Resolved',
    IncidentStatusName: 'Resolved',
    TeamCompletedAt: '2026-12-15T10:00:00.000Z',
    IncidentResolvedAt: '2026-12-15T10:10:00.000Z',
    RegionNames: 'Colombo North',
  },
];

const SAMPLE_REGISTERED_TEAMS = [
  {
    U_ID: 42,
    ResponderName: 'Alpha Rescue Team',
    Username: 'alpha_rescue',
    AuthorityTypeID: 3,
    AuthorityName: 'Disaster Management Centre',
  },
  {
    U_ID: 43,
    ResponderName: 'Bravo Medical Unit',
    Username: 'bravo_med',
    AuthorityTypeID: 3,
    AuthorityName: 'Disaster Management Centre',
  },
];

describe('Reporting and Analytics API (/api/reports)', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('blocks unauthenticated requests and unauthorized roles from reports and exports', async () => {
    const unauth = await request(app).get('/api/reports/dashboard');
    expect(unauth.status).toBe(401);

    const civilian = await request(app)
      .get('/api/reports/export/csv')
      .set('Authorization', authHeader(99, 'Civilian'));
    expect(civilian.status).toBe(403);

    const responder = await request(app)
      .get('/api/reports/export/pdf')
      .set('Authorization', authHeader(42, 'Emergency_Team'));
    expect(responder.status).toBe(403);

    const unscopedOfficer = await request(app)
      .get('/api/reports/dashboard')
      .set('Authorization', authHeader(20, 'Government_Officer', null));
    expect(unscopedOfficer.status).toBe(403);
  });

  it('returns dashboard statistics, category/severity breakdowns, response times, and regions', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows(SAMPLE_DISASTERS))
      .mockResolvedValueOnce(asRows(SAMPLE_INCIDENTS));

    const res = await request(app)
      .get('/api/reports/dashboard')
      .set('Authorization', authHeader(19, 'Government_Officer', 3));

    expect(res.status).toBe(200);
    expect(res.body.summary).toMatchObject({
      totalDisasters: 2,
      totalIncidents: 2,
      resolvedIncidents: 1,
      activeIncidents: 1,
      avgVerificationMinutes: 12.5,
      avgDispatchMinutes: 30,
      avgResolutionMinutes: 120,
    });
    expect(res.body.byCategory).toHaveLength(2);
    expect(res.body.bySeverity).toHaveLength(2);
    expect(res.body.regions.length).toBeGreaterThanOrEqual(2);
    expect(res.body.trends).toEqual([
      { period: '2026-11', disasterCount: 1, incidentCount: 1 },
      { period: '2026-12', disasterCount: 1, incidentCount: 1 },
    ]);
  });

  it('validates date range query parameters', async () => {
    const badFormat = await request(app)
      .get('/api/reports/dashboard?from=2026-99-99-bad')
      .set('Authorization', authHeader(7, 'Administrator'));
    expect(badFormat.status).toBe(400);

    const invertedRange = await request(app)
      .get('/api/reports/dashboard?from=2026-12-20&to=2026-12-01')
      .set('Authorization', authHeader(7, 'Administrator'));
    expect(invertedRange.status).toBe(400);
  });

  it('exports CSV data matching selected criteria', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows(SAMPLE_DISASTERS))
      .mockResolvedValueOnce(asRows(SAMPLE_INCIDENTS));

    const res = await request(app)
      .get('/api/reports/export/csv?reportType=summary')
      .set('Authorization', authHeader(19, 'Government_Officer', 3));

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('dmeas-summary-report-');
    expect(res.text).toContain('Disaster ID,Disaster Name,Category,Severity,Status');
    expect(res.text).toContain('Kelani River Flood');
  });

  it('generates a valid PDF report binary when records match', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows(SAMPLE_DISASTERS))
      .mockResolvedValueOnce(asRows(SAMPLE_INCIDENTS));

    const res = await request(app)
      .get('/api/reports/export/pdf?reportType=regions')
      .set('Authorization', authHeader(7, 'Administrator'))
      .buffer(true);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.body.toString('utf8', 0, 8)).toBe('%PDF-1.4');
  });

  it('returns resource utilisation metrics and supports CSV/PDF exports', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows(SAMPLE_DISASTERS))
      .mockResolvedValueOnce(asRows(SAMPLE_INCIDENTS))
      .mockResolvedValueOnce(asRows(SAMPLE_ALLOCATIONS))
      .mockResolvedValueOnce(asRows(SAMPLE_REGISTERED_TEAMS));

    const res = await request(app)
      .get('/api/reports/resources')
      .set('Authorization', authHeader(19, 'Government_Officer', 3));

    expect(res.status).toBe(200);
    expect(res.body.resources).toMatchObject({
      totalRegisteredTeams: 2,
      deployedTeams: 1,
      idleTeams: 1,
      utilisationRatePercent: 50,
      currentlyDeployedTeams: 0,
      availableTeams: 2,
      totalAllocations: 1,
      activeAllocations: 0,
      totalDispatches: 1,
      completedDispatches: 1,
    });
    expect(res.body.resources.byAuthority).toHaveLength(1);
    expect(res.body.resources.teams).toHaveLength(2);
    expect(res.body.resources.teams[0]).toMatchObject({
      responderName: 'Alpha Rescue Team',
      avgHandlingMinutes: 90,
    });

    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows(SAMPLE_DISASTERS))
      .mockResolvedValueOnce(asRows(SAMPLE_INCIDENTS))
      .mockResolvedValueOnce(asRows(SAMPLE_ALLOCATIONS))
      .mockResolvedValueOnce(asRows(SAMPLE_REGISTERED_TEAMS));

    const csvRes = await request(app)
      .get('/api/reports/export/csv?reportType=resources')
      .set('Authorization', authHeader(7, 'Administrator'));
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('Responder Team,Authority,Dispatches,Active,Completed');
    expect(csvRes.text).toContain('Alpha Rescue Team');

    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows(SAMPLE_DISASTERS))
      .mockResolvedValueOnce(asRows(SAMPLE_INCIDENTS))
      .mockResolvedValueOnce(asRows(SAMPLE_ALLOCATIONS))
      .mockResolvedValueOnce(asRows(SAMPLE_REGISTERED_TEAMS));

    const pdfRes = await request(app)
      .get('/api/reports/export/pdf?reportType=resources')
      .set('Authorization', authHeader(7, 'Administrator'))
      .buffer(true);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.body.toString('utf8', 0, 8)).toBe('%PDF-1.4');
    expect(mockRecordAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({ actionCode: 'reports.export.csv', targetId: 'resources' }),
    );
    expect(mockRecordAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({ actionCode: 'reports.export.pdf', targetId: 'resources' }),
    );
  });

  it('distinguishes active, completed, and released dispatches, prefers VerifiedAt/AttachedAt, and enforces exact region filtering', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(
        asRows([
          {
            DI_ID: 20,
            DisasterName: 'Multi-Area Flood',
            EventCreatedAt: '2026-12-20T08:00:00.000Z',
            TypeName: 'Flood',
            Level_Name: 'High',
            Level_No: 3,
            Color: '#DC2626',
            StatusName: 'Active',
            Longitude: 79.86,
            Latitude: 6.92,
            RegionNames: 'Colombo North, Gampaha',
            LinkedIncidentCount: 1,
            LinkedIncidentStatuses: 'In Progress',
          },
        ]),
      )
      .mockResolvedValueOnce(
        asRows([
          {
            IN_ID: 201,
            Name: 'Road Blocked',
            RecordedAt: '2026-12-20T08:00:00.000Z',
            ViewedAt: '2026-12-20T08:02:00.000Z',
            VerifiedAt: null,
            AttachedAt: '2026-12-20T08:15:00.000Z',
            TypeName: 'Flood',
            Level_Name: 'High',
            Level_No: 3,
            Color: '#DC2626',
            StatusName: 'In Progress',
            DI_ID: 20,
            DisasterName: 'Multi-Area Flood',
            Longitude: 79.86,
            Latitude: 6.92,
            FirstAllocatedAt: '2026-12-20T08:20:00.000Z',
            FirstDispatchedAt: '2026-12-20T08:25:00.000Z',
            ResolvedAt: null,
            RegionNames: 'Colombo North, Gampaha',
          },
        ]),
      )
      .mockResolvedValueOnce(
        asRows([
          {
            AL_ID: 601,
            IN_ID: 201,
            AllocationStatus: 'Active',
            AllocationAddedAt: '2026-12-20T08:20:00.000Z',
            AuthorityTypeID: 3,
            AuthorityName: 'Disaster Management Centre',
            TA_ID: 801,
            AllocatedTo: 42,
            ResponderName: 'Alpha Rescue Team',
            ResponderUsername: 'alpha',
            TeamAddedAt: '2026-12-20T08:25:00.000Z',
            TeamStatusName: 'On Scene',
            IncidentStatusName: 'In Progress',
            TeamCompletedAt: null,
            IncidentResolvedAt: null,
            RegionNames: 'Colombo North, Gampaha',
          },
          {
            AL_ID: 602,
            IN_ID: 201,
            AllocationStatus: 'Released',
            AllocationAddedAt: '2026-12-20T08:20:00.000Z',
            AuthorityTypeID: 3,
            AuthorityName: 'Disaster Management Centre',
            TA_ID: 802,
            AllocatedTo: 43,
            ResponderName: 'Bravo Medical Unit',
            ResponderUsername: 'bravo',
            TeamAddedAt: '2026-12-20T08:26:00.000Z',
            TeamStatusName: 'Dispatched',
            IncidentStatusName: 'In Progress',
            TeamCompletedAt: null,
            IncidentResolvedAt: null,
            RegionNames: 'Colombo North, Gampaha',
          },
          {
            AL_ID: 603,
            IN_ID: 201,
            AllocationStatus: 'Active',
            AllocationAddedAt: '2026-12-20T08:20:00.000Z',
            AuthorityTypeID: 3,
            AuthorityName: 'Disaster Management Centre',
            TA_ID: 803,
            AllocatedTo: 44,
            ResponderName: 'Charlie Boat Crew',
            ResponderUsername: 'charlie',
            TeamAddedAt: '2026-12-20T08:27:00.000Z',
            TeamStatusName: 'Resolved',
            IncidentStatusName: 'In Progress',
            TeamCompletedAt: '2026-12-20T09:27:00.000Z',
            IncidentResolvedAt: null,
            RegionNames: 'Colombo North, Gampaha',
          },
        ]),
      )
      .mockResolvedValueOnce(
        asRows([
          { U_ID: 42, ActiveNow: 1, ResponderName: 'Alpha Rescue Team', Username: 'alpha', AuthorityTypeID: 3, AuthorityName: 'Disaster Management Centre' },
          { U_ID: 43, ResponderName: 'Bravo Medical Unit', Username: 'bravo', AuthorityTypeID: 3, AuthorityName: 'Disaster Management Centre' },
          { U_ID: 44, ResponderName: 'Charlie Boat Crew', Username: 'charlie', AuthorityTypeID: 3, AuthorityName: 'Disaster Management Centre' },
        ]),
      );

    const res = await request(app)
      .get('/api/reports/dashboard?region=Colombo%20North')
      .set('Authorization', authHeader(19, 'Government_Officer', 3));

    expect(res.status).toBe(200);
    // Uses AttachedAt (15 min) instead of ViewedAt (2 min)
    expect(res.body.responseTimes.avgVerificationMinutes).toBe(15);
    // Exact region filter excludes sibling region Gampaha
    expect(res.body.regions.map((r: { regionName: string }) => r.regionName)).toEqual(['Colombo North']);
    // Only Alpha is currently active; Charlie is completed; Bravo is released
    expect(res.body.resources).toMatchObject({
      totalRegisteredTeams: 3,
      deployedTeams: 2,
      currentlyDeployedTeams: 1,
      availableTeams: 2,
      activeDispatches: 1,
      completedDispatches: 1,
      releasedDispatches: 1,
    });
  });

  it('returns 404 with a clear message when no records match export criteria', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([]));

    const res = await request(app)
      .get('/api/reports/export/pdf?category=Tsunami')
      .set('Authorization', authHeader(19, 'Government_Officer', 3));

    expect(res.status).toBe(404);
    expect(res.body.error).toContain('No matching records');
  });

  it('keeps first viewing separate and counts only verification, linkage and recorded dispatch events', async () => {
    const base = SAMPLE_INCIDENTS[0];
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([
        { ...base, VerifiedAt: '2026-12-15T08:25:00.000Z', AttachedAt: '2026-12-15T09:00:00.000Z' },
        { ...base, IN_ID: 102, VerifiedAt: null, DI_ID: null, AttachedAt: null, FirstDispatchedAt: null },
      ]))
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([]));
    const res = await request(app).get('/api/reports/response-times')
      .set('Authorization', authHeader(19, 'Government_Officer', 3));
    expect(res.status).toBe(200);
    expect(res.body.responseTimes).toMatchObject({
      avgVerificationMinutes: 15,
      avgDispatchMinutes: 20,
      records: [
        { viewedAt: base.ViewedAt, verificationMinutes: 15, dispatchMinutes: 20 },
        { viewedAt: base.ViewedAt, verificationMinutes: null, dispatchMinutes: null },
      ],
    });
    const [query, params] = mockExecuteReadQuery.mock.calls[1];
    expect(query).toContain('MIN(dispatch_event.ChangedAt)');
    expect(query).toContain('dispatch_event.TA_ID = ta.TA_ID');
    expect(query).toContain("LOWER(dispatch_type.StatusName) = 'dispatched'");
    expect(query).toContain('officer_sub.AuthorityTypeID = ?');
    expect(query).not.toContain('MIN(ta.AddedAt)');
    expect(params).toEqual([3, 3, 3]);
  });

  it('keeps current availability independent of the reporting period and scoped to the officer', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([
        { ...SAMPLE_REGISTERED_TEAMS[0], ActiveNow: 1 },
        { ...SAMPLE_REGISTERED_TEAMS[1], ActiveNow: 0 },
      ]));
    const res = await request(app)
      .get('/api/reports/resources?from=2025-01-01&to=2025-01-07&region=Galle&category=Fire')
      .set('Authorization', authHeader(19, 'Government_Officer', 3));
    expect(res.status).toBe(200);
    expect(res.body.resources).toMatchObject({
      deployedTeams: 0, totalDispatches: 0, currentlyDeployedTeams: 1,
      availableTeams: 1, activeUtilisationRatePercent: 50,
      byAuthority: [{ authorityTypeId: 3, currentlyDeployedTeams: 1, availableTeams: 1 }],
    });
    const [period] = mockExecuteReadQuery.mock.calls[2];
    const [roster, params] = mockExecuteReadQuery.mock.calls[3];
    expect(period).toContain('i.RecordedAt >= ?');
    expect(roster).not.toContain('RecordedAt');
    expect(roster).toContain('live_ta.AllocatedTo = u.U_ID');
    expect(roster).toContain('live_owner.AuthorityTypeID = ui.AuthorityTypeID');
    expect(roster).toContain("live_ia.AllocationStatus NOT IN ('Released', 'Cancelled')");
    expect(roster).toContain('LOWER(live_team.StatusName) NOT IN');
    expect(roster).toContain('LOWER(live_inc.StatusName) NOT IN');
    expect(params).toEqual([3]);
  });

  it('uses M01 coordinates and explicit UTC timestamps without clipping long test dispatches', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows([SAMPLE_DISASTERS[0]]))
      .mockResolvedValueOnce(asRows([{
        ...SAMPLE_INCIDENTS[0], RecordedAt: '2026-12-19T14:00:00Z',
        FirstDispatchedAt: '2026-12-28T09:56:05Z', ResolvedAt: '2026-12-28T10:02:05Z',
        ViewedAt: null, VerifiedAt: null, FirstAllocatedAt: null,
      }]))
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([]));
    const res = await request(app).get('/api/reports/dashboard')
      .set('Authorization', authHeader(7, 'Administrator'));
    expect(res.status).toBe(200);
    expect(res.body.summary.avgDispatchMinutes).toBe(12716.1);
    expect(res.body.regions[0].coordinates).toEqual({ latitude: 6.9271, longitude: 79.8612 });
    const [[disasters], [incidents]] = mockExecuteReadQuery.mock.calls;
    for (const [sql, alias] of [[disasters, 'd'], [incidents, 'i']]) {
      expect(sql).toContain(`ST_X(ST_SRID(${alias}.Location, 0)) AS Longitude`);
      expect(sql).toContain(`ST_Y(ST_SRID(${alias}.Location, 0)) AS Latitude`);
    }
    expect(incidents).toContain("DATE_FORMAT(i.RecordedAt, '%Y-%m-%dT%H:%i:%sZ')");
    expect(incidents).toContain("DATE_FORMAT(MIN(dispatch_event.ChangedAt), '%Y-%m-%dT%H:%i:%sZ')");
    expect(disasters).toContain("DATE_FORMAT(d.EventCreatedAt, '%Y-%m-%dT%H:%i:%sZ')");
  });

  it('counts one previously deployed team after two releases, without making it active', async () => {
    const released = { ...SAMPLE_ALLOCATIONS[0], AllocationStatus: 'Released', HadDeployment: 1 };
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([
        released, { ...released, TA_ID: 702, AL_ID: 502 },
        { ...released, TA_ID: 703, AL_ID: 503, AllocatedTo: 43, HadDeployment: 0 },
      ]))
      .mockResolvedValueOnce(asRows([{ ...SAMPLE_REGISTERED_TEAMS[0], ActiveNow: 0 }]));
    const res = await request(app).get('/api/reports/resources')
      .set('Authorization', authHeader(19, 'Government_Officer', 3));
    expect(res.status).toBe(200);
    expect(res.body.resources).toMatchObject({
      deployedTeams: 1, currentlyDeployedTeams: 0, availableTeams: 1,
      utilisationRatePercent: 100, releasedDispatches: 3, activeDispatches: 0,
      byAuthority: [{ deployedTeams: 1, currentlyDeployedTeams: 0 }],
    });
    const [query] = mockExecuteReadQuery.mock.calls[2];
    expect(query).toContain('prior_event.TA_ID = ta.TA_ID');
    expect(query).toContain("'on scene'");
    expect(query).toContain("'dispatched'");
  });
});
