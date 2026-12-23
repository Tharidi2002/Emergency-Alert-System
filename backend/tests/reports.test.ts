import type mysql from 'mysql2/promise';
import request from 'supertest';
import { app } from '../src/app';
import { closeDatabase, executeReadQuery } from '../src/config/db';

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
      .set('x-user-id', '99')
      .set('x-user-role', 'Civilian');
    expect(civilian.status).toBe(403);

    const responder = await request(app)
      .get('/api/reports/export/pdf')
      .set('x-user-id', '42')
      .set('x-user-role', 'Emergency_Team');
    expect(responder.status).toBe(403);
  });

  it('returns dashboard statistics, category/severity breakdowns, response times, and regions', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows(SAMPLE_DISASTERS))
      .mockResolvedValueOnce(asRows(SAMPLE_INCIDENTS));

    const res = await request(app)
      .get('/api/reports/dashboard')
      .set('x-user-id', '19')
      .set('x-user-role', 'Government_Officer')
      .set('x-authority-type-id', '3');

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
      .set('x-user-id', '7')
      .set('x-user-role', 'Administrator');
    expect(badFormat.status).toBe(400);

    const invertedRange = await request(app)
      .get('/api/reports/dashboard?from=2026-12-20&to=2026-12-01')
      .set('x-user-id', '7')
      .set('x-user-role', 'Administrator');
    expect(invertedRange.status).toBe(400);
  });

  it('exports CSV data matching selected criteria', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows(SAMPLE_DISASTERS))
      .mockResolvedValueOnce(asRows(SAMPLE_INCIDENTS));

    const res = await request(app)
      .get('/api/reports/export/csv?reportType=summary')
      .set('x-user-id', '19')
      .set('x-user-role', 'Government_Officer');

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
      .set('x-user-id', '7')
      .set('x-user-role', 'Administrator')
      .buffer(true);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.body.toString('utf8', 0, 8)).toBe('%PDF-1.4');
  });

  it('returns 404 with a clear message when no records match export criteria', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([]));

    const res = await request(app)
      .get('/api/reports/export/pdf?category=Tsunami')
      .set('x-user-id', '19')
      .set('x-user-role', 'Government_Officer');

    expect(res.status).toBe(404);
    expect(res.body.error).toContain('No matching records');
  });
});
