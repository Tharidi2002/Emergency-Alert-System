import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import {
  runDatabaseTransaction,
  withDatabaseTransaction,
} from '../../src/config/db';
import { insertNotificationWithAudiences } from '../../src/modules/communication/communication.repository';
import { CommunicationRepositoryError } from '../../src/modules/communication/communication.repository';

jest.mock('../../src/config/db', () => ({
  ...jest.requireActual('../../src/config/db'),
  executeDatabaseQuery: jest.fn(),
  withDatabaseTransaction: jest.fn(),
}));

const mockWithDatabaseTransaction = jest.mocked(withDatabaseTransaction);
const mockConnection = {
  beginTransaction: jest.fn(),
  commit: jest.fn(),
  rollback: jest.fn(),
  release: jest.fn(),
  execute: jest.fn(),
};

function createInsertResult(insertId: number): ResultSetHeader {
  return {
    constructor: { name: 'ResultSetHeader' },
    affectedRows: 1,
    changedRows: 0,
    fieldCount: 0,
    info: '',
    insertId,
    serverStatus: 0,
    warningStatus: 0,
  };
}

function notificationRow(): RowDataPacket {
  return {
    constructor: { name: 'RowDataPacket' },
    NF_ID: 82,
    CreatedBy: 7,
    CreatedAt: new Date('2026-01-01T10:00:00.000Z'),
    Message: 'Emergency information',
    Event: 'Chat_Message',
    AN_ID: null,
    DI_ID: null,
    IN_ID: null,
  };
}

describe('M08 notification transaction repository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockConnection.beginTransaction.mockResolvedValue(undefined);
    mockConnection.commit.mockResolvedValue(undefined);
    mockConnection.rollback.mockResolvedValue(undefined);
    mockConnection.release.mockReturnValue(undefined);

    mockWithDatabaseTransaction.mockImplementation((operation) =>
      runDatabaseTransaction(
        async () => mockConnection as unknown as PoolConnection,
        operation,
      ),
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('inserts the notification and selected audience inside one transaction', async () => {
    mockConnection.execute
      .mockResolvedValueOnce([createInsertResult(82), []])
      .mockResolvedValueOnce([createInsertResult(0), []])
      .mockResolvedValueOnce([[notificationRow()], []]);

    await expect(
      insertNotificationWithAudiences({
        createdBy: 7,
        message: 'Emergency information',
        event: 'Chat_Message',
        anId: null,
        diId: null,
        inId: null,
        audiences: ['Administrator'],
      }),
    ).resolves.toEqual({
      nfId: 82,
      createdBy: 7,
      createdAt: '2026-01-01T10:00:00.000Z',
      message: 'Emergency information',
      event: 'Chat_Message',
      anId: null,
      diId: null,
      inId: null,
      audiences: ['Administrator'],
    });

    expect(mockConnection.execute.mock.calls.map(([sql]) => sql)).toEqual([
      'INSERT INTO notifications (CreatedBy, Message, Event, AN_ID, DI_ID, IN_ID) VALUES (?, ?, ?, ?, ?, ?)',
      'INSERT INTO notification_user_types (NF_ID, UserType) VALUES (?, ?)',
      'SELECT NF_ID, CreatedBy, CreatedAt, Message, Event, AN_ID, DI_ID, IN_ID FROM notifications WHERE NF_ID = ? LIMIT 1',
    ]);
    expect(mockConnection.execute.mock.calls[0][1]).toEqual([
      7,
      'Emergency information',
      'Chat_Message',
      null,
      null,
      null,
    ]);
    expect(mockConnection.execute.mock.calls[1][1]).toEqual([82, 'Administrator']);
    expect(mockConnection.beginTransaction).toHaveBeenCalledTimes(1);
    expect(mockConnection.commit).toHaveBeenCalledTimes(1);
    expect(mockConnection.rollback).not.toHaveBeenCalled();
    expect(mockConnection.release).toHaveBeenCalledTimes(1);
  });

  it('rolls back the notification if an audience row cannot be inserted', async () => {
    mockConnection.execute
      .mockResolvedValueOnce([createInsertResult(82), []])
      .mockRejectedValueOnce(new Error('database details must not escape'));

    await expect(
      insertNotificationWithAudiences({
        createdBy: 7,
        message: 'Emergency information',
        event: 'Announcement',
        anId: 41,
        diId: null,
        inId: null,
        audiences: ['Administrator'],
      }),
    ).rejects.toBeInstanceOf(CommunicationRepositoryError);

    expect(mockConnection.commit).not.toHaveBeenCalled();
    expect(mockConnection.rollback).toHaveBeenCalledTimes(1);
    expect(mockConnection.release).toHaveBeenCalledTimes(1);
    expect(mockConnection.execute).toHaveBeenCalledTimes(2);
  });
});
