import type { ExecuteValues } from 'mysql2';
import {
  executeDatabaseQuery,
  executeParameterizedQuery,
  runDatabaseTransaction,
  type TransactionConnection,
} from '../../src/config/db';
import {
  CommunicationRepositoryError,
  mapAnnouncementReadRow,
  mapAnnouncementRow,
  mapChatMessageRow,
  mapChatRoomRow,
  mapDeviceRow,
  mapNotificationRow,
  queryCommunicationDatabase,
} from '../../src/modules/communication/communication.repository';
import {
  devicePlatforms,
  notificationAudiences,
  notificationEvents,
} from '../../src/modules/communication/communication.types';

jest.mock('../../src/config/db', () => ({
  ...jest.requireActual('../../src/config/db'),
  executeDatabaseQuery: jest.fn(),
}));

const mockExecuteDatabaseQuery = jest.mocked(executeDatabaseQuery);

describe('M08 database foundation', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('passes query values separately from the SQL statement', async () => {
    const execute = jest.fn(async (_sql: string, values: ExecuteValues[]) => values.length);

    const result = await executeParameterizedQuery(
      execute,
      'SELECT U_ID FROM users WHERE U_ID = ?',
      [17],
    );

    expect(result).toBe(1);
    expect(execute).toHaveBeenCalledWith('SELECT U_ID FROM users WHERE U_ID = ?', [17]);
  });

  it('maps database query failures to a safe M08 repository error', async () => {
    mockExecuteDatabaseQuery.mockRejectedValue(new Error('sensitive SQL driver detail'));

    await expect(
      queryCommunicationDatabase('SELECT DCI_ID FROM disaster_chat_info WHERE DI_ID = ?', [23]),
    ).rejects.toMatchObject({
      name: 'CommunicationRepositoryError',
      message: 'Communication data operation failed.',
      statusCode: 500,
      code: 'COMMUNICATION_DATA_ACCESS_FAILED',
    });
  });

  it('passes query text and parameter values separately to the shared DB helper', async () => {
    const sql = 'SELECT U_ID FROM users WHERE U_ID = ?';
    const values = [31];
    mockExecuteDatabaseQuery.mockResolvedValueOnce([]);

    await queryCommunicationDatabase(sql, values);

    expect(mockExecuteDatabaseQuery).toHaveBeenCalledWith(sql, values);
  });

  it('commits successful transaction work and always releases the connection', async () => {
    const calls: string[] = [];
    const connection: TransactionConnection = {
      beginTransaction: async () => {
        calls.push('begin');
      },
      commit: async () => {
        calls.push('commit');
      },
      rollback: async () => {
        calls.push('rollback');
      },
      release: () => {
        calls.push('release');
      },
    };

    const result = await runDatabaseTransaction(
      async () => connection,
      async () => {
        calls.push('work');
        return 'completed';
      },
    );

    expect(result).toBe('completed');
    expect(calls).toEqual(['begin', 'work', 'commit', 'release']);
  });

  it('rolls back failed transaction work and preserves the original error', async () => {
    const calls: string[] = [];
    const operationError = new Error('test operation failed');
    const connection: TransactionConnection = {
      beginTransaction: async () => {
        calls.push('begin');
      },
      commit: async () => {
        calls.push('commit');
      },
      rollback: async () => {
        calls.push('rollback');
      },
      release: () => {
        calls.push('release');
      },
    };

    await expect(
      runDatabaseTransaction(
        async () => connection,
        async () => {
          calls.push('work');
          throw operationError;
        },
      ),
    ).rejects.toBe(operationError);

    expect(calls).toEqual(['begin', 'work', 'rollback', 'release']);
  });

  it('rolls back after a failed commit and releases the connection', async () => {
    const calls: string[] = [];
    const commitError = new Error('test commit failed');
    const connection: TransactionConnection = {
      beginTransaction: async () => {
        calls.push('begin');
      },
      commit: async () => {
        calls.push('commit');
        throw commitError;
      },
      rollback: async () => {
        calls.push('rollback');
      },
      release: () => {
        calls.push('release');
      },
    };

    await expect(
      runDatabaseTransaction(
        async () => connection,
        async () => 'completed',
      ),
    ).rejects.toBe(commitError);
    expect(calls).toEqual(['begin', 'commit', 'rollback', 'release']);
  });

  it('surfaces rollback failure together with the original transaction failure', async () => {
    const operationError = new Error('test operation failed');
    const rollbackError = new Error('test rollback failed');
    const connection: TransactionConnection = {
      beginTransaction: jest.fn().mockResolvedValue(undefined),
      commit: jest.fn().mockResolvedValue(undefined),
      rollback: jest.fn().mockRejectedValue(rollbackError),
      release: jest.fn(),
    };

    await expect(
      runDatabaseTransaction(
        async () => connection,
        async () => {
          throw operationError;
        },
      ),
    ).rejects.toEqual(
      new AggregateError(
        [operationError, rollbackError],
        'Database transaction failed and rollback could not complete.',
      ),
    );
    expect(connection.release).toHaveBeenCalledTimes(1);
  });

  it('does not run transaction work when acquiring a connection fails', async () => {
    const acquisitionError = new Error('connection acquisition failed');
    const operation = jest.fn();

    await expect(
      runDatabaseTransaction(async () => {
        throw acquisitionError;
      }, operation),
    ).rejects.toBe(acquisitionError);
    expect(operation).not.toHaveBeenCalled();
  });

  it('maps database rows to public DTOs without returning device tokens', () => {
    expect(
      mapChatRoomRow({
        DCI_ID: '3',
        DI_ID: '8',
        StartedAt: new Date('2026-01-01T10:00:00.000Z'),
        EndedAt: null,
      }),
    ).toEqual({
      dciId: 3,
      diId: 8,
      startedAt: '2026-01-01T10:00:00.000Z',
      endedAt: null,
    });

    expect(
      mapChatMessageRow({
        DC_ID: 10,
        DCI_ID: 3,
        SentBy: 22,
        SentAt: new Date('2026-01-01T10:01:00.000Z'),
        Message: 'Test message',
      }),
    ).toEqual({
      dcId: 10,
      dciId: 3,
      sentBy: 22,
      sentAt: '2026-01-01T10:01:00.000Z',
      message: 'Test message',
    });

    expect(
      mapAnnouncementRow({
        AN_ID: '4',
        CreatedBy: '22',
        CreatedAt: new Date('2026-01-01T10:02:00.000Z'),
        Title: null,
        Message: 'Announcement',
        IsActive: 1,
        ExpiresAt: null,
      }),
    ).toMatchObject({ anId: 4, createdBy: 22, isActive: true, expiresAt: null });

    expect(
      mapAnnouncementReadRow({
        AN_ID: 4,
        U_ID: 22,
        ReadAt: new Date('2026-01-01T10:02:30.000Z'),
      }),
    ).toEqual({ anId: 4, uId: 22, readAt: '2026-01-01T10:02:30.000Z' });

    expect(
      mapNotificationRow(
        {
          NF_ID: 5,
          CreatedBy: 22,
          CreatedAt: new Date('2026-01-01T10:03:00.000Z'),
          Message: 'Notification',
          Event: 'Announcement',
          AN_ID: 4,
          DI_ID: null,
          IN_ID: null,
        },
        ['All'],
      ),
    ).toMatchObject({ nfId: 5, anId: 4, audiences: ['All'] });

    const device = mapDeviceRow({
      UD_ID: 6,
      U_ID: 22,
      DeviceToken: 'must-not-be-returned',
      Platform: 'Web',
      IsActive: 1,
      CreatedAt: new Date('2026-01-01T10:04:00.000Z'),
      LastSeenAt: new Date('2026-01-01T10:05:00.000Z'),
    });

    expect(device).not.toHaveProperty('deviceToken');
    expect(device).not.toHaveProperty('DeviceToken');
    expect(device).toMatchObject({ udId: 6, uId: 22, platform: 'Web', isActive: true });
  });

  it('normalizes MySQL DATETIME strings to ISO date-time strings', () => {
    expect(
      mapChatRoomRow({
        DCI_ID: 3,
        DI_ID: 8,
        StartedAt: '2026-01-01 10:00:00',
        EndedAt: null,
      }).startedAt,
    ).toBe('2026-01-01T10:00:00');
  });

  it('rejects bigint identifiers that cannot be represented safely as JavaScript numbers', () => {
    expect(() =>
      mapChatRoomRow({
        DCI_ID: '9007199254740993',
        DI_ID: '8',
        StartedAt: '2026-01-01T10:00:00.000Z',
        EndedAt: null,
      }),
    ).toThrow(CommunicationRepositoryError);
  });

  it('keeps M08 enum values aligned with the documented database contract', () => {
    expect(notificationEvents).toEqual([
      'Disaster_Alert',
      'Incident_Alert',
      'Safe_Route_Update',
      'Route_Update',
      'Nearby_Location_Update',
      'Announcement',
      'Team_Assignment',
      'Chat_Message',
    ]);
    expect(notificationAudiences).toEqual([
      'Administrator',
      'Civilian',
      'Government_Officer',
      'Emergency_Team',
      'All',
    ]);
    expect(devicePlatforms).toEqual(['Android', 'iOS', 'Web']);
  });
});
