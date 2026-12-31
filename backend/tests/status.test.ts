import { EventEmitter } from 'events';
import type { Request, Response } from 'express';
import {
  broadcastStatusChange,
  closeAllStatusStreams,
  consumeStatusStreamTicket,
  getActiveStatusStreamCount,
  subscribeStatusStream,
} from '../src/modules/status/status.events';
import type mysql from 'mysql2/promise';
import request from 'supertest';
import { app } from '../src/app';
import {
  closeDatabase,
  executeReadQuery,
  executeWriteQuery,
  runInTransaction,
  type TransactionExecutor,
} from '../src/config/db';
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
const mockExecuteWriteQuery = jest.mocked(executeWriteQuery);
const mockRunInTransaction = jest.mocked(runInTransaction);

function asRows<T>(rows: T[]): mysql.RowDataPacket[] {
  return rows as unknown as mysql.RowDataPacket[];
}

function asResultHeader(insertId = 1, affectedRows = 1): mysql.ResultSetHeader {
  return {
    affectedRows,
    fieldCount: 0,
    info: '',
    insertId,
    serverStatus: 0,
    warningStatus: 0,
    changedRows: affectedRows,
  } as mysql.ResultSetHeader;
}

describe('M04 Complete Status Monitoring API (/api/status)', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('lists and manages predefined status types (FR-SM-01)', async () => {
    mockExecuteReadQuery.mockResolvedValueOnce(
      asRows([
        { ST_ID: 1, StatusName: 'Dispatched', StatusScope: 'Team', IsActive: 1 },
        { ST_ID: 2, StatusName: 'Resolved', StatusScope: 'Team', IsActive: 1 },
      ]),
    );

    const listRes = await request(app)
      .get('/api/status/types?scope=Team')
      .set('Authorization', authHeader(7, 'Administrator'));
    expect(listRes.status).toBe(200);
    expect(listRes.body.count).toBe(2);

    const unauthCreate = await request(app)
      .post('/api/status/types')
      .send({ name: 'Escalated', scope: 'Administrator' });
    expect(unauthCreate.status).toBe(401);

    const forbiddenCreate = await request(app)
      .post('/api/status/types')
      .set('Authorization', authHeader(42, 'Emergency_Team'))
      .send({ name: 'Escalated', scope: 'Administrator' });
    expect(forbiddenCreate.status).toBe(403);

    mockExecuteReadQuery.mockResolvedValueOnce(asRows([]));
    mockExecuteWriteQuery.mockResolvedValueOnce(asResultHeader(9, 1));

    const createdRes = await request(app)
      .post('/api/status/types')
      .set('Authorization', authHeader(7, 'Administrator'))
      .send({ name: 'Escalated', scope: 'Administrator' });
    expect(createdRes.status).toBe(201);
    expect(createdRes.body).toEqual({
      id: 9,
      name: 'Escalated',
      scope: 'Administrator',
      isActive: true,
    });
  });

  it('derives disaster status from linked incidents and flags closure eligibility (FR-SM-06 / US-SM-004)', async () => {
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
            Color: '#DC2626',
            DirectStatusId: 1,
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
            Color: '#D97706',
            DirectStatusId: 2,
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
            Color: '#DC2626',
            DirectStatusId: 3,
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
            Color: '#DC2626',
            RecordedAt: '2026-12-22T04:30:00.000Z',
          },
          {
            DI_ID: 10,
            IN_ID: 102,
            IncidentName: 'Drainage Cleared',
            StatusName: 'Resolved',
            Level_Name: 'Low',
            Color: '#16A34A',
            RecordedAt: '2026-12-22T04:15:00.000Z',
          },
          {
            DI_ID: 12,
            IN_ID: 103,
            IncidentName: 'Debris Removed',
            StatusName: 'Closed',
            Level_Name: 'Medium',
            Color: '#D97706',
            RecordedAt: '2026-12-21T12:00:00.000Z',
          },
        ]),
      );

    const response = await request(app)
      .get('/api/status/disasters')
      .set('Authorization', authHeader(7, 'Administrator'));
    expect(response.status).toBe(200);
    expect(response.body.count).toBe(3);
    expect(response.body.items[0]).toMatchObject({
      disasterId: 10,
      displayStatus: 'In Progress',
      statusSource: 'derived',
      eligibleForClosure: false,
    });
    expect(response.body.items[1]).toMatchObject({
      disasterId: 11,
      displayStatus: 'Monitoring',
      statusSource: 'direct',
      eligibleForClosure: false,
    });
    expect(response.body.items[2]).toMatchObject({
      disasterId: 12,
      displayStatus: 'Eligible for Closure',
      statusSource: 'derived',
      eligibleForClosure: true,
    });
  });

  it('enforces BR-10 when administrators update disaster status directly (FR-SM-07)', async () => {
    const mockQueryRead = jest.fn();
    const mockQueryWrite = jest.fn().mockResolvedValue(asResultHeader());
    const tx: TransactionExecutor = {
      queryRead: mockQueryRead,
      queryWrite: mockQueryWrite,
    };
    mockRunInTransaction.mockImplementation(async (work) => work(tx));

    // Case 1: Disaster has active linked incidents -> rejected with 409
    mockQueryRead
      .mockResolvedValueOnce(
        asRows([
          {
            DI_ID: 10,
            DisasterName: 'Kelani River Flood',
            Description: null,
            EventCreatedAt: '2026-12-22T04:00:00.000Z',
            TypeName: 'Flood',
            Level_Name: 'High',
            Level_No: 3,
            Color: '#DC2626',
            DirectStatusId: 1,
            DirectStatusName: 'Open',
            Longitude: null,
            Latitude: null,
          },
        ]),
      )
      .mockResolvedValueOnce(
        asRows([{ ST_ID: 7, StatusName: 'Closed', StatusScope: 'Administrator', IsActive: 1 }]),
      )
      .mockResolvedValueOnce(asRows([{ StatusName: 'In Progress' }]));

    const blockedRes = await request(app)
      .patch('/api/status/disasters/10/status')
      .set('Authorization', authHeader(7, 'Administrator'))
      .send({ statusId: 7 });

    expect(blockedRes.status).toBe(409);

    // Case 2: Standalone disaster (0 linked incidents) -> succeeds
    mockQueryRead
      .mockResolvedValueOnce(
        asRows([
          {
            DI_ID: 11,
            DisasterName: 'Coastal Storm Watch',
            Description: null,
            EventCreatedAt: '2026-12-22T03:00:00.000Z',
            TypeName: 'Storm',
            Level_Name: 'Medium',
            Level_No: 2,
            Color: '#D97706',
            DirectStatusId: 2,
            DirectStatusName: 'Monitoring',
            Longitude: null,
            Latitude: null,
          },
        ]),
      )
      .mockResolvedValueOnce(
        asRows([{ ST_ID: 7, StatusName: 'Closed', StatusScope: 'Administrator', IsActive: 1 }]),
      )
      .mockResolvedValueOnce(asRows([]));

    const okRes = await request(app)
      .patch('/api/status/disasters/11/status')
      .set('Authorization', authHeader(7, 'Administrator'))
      .send({ statusId: 7 });

    expect(okRes.status).toBe(200);
    expect(okRes.body).toMatchObject({
      entityType: 'disaster',
      entityId: 11,
      previousStatus: 'Monitoring',
      newStatus: 'Closed',
      changedByUserId: 7,
    });
    expect(mockQueryWrite).toHaveBeenCalledTimes(2);
  });

  it('lists browsable incidents and sanitizes internal IDs for civilians (FR-SM-05)', async () => {
    mockExecuteReadQuery.mockResolvedValueOnce(
      asRows([
        {
          IN_ID: 101,
          Name: 'Bridge Submerged',
          Description: 'Water rising near main road',
          RecordedAt: '2026-12-22T04:30:00.000Z',
          TypeName: 'Flood',
          Level_Name: 'High',
          Level_No: 3,
          Color: '#DC2626',
          StatusID: 4,
          CurrentStatusName: 'In Progress',
          DI_ID: 10,
          DisasterName: 'Kelani River Flood',
          Longitude: 79.8612,
          Latitude: 6.9271,
        },
      ]),
    );

    const listRes = await request(app)
      .get('/api/status/incidents?severity=High')
      .set('Authorization', authHeader(99, 'Civilian'));
    expect(listRes.status).toBe(200);
    expect(listRes.body.count).toBe(1);
    expect(listRes.body.items[0].incidentId).toBe(101);

    mockExecuteReadQuery
      .mockResolvedValueOnce(
        asRows([
          {
            IN_ID: 101,
            Name: 'Bridge Submerged',
            Description: 'Water rising near main road',
            RecordedAt: '2026-12-22T04:30:00.000Z',
            ViewedAt: '2026-12-22T04:35:00.000Z',
            TypeName: 'Flood',
            Level_Name: 'High',
            Level_No: 3,
            Color: '#DC2626',
            StatusID: 4,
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
            CurrentStatusID: 5,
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
      )
      .mockResolvedValueOnce(
        asRows([
          {
            TSH_ID: 11,
            TA_ID: 5,
            StatusName: 'On Scene',
            ChangedBy: 42,
            ChangedByName: 'Nimal Perera',
            ChangedAt: '2026-12-22T04:45:00.000Z',
            Notes: 'Boat deployed',
          },
        ]),
      );

    const civilianRes = await request(app)
      .get('/api/status/incidents/101')
      .set('Authorization', authHeader(99, 'Civilian'));

    expect(civilianRes.status).toBe(200);
    expect(civilianRes.body.allocations[0].allocatedToUserId).toBeNull();
    expect(civilianRes.body.allocations[0].responderName).toBe('Assigned Response Team');
    expect(civilianRes.body.history[1].previousStatus).toBe('Reported');
    expect(civilianRes.body.history[1].changedByUserId).toBeNull();

    const crossCivilian = await request(app)
      .get('/api/status/incidents?recordedBy=88')
      .set('Authorization', authHeader(99, 'Civilian'));
    expect(crossCivilian.status).toBe(403);
  });

  it('allows an assigned responder to update incident status and recalculates disaster status (FR-SM-03 / US-SM-002)', async () => {
    const mockQueryRead = jest.fn();
    const mockQueryWrite = jest.fn().mockResolvedValue(asResultHeader());
    const tx: TransactionExecutor = {
      queryRead: mockQueryRead,
      queryWrite: mockQueryWrite,
    };
    mockRunInTransaction.mockImplementation(async (work) => work(tx));

    mockQueryRead
      .mockResolvedValueOnce(
        asRows([
          {
            IN_ID: 101,
            Name: 'Bridge Submerged',
            Description: null,
            RecordedAt: '2026-12-22T04:30:00.000Z',
            TypeName: 'Flood',
            Level_Name: 'High',
            Level_No: 3,
            Color: '#DC2626',
            StatusID: 4,
            CurrentStatusName: 'In Progress',
            DI_ID: 10,
            DisasterName: 'Kelani River Flood',
            Longitude: 79.8612,
            Latitude: 6.9271,
          },
        ]),
      )
      .mockResolvedValueOnce(
        asRows([{ ST_ID: 6, StatusName: 'Resolved', StatusScope: 'Team', IsActive: 1 }]),
      )
      .mockResolvedValueOnce(
        asRows([
          {
            TA_ID: 5,
            AL_ID: 2,
            IN_ID: 101,
            AllocatedTo: 42,
            CurrentStatusID: 5,
            CurrentStatusName: 'On Scene',
            OfficerAuthorityTypeId: null,
          },
        ]),
      )
      .mockResolvedValueOnce(asRows([{ DI_ID: 10, DirectStatusName: 'Open' }]))
      .mockResolvedValueOnce(asRows([{ StatusName: 'Resolved' }, { StatusName: 'Closed' }]));

    const res = await request(app)
      .patch('/api/status/incidents/101/status')
      .set('Authorization', authHeader(42, 'Emergency_Team'))
      .send({ statusId: 6, notes: 'Road cleared and safe' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      entityType: 'incident',
      entityId: 101,
      previousStatus: 'In Progress',
      newStatus: 'Resolved',
      changedByUserId: 42,
      notes: 'Road cleared and safe',
      derivedDisasterStatus: {
        disasterId: 10,
        displayStatus: 'Eligible for Closure',
        statusSource: 'derived',
        eligibleForClosure: true,
      },
    });
    expect(mockQueryWrite).toHaveBeenCalledTimes(4);
  });

  it('allows government officers to update allocation status and team dispatch status (FR-SM-02 / US-SM-003)', async () => {
    const mockQueryRead = jest.fn();
    const mockQueryWrite = jest.fn().mockResolvedValue(asResultHeader());
    const tx: TransactionExecutor = {
      queryRead: mockQueryRead,
      queryWrite: mockQueryWrite,
    };
    mockRunInTransaction.mockImplementation(async (work) => work(tx));

    mockQueryRead.mockResolvedValueOnce(
      asRows([
        {
          AL_ID: 2,
          IN_ID: 101,
          U_ID: 19,
          AllocationStatus: 'Assigned',
          OfficerAuthorityTypeId: 3,
        },
      ]),
    );

    const allocRes = await request(app)
      .patch('/api/status/allocations/2/status')
      .set('Authorization', authHeader(19, 'Government_Officer', 3))
      .send({ allocationStatus: 'Active' });

    expect(allocRes.status).toBe(200);
    expect(allocRes.body).toMatchObject({
      entityType: 'allocation',
      entityId: 2,
      previousStatus: 'Assigned',
      newStatus: 'Active',
      changedByUserId: 19,
    });

    mockQueryRead
      .mockResolvedValueOnce(
        asRows([
          {
            TA_ID: 5,
            AL_ID: 2,
            IN_ID: 101,
            AllocatedTo: 42,
            CurrentStatusID: 3,
            CurrentStatusName: 'Dispatched',
            OfficerAuthorityTypeId: 3,
          },
        ]),
      )
      .mockResolvedValueOnce(
        asRows([{ ST_ID: 5, StatusName: 'On Scene', StatusScope: 'Team', IsActive: 1 }]),
      );

    const teamRes = await request(app)
      .patch('/api/status/team-allocations/5/status')
      .set('Authorization', authHeader(19, 'Government_Officer', 3))
      .send({ statusId: 5, notes: 'Team arrived at bridge checkpoint' });

    expect(teamRes.status).toBe(200);
    expect(teamRes.body).toMatchObject({
      entityType: 'team_allocation',
      entityId: 5,
      previousStatus: 'Dispatched',
      newStatus: 'On Scene',
      notes: 'Team arrived at bridge checkpoint',
    });
  });

  it('lists assigned incidents for a responder and blocks cross-responder access (US-SM-001)', async () => {
    const blocked = await request(app)
      .get('/api/status/responders/42/assignments')
      .set('Authorization', authHeader(88, 'Emergency_Team'));
    expect(blocked.status).toBe(403);

    const civilianBlocked = await request(app)
      .get('/api/status/responders/42/assignments')
      .set('Authorization', authHeader(99, 'Civilian'));
    expect(civilianBlocked.status).toBe(403);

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
          Color: '#DC2626',
          AllocationStatus: 'Active',
          CurrentTeamStatusId: 3,
          CurrentTeamStatus: 'Dispatched',
          IncidentStatusId: 4,
          IncidentStatus: 'In Progress',
          Longitude: 79.8612,
          Latitude: 6.9271,
          AddedAt: '2026-12-22T04:40:00.000Z',
        },
      ]),
    );

    const okRes = await request(app)
      .get('/api/status/responders/42/assignments')
      .set('Authorization', authHeader(42, 'Emergency_Team'));

    expect(okRes.status).toBe(200);
    expect(okRes.body.count).toBe(1);
    expect(okRes.body.items[0]).toMatchObject({
      incidentId: 101,
      allocationStatus: 'Active',
      currentTeamStatus: 'Dispatched',
      incidentStatus: 'In Progress',
    });
  });

  it('broadcasts live SSE status updates to connected clients and cleans up on close', () => {
    const req = new EventEmitter();
    const chunks: string[] = [];
    const headers: Record<string, string> = {};

    const res = {
      writableEnded: false,
      setHeader(name: string, value: string): void {
        headers[name] = value;
      },
      flushHeaders(): void {
        // no-op for mock stream
      },
      write(chunk: string): boolean {
        chunks.push(chunk);
        return true;
      },
      end(): void {
        this.writableEnded = true;
      },
    };

    subscribeStatusStream(req as unknown as Request, res as unknown as Response);
    expect(headers['Content-Type']).toBe('text/event-stream');
    expect(getActiveStatusStreamCount()).toBe(1);
    expect(chunks[0]).toContain('event: connected');

    broadcastStatusChange({
      entityType: 'incident',
      entityId: 101,
      changedAt: '2026-12-22T06:30:00.000Z',
    });

    expect(chunks.some((item) => item.includes('event: status-updated'))).toBe(true);
    expect(chunks.some((item) => item.includes('"entityId":101'))).toBe(true);

    req.emit('close');
    expect(getActiveStatusStreamCount()).toBe(0);
    closeAllStatusStreams();
  });

  it('requires authentication for stream tickets and enforces single-use stream tickets', async () => {
    const unauthStream = await request(app).get('/api/status/stream');
    expect(unauthStream.status).toBe(401);

    const invalidTicket = await request(app).get('/api/status/stream?ticket=not-a-real-ticket');
    expect(invalidTicket.status).toBe(401);

    const unauthTicket = await request(app).post('/api/status/stream-ticket');
    expect(unauthTicket.status).toBe(401);

    const ticketRes = await request(app)
      .post('/api/status/stream-ticket')
      .set('Authorization', authHeader(7, 'Administrator'));
    expect(ticketRes.status).toBe(201);
    expect(typeof ticketRes.body.ticket).toBe('string');
    expect(ticketRes.body.expiresInSeconds).toBe(30);

    const consumed = consumeStatusStreamTicket(ticketRes.body.ticket);
    expect(consumed).toMatchObject({ userId: 7, role: 'Administrator' });

    const reused = await request(app).get(`/api/status/stream?ticket=${ticketRes.body.ticket}`);
    expect(reused.status).toBe(401);
  });

  it('blocks a responder from closing an incident while another assigned team is still active and audits status updates', async () => {
    const mockQueryRead = jest.fn();
    const mockQueryWrite = jest.fn().mockResolvedValue(asResultHeader());
    const tx: TransactionExecutor = {
      queryRead: mockQueryRead,
      queryWrite: mockQueryWrite,
    };
    mockRunInTransaction.mockImplementation(async (work) => work(tx));

    mockQueryRead
      .mockResolvedValueOnce(
        asRows([
          {
            IN_ID: 101,
            Name: 'Bridge Submerged',
            Description: null,
            RecordedAt: '2026-12-22T04:30:00.000Z',
            TypeName: 'Flood',
            Level_Name: 'High',
            Level_No: 3,
            Color: '#DC2626',
            StatusID: 4,
            CurrentStatusName: 'In Progress',
            DI_ID: 10,
            DisasterName: 'Kelani River Flood',
            Longitude: 79.8612,
            Latitude: 6.9271,
          },
        ]),
      )
      .mockResolvedValueOnce(
        asRows([{ ST_ID: 6, StatusName: 'Resolved', StatusScope: 'Team', IsActive: 1 }]),
      )
      .mockResolvedValueOnce(
        asRows([
          {
            TA_ID: 5,
            AL_ID: 2,
            IN_ID: 101,
            AllocatedTo: 42,
            CurrentStatusID: 5,
            CurrentStatusName: 'On Scene',
            OfficerAuthorityTypeId: null,
          },
          {
            TA_ID: 6,
            AL_ID: 2,
            IN_ID: 101,
            AllocatedTo: 43,
            CurrentStatusID: 5,
            CurrentStatusName: 'On Scene',
            OfficerAuthorityTypeId: null,
          },
        ]),
      );

    const blockedClose = await request(app)
      .patch('/api/status/incidents/101/status')
      .set('Authorization', authHeader(42, 'Emergency_Team'))
      .send({ statusId: 6 });

    expect(blockedClose.status).toBe(409);
    expect(blockedClose.body.error).toContain('other assigned response team');
    expect(mockQueryWrite).not.toHaveBeenCalled();

    // No-op allocation status update is rejected with 409
    mockQueryRead.mockResolvedValueOnce(
      asRows([
        {
          AL_ID: 2,
          IN_ID: 101,
          U_ID: 19,
          AllocationStatus: 'Active',
          OfficerAuthorityTypeId: 3,
          IncidentStatusName: 'In Progress',
          ParentDisasterStatusName: 'Open',
        },
      ]),
    );
    const noopAlloc = await request(app)
      .patch('/api/status/allocations/2/status')
      .set('Authorization', authHeader(19, 'Government_Officer', 3))
      .send({ allocationStatus: 'Active' });
    expect(noopAlloc.status).toBe(409);

    // Closed incident locks allocation status update with 409
    mockQueryRead.mockResolvedValueOnce(
      asRows([
        {
          AL_ID: 2,
          IN_ID: 101,
          U_ID: 19,
          AllocationStatus: 'Active',
          OfficerAuthorityTypeId: 3,
          IncidentStatusName: 'Resolved',
          ParentDisasterStatusName: 'Open',
        },
      ]),
    );
    const lockedAlloc = await request(app)
      .patch('/api/status/allocations/2/status')
      .set('Authorization', authHeader(19, 'Government_Officer', 3))
      .send({ allocationStatus: 'Released' });
    expect(lockedAlloc.status).toBe(409);

    // Audit logging fires on valid status creation
    mockExecuteReadQuery.mockResolvedValueOnce(asRows([]));
    mockExecuteWriteQuery.mockResolvedValueOnce(asResultHeader(12, 1));
    const created = await request(app)
      .post('/api/status/types')
      .set('Authorization', authHeader(7, 'Administrator'))
      .send({ name: 'Standby', scope: 'Team' });
    expect(created.status).toBe(201);
    expect(mockRecordAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({ actionCode: 'status.type.create', targetId: '12' }),
    );
  });

  it('hides unlinked Incident Recorded reports from other civilians, allows Released peers on closure, and scopes officer incident progress', async () => {
    // Unlinked 'Incident Recorded' report is blocked (403) for another civilian
    mockExecuteReadQuery.mockResolvedValueOnce(
      asRows([
        {
          IN_ID: 301,
          Name: 'Unverified Landslide',
          Description: 'Private report',
          RecordedBy: 88,
          RecordedAt: '2026-12-28T05:00:00.000Z',
          ViewedAt: null,
          TypeName: 'Landslide',
          Level_Name: 'High',
          Level_No: 3,
          Color: '#DC2626',
          StatusID: 1,
          CurrentStatusName: 'Incident Recorded',
          DI_ID: null,
          DisasterName: null,
          Longitude: 80.1,
          Latitude: 7.1,
        },
      ]),
    );
    const hiddenRes = await request(app)
      .get('/api/status/incidents/301')
      .set('Authorization', authHeader(99, 'Civilian'));
    expect(hiddenRes.status).toBe(403);

    // Linked 'Incident Recorded' report (M01 verified via disaster_incidents) IS visible to civilians
    mockExecuteReadQuery
      .mockResolvedValueOnce(
        asRows([
          {
            IN_ID: 302,
            Name: 'Verified Bridge Flood',
            Description: 'Linked to disaster',
            RecordedBy: 88,
            RecordedAt: '2026-12-28T05:10:00.000Z',
            ViewedAt: '2026-12-28T05:15:00.000Z',
            TypeName: 'Flood',
            Level_Name: 'High',
            Level_No: 3,
            Color: '#DC2626',
            StatusID: 1,
            CurrentStatusName: 'Incident Recorded',
            DI_ID: 10,
            DisasterName: 'Kelani River Flood',
            Longitude: 79.86,
            Latitude: 6.92,
          },
        ]),
      )
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([]));
    const linkedRes = await request(app)
      .get('/api/status/incidents/302')
      .set('Authorization', authHeader(99, 'Civilian'));
    expect(linkedRes.status).toBe(200);

    mockExecuteReadQuery.mockClear();
    const officerNoAuth = await request(app)
      .get('/api/status/incidents/302')
      .set('Authorization', authHeader(25, 'Government_Officer'));
    expect(officerNoAuth.status).toBe(403);
    expect(mockExecuteReadQuery).not.toHaveBeenCalled();

    // Responder CAN close incident when the other assigned team is Released
    const mockQueryRead = jest.fn();
    const mockQueryWrite = jest.fn().mockResolvedValue(asResultHeader());
    const tx: TransactionExecutor = {
      queryRead: mockQueryRead,
      queryWrite: mockQueryWrite,
    };
    mockRunInTransaction.mockImplementation(async (work) => work(tx));

    mockQueryRead
      .mockResolvedValueOnce(
        asRows([
          {
            IN_ID: 101,
            Name: 'Bridge Submerged',
            Description: null,
            RecordedAt: '2026-12-22T04:30:00.000Z',
            TypeName: 'Flood',
            Level_Name: 'High',
            Level_No: 3,
            Color: '#DC2626',
            StatusID: 4,
            CurrentStatusName: 'In Progress',
            DI_ID: 10,
            DisasterName: 'Kelani River Flood',
            Longitude: 79.8612,
            Latitude: 6.9271,
          },
        ]),
      )
      .mockResolvedValueOnce(
        asRows([{ ST_ID: 6, StatusName: 'Resolved', StatusScope: 'Team', IsActive: 1 }]),
      )
      .mockResolvedValueOnce(
        asRows([
          {
            TA_ID: 5,
            AL_ID: 2,
            IN_ID: 101,
            AllocationStatus: 'Active',
            AllocatedTo: 42,
            CurrentStatusID: 5,
            CurrentStatusName: 'On Scene',
            OfficerAuthorityTypeId: null,
          },
          {
            TA_ID: 6,
            AL_ID: 3,
            IN_ID: 101,
            AllocationStatus: 'Released',
            AllocatedTo: 43,
            CurrentStatusID: 5,
            CurrentStatusName: 'On Scene',
            OfficerAuthorityTypeId: null,
          },
        ]),
      )
      .mockResolvedValueOnce(asRows([{ DI_ID: 10, DirectStatusName: 'Active' }]))
      .mockResolvedValueOnce(asRows([{ StatusName: 'Resolved' }]));

    const allowedClose = await request(app)
      .patch('/api/status/incidents/101/status')
      .set('Authorization', authHeader(42, 'Emergency_Team'))
      .send({ statusId: 6, notes: 'All active teams finished' });
    expect(allowedClose.status).toBe(200);
    expect(allowedClose.body.newStatus).toBe('Resolved');
  });

  it('includes a linked M01 report in civilian disaster details and still hides rejected reports', async () => {
    const linked = {
      DI_ID: 10, IN_ID: 101, IncidentName: 'River', RecordedBy: 33,
      StatusName: 'Incident Recorded', Level_Name: 'High', Color: null,
      RecordedAt: '2026-12-20T08:00:00.000Z',
    };
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows([{
        DI_ID: 10, DisasterName: 'Flood', DirectStatusName: null, DirectStatusId: null,
        EventCreatedAt: linked.RecordedAt, Level_No: 3, Longitude: null, Latitude: null,
      }]))
      .mockResolvedValueOnce(asRows([linked, { ...linked, IN_ID: 102, StatusName: 'Rejected' }]))
      .mockResolvedValueOnce(asRows([]));
    const res = await request(app).get('/api/status/disasters/10')
      .set('Authorization', authHeader(99, 'Civilian'));
    expect(res.status).toBe(200);
    expect(res.body.incidents.map((i: { incidentId: number }) => i.incidentId)).toEqual([101]);
  });

  it('scopes the incident, allocation and both history queries to the authenticated officer', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows([{
        IN_ID: 101, Name: 'Flood', StatusID: 14, CurrentStatusName: 'On Scene',
        RecordedAt: '2026-12-20T08:00:00.000Z', RecordedBy: 99, DI_ID: null,
        Level_No: 3, Longitude: null, Latitude: null,
      }]))
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([{
        ISH_ID: 9, StatusName: 'On Scene', StatusScope: 'Team', ChangedBy: 42,
        ChangedByName: 'Team A', EffectedAt: '2026-12-20T09:00:00.000Z',
      }]))
      .mockResolvedValueOnce(asRows([]));
    const res = await request(app).get('/api/status/incidents/101')
      .set('Authorization', authHeader(19, 'Government_Officer', 3));
    expect(res.status).toBe(200);
    expect(res.body.history).toMatchObject([{ historyId: 9, previousStatus: null }]);
    const calls = mockExecuteReadQuery.mock.calls;
    expect(calls[0][0]).toContain('own_ia.IN_ID = i.IN_ID AND own_ui.AuthorityTypeID = ?');
    expect(calls[0][1]).toEqual([101, 3]);
    expect(calls[1][0]).toContain('officer_ui.AuthorityTypeID = ?');
    expect(calls[1][1]).toEqual([101, 3]);
    expect(calls[2][0]).toContain('ist.IN_ID = ? AND ui.AuthorityTypeID = ?');
    expect(calls[2][1]).toEqual([101, 3]);
    expect(calls[3][0]).toContain('officer_ui.AuthorityTypeID = ? AND ui.AuthorityTypeID = ?');
    expect(calls[3][1]).toEqual([101, 3, 3]);
  });

  it('does not query history for an incident outside the officer allocation scope', async () => {
    mockExecuteReadQuery.mockResolvedValueOnce(asRows([]));
    const res = await request(app).get('/api/status/incidents/101')
      .set('Authorization', authHeader(19, 'Government_Officer', 8));
    expect(res.status).toBe(404);
    expect(mockExecuteReadQuery).toHaveBeenCalledTimes(1);
    expect(mockExecuteReadQuery.mock.calls[0][1]).toEqual([101, 8]);
  });

  it('reads M01 points as longitude/latitude and preserves the UTC report time', async () => {
    mockExecuteReadQuery.mockResolvedValueOnce(asRows([{
      IN_ID: 14, Name: 'Cyclone', StatusID: 1, CurrentStatusName: 'Incident Recorded',
      RecordedAt: '2026-12-30T19:28:37Z', Latitude: 6.06874, Longitude: 80.183746,
      DI_ID: null, DisasterName: null, Level_No: 3,
    }]));
    const res = await request(app).get('/api/status/incidents')
      .set('Authorization', authHeader(7, 'Administrator'));
    expect(res.status).toBe(200);
    expect(res.body.items[0]).toMatchObject({
      location: { latitude: 6.06874, longitude: 80.183746 },
      recordedAt: '2026-12-30T19:28:37Z',
    });
    const [sql] = mockExecuteReadQuery.mock.calls[0];
    expect(sql).toContain('ST_X(ST_SRID(i.Location, 0)) AS Longitude');
    expect(sql).toContain('ST_Y(ST_SRID(i.Location, 0)) AS Latitude');
    expect(sql).toContain("DATE_FORMAT(i.RecordedAt, '%Y-%m-%dT%H:%i:%sZ') AS RecordedAt");
  });

  it('uses the same coordinate and UTC convention on disaster overview rows', async () => {
    mockExecuteReadQuery.mockResolvedValueOnce(asRows([]));
    const res = await request(app).get('/api/status/disasters')
      .set('Authorization', authHeader(7, 'Administrator'));
    expect(res.status).toBe(200);
    const [sql] = mockExecuteReadQuery.mock.calls[0];
    expect(sql).toContain('ST_X(ST_SRID(d.Location, 0)) AS Longitude');
    expect(sql).toContain('ST_Y(ST_SRID(d.Location, 0)) AS Latitude');
    expect(sql).toContain("DATE_FORMAT(d.EventCreatedAt, '%Y-%m-%dT%H:%i:%sZ') AS EventCreatedAt");
  });

  it('applies the timeline authority rule to the incident list, including released assignments', async () => {
    mockExecuteReadQuery.mockResolvedValueOnce(asRows([]));
    const res = await request(app).get('/api/status/incidents?disasterId=5')
      .set('Authorization', authHeader(19, 'Government_Officer', 3));
    expect(res.status).toBe(200);
    const [sql, params] = mockExecuteReadQuery.mock.calls[0];
    expect(sql).toContain('own_ia.IN_ID = i.IN_ID AND own_ui.AuthorityTypeID = ?');
    expect(sql).not.toContain('own_ia.AllocationStatus');
    expect(params).toEqual([3, 5]);
  });

  it('rejects unscoped officer lists before reading any incident data', async () => {
    const res = await request(app).get('/api/status/incidents')
      .set('Authorization', authHeader(19, 'Government_Officer'));
    expect(res.status).toBe(403);
    expect(mockExecuteReadQuery).not.toHaveBeenCalled();
  });

  it('only offers linked timelines allocated to the officer authority', async () => {
    const linked = {
      DI_ID: 5, IN_ID: 8, IncidentName: 'Flood', StatusName: 'On Scene',
      RecordedAt: '2026-12-01T12:00:00Z', Level_Name: 'High', Color: null,
    };
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows([{
        DI_ID: 5, DisasterName: 'Storm', DirectStatusId: null, DirectStatusName: null,
        EventCreatedAt: linked.RecordedAt, Level_No: 3, Longitude: null, Latitude: null,
      }]))
      .mockResolvedValueOnce(asRows([
        { ...linked, CanViewTimeline: 1 },
        { ...linked, IN_ID: 12, CanViewTimeline: 0 },
      ]))
      .mockResolvedValueOnce(asRows([]));
    const res = await request(app).get('/api/status/disasters/5')
      .set('Authorization', authHeader(19, 'Government_Officer', 3));
    expect(res.status).toBe(200);
    expect(res.body.incidents).toMatchObject([{ incidentId: 8 }]);
    const [sql, params] = mockExecuteReadQuery.mock.calls[1];
    expect(sql).toContain('own_ui.AuthorityTypeID = ?');
    expect(params).toEqual([3, 5]);
  });

  const report = {
    IN_ID: 14, RecordedBy: 99, RecordedAt: '2026-12-30T19:28:37Z',
    Name: 'Cyclone', StatusID: 4, CurrentStatusName: 'Verified', DI_ID: 3,
    DisasterName: 'Wind', Level_No: 3, Longitude: null, Latitude: null,
  };

  it('returns only safe attachment metadata for the original civilian reporter', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows([report]))
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([
        { FileName: 'folder/scene.png', FileType: 'Image', MimeType: 'image/png',
          UploadStatus: 'Uploaded', FilePath: 'private' },
        { FileName: 'clip.MP4', FileType: 'Video', MimeType: null, UploadStatus: 'Failed' },
      ]));
    const res = await request(app).get('/api/status/incidents/14')
      .set('Authorization', authHeader(99, 'Civilian'));
    expect(res.status).toBe(200);
    expect(res.body.attachments).toEqual([
      { name: 'scene.png', type: 'Image', format: 'PNG', status: 'Uploaded' },
      { name: 'clip.MP4', type: 'Video', format: 'MP4', status: 'Failed' },
    ]);
    const [sql, params] = mockExecuteReadQuery.mock.calls[4];
    expect(sql).toContain('i.RecordedBy = ? AND a.UploadedBy = ? AND i.IsDeleted = 0');
    expect(sql).not.toContain('FilePath');
    expect(params).toEqual([14, 99, 99]);
    expect(mockExecuteWriteQuery).not.toHaveBeenCalled();
  });

  it('does not read other civilian attachments even for a public incident', async () => {
    mockExecuteReadQuery
      .mockResolvedValueOnce(asRows([report]))
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([]))
      .mockResolvedValueOnce(asRows([]));
    const res = await request(app).get('/api/status/incidents/14')
      .set('Authorization', authHeader(88, 'Civilian'));
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('attachments');
    expect(mockExecuteReadQuery).toHaveBeenCalledTimes(4);
  });
});
