import type mysql from 'mysql2/promise';
import request from 'supertest';
import { app } from '../src/app';
import { closeDatabase, executeReadQuery } from '../src/config/db';

jest.mock('../src/config/db', () => ({
  closeDatabase: jest.fn().mockResolvedValue(undefined),
  executeReadQuery: jest.fn(),
  pingDatabase: jest.fn().mockResolvedValue(undefined),
}));

const mockExecuteReadQuery = jest.mocked(executeReadQuery);

function asRows<T>(rows: T[]): mysql.RowDataPacket[] {
  return rows as unknown as mysql.RowDataPacket[];
}

describe('M04 Status Monitoring API (/api/status)', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('lists active status types and rejects invalid scope filters', async () => {
    mockExecuteReadQuery.mockResolvedValueOnce(
      asRows([
        { ST_ID: 1, StatusName: 'Dispatched', StatusScope: 'Team', IsActive: 1 },
        { ST_ID: 2, StatusName: 'Resolved', StatusScope: 'Team', IsActive: 1 },
      ]),
    );

    const okResponse = await request(app).get('/api/status/types?scope=Team');
    expect(okResponse.status).toBe(200);
    expect(okResponse.body).toEqual({
      count: 2,
      items: [
        { id: 1, name: 'Dispatched', scope: 'Team', isActive: true },
        { id: 2, name: 'Resolved', scope: 'Team', isActive: true },
      ],
    });

    const badResponse = await request(app).get('/api/status/types?scope=InvalidScope');
    expect(badResponse.status).toBe(400);
  });

  it('derives disaster status from linked incidents and flags closure eligibility (BR-10)', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(
        asRows([
          {
            DI_ID: 10,
            DisasterName: 'Kelani River Flood',
            Description: 'Heavy rainfall flooding',
            EventCreatedAt: '2026-12-22T04:00:00.000Z',
            TypeName: 'Flood',
            Level_Name: 'High',
            Level_No: 3,
            Color: '#D9534F',
            DirectStatusName: 'Open',
            Longitude: 79.8612,
            Latitude: 6.9271,
          },
          {
            DI_ID: 11,
            DisasterName: 'Coastal Storm Watch',
            Description: null,
            EventCreatedAt: '2026-12-22T03:00:00.000Z',
            TypeName: 'Storm',
            Level_Name: 'Medium',
            Level_No: 2,
            Color: '#F0AD4E',
            DirectStatusName: 'Monitoring',
            Longitude: null,
            Latitude: null,
          },
          {
            DI_ID: 12,
            DisasterName: 'Hillside Landslide',
            Description: 'Cleared road blockage',
            EventCreatedAt: '2026-12-21T10:00:00.000Z',
            TypeName: 'Landslide',
            Level_Name: 'High',
            Level_No: 3,
            Color: '#D9534F',
            DirectStatusName: 'Active',
            Longitude: 80.6337,
            Latitude: 7.2906,
          },
        ]),
      )
      .mockResolvedValueOnce(
        asRows([
          {
            DI_ID: 10,
            IN_ID: 101,
            IncidentName: 'Bridge Submerged',
            StatusName: 'In Progress',
            Level_Name: 'High',
            Color: '#D9534F',
            RecordedAt: '2026-12-22T04:30:00.000Z',
          },
          {
            DI_ID: 10,
            IN_ID: 102,
            IncidentName: 'Drainage Cleared',
            StatusName: 'Resolved',
            Level_Name: 'Low',
            Color: '#5CB85C',
            RecordedAt: '2026-12-22T04:15:00.000Z',
          },
          {
            DI_ID: 12,
            IN_ID: 103,
            IncidentName: 'Debris Removed',
            StatusName: 'Closed',
            Level_Name: 'Medium',
            Color: '#F0AD4E',
            RecordedAt: '2026-12-21T12:00:00.000Z',
          },
        ]),
      );

    const response = await request(app).get('/api/status/disasters');

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(3);
    expect(response.body.items[0]).toMatchObject({
      disasterId: 10,
      displayStatus: 'In Progress',
      statusSource: 'derived',
      eligibleForClosure: false,
      linkedIncidentCount: 2,
    });
    expect(response.body.items[1]).toMatchObject({
      disasterId: 11,
      displayStatus: 'Monitoring',
      statusSource: 'direct',
      eligibleForClosure: false,
      linkedIncidentCount: 0,
    });
    expect(response.body.items[2]).toMatchObject({
      disasterId: 12,
      displayStatus: 'Eligible for Closure',
      statusSource: 'derived',
      eligibleForClosure: true,
      linkedIncidentCount: 1,
    });
  });

  it('returns 400 for invalid disasterId and 404 when disaster is missing', async () => {
    const badResponse = await request(app).get('/api/status/disasters/abc');
    expect(badResponse.status).toBe(400);

    mockExecuteReadQuery.mockResolvedValueOnce(asRows([]));
    const missingResponse = await request(app).get('/api/status/disasters/999');
    expect(missingResponse.status).toBe(404);
  });

  it('returns incident progress with allocations and derived previousStatus history', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(
        asRows([
          {
            IN_ID: 101,
            Name: 'Bridge Submerged',
            Description: 'Water level rising near main road',
            RecordedAt: '2026-12-22T04:30:00.000Z',
            ViewedAt: '2026-12-22T04:35:00.000Z',
            TypeName: 'Flood',
            Level_Name: 'High',
            Level_No: 3,
            Color: '#D9534F',
            CurrentStatusName: 'In Progress',
            DI_ID: 10,
            DisasterName: 'Kelani River Flood',
            Longitude: 79.8612,
            Latitude: 6.9271,
          },
        ]),
      )
      .mockResolvedValueOnce(
        asRows([
          {
            TA_ID: 5,
            AL_ID: 2,
            AllocationStatus: 'Active',
            AllocatedTo: 42,
            ResponderName: 'Nimal Perera',
            CurrentStatusName: 'On Scene',
            AddedAt: '2026-12-22T04:40:00.000Z',
          },
        ]),
      )
      .mockResolvedValueOnce(
        asRows([
          {
            ISH_ID: 1,
            StatusName: 'Reported',
            StatusScope: 'Administrator',
            EffectedAt: '2026-12-22T04:30:00.000Z',
            ChangedBy: 7,
            ChangedByName: 'Admin User',
          },
          {
            ISH_ID: 2,
            StatusName: 'In Progress',
            StatusScope: 'Team',
            EffectedAt: '2026-12-22T04:45:00.000Z',
            ChangedBy: 42,
            ChangedByName: 'Nimal Perera',
          },
        ]),
      );

    const response = await request(app).get('/api/status/incidents/101');

    expect(response.status).toBe(200);
    expect(response.body.incidentId).toBe(101);
    expect(response.body.history).toEqual([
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
    ]);
  });

  it('lists assigned incidents for a responder (US-SM-001)', async () => {
    mockExecuteReadQuery.mockResolvedValueOnce(
      asRows([
        {
          TA_ID: 5,
          AL_ID: 2,
          IN_ID: 101,
          IncidentName: 'Bridge Submerged',
          Description: 'Rescue boat needed',
          RecordedAt: '2026-12-22T04:30:00.000Z',
          TypeName: 'Flood',
          Level_Name: 'High',
          Level_No: 3,
          Color: '#D9534F',
          AllocationStatus: 'Active',
          CurrentTeamStatus: 'Dispatched',
          IncidentStatus: 'In Progress',
          Longitude: 79.8612,
          Latitude: 6.9271,
          AddedAt: '2026-12-22T04:40:00.000Z',
        },
      ]),
    );

    const response = await request(app).get('/api/status/responders/42/assignments');

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);
    expect(response.body.items[0]).toMatchObject({
      incidentId: 101,
      allocationStatus: 'Active',
      currentTeamStatus: 'Dispatched',
      incidentStatus: 'In Progress',
    });
  });
});