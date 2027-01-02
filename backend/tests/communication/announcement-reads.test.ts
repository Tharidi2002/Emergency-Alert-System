import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { executeDatabaseQuery } from '../../src/config/db';
import {
  countUnreadAnnouncements,
  markAnnouncementRead,
} from '../../src/modules/communication/communication.service';
import {
  AnnouncementNotFoundError,
  AnnouncementUnavailableError,
  CommunicationReferenceNotFoundError,
} from '../../src/modules/communication/communication.validation';

jest.mock('../../src/config/db', () => ({
  ...jest.requireActual('../../src/config/db'),
  executeDatabaseQuery: jest.fn(),
}));

const mockExecuteDatabaseQuery = jest.mocked(executeDatabaseQuery);

function createDbRow(values: Record<string, string | number | boolean | Date | null>): RowDataPacket {
  return { constructor: { name: 'RowDataPacket' }, ...values };
}

function createInsertResult(affectedRows = 1): ResultSetHeader {
  return {
    constructor: { name: 'ResultSetHeader' },
    affectedRows,
    changedRows: 0,
    fieldCount: 0,
    info: '',
    insertId: 0,
    serverStatus: 0,
    warningStatus: 0,
  };
}

function announcementReadRow(userId = 7): RowDataPacket {
  return createDbRow({
    AN_ID: 41,
    U_ID: userId,
    ReadAt: new Date('2026-01-01T10:00:00.000Z'),
  });
}

function activeAnnouncementRow(
  overrides: Record<string, string | number | boolean | Date | null> = {},
): RowDataPacket {
  return createDbRow({
    AN_ID: 41,
    IsActive: 1,
    IsUnexpired: 1,
    ...overrides,
  });
}

describe('M08 announcement read receipts', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('creates a first receipt and lets the database generate ReadAt', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([activeAnnouncementRow()])
      .mockResolvedValueOnce(createInsertResult())
      .mockResolvedValueOnce([announcementReadRow()]);

    await expect(markAnnouncementRead(7, 41)).resolves.toEqual({
      anId: 41,
      uId: 7,
      readAt: '2026-01-01T10:00:00.000Z',
    });

    expect(mockExecuteDatabaseQuery.mock.calls[3][0]).toBe(
      'INSERT INTO announcement_reads (AN_ID, U_ID) SELECT AN_ID, ? FROM announcement WHERE AN_ID = ? AND IsActive = 1 AND (ExpiresAt IS NULL OR ExpiresAt > CURRENT_TIMESTAMP)',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[3][1]).toEqual([7, 41]);
  });

  it('returns an existing receipt on repeat without inserting again', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce([announcementReadRow()]);

    await expect(markAnnouncementRead(7, 41)).resolves.toMatchObject({
      anId: 41,
      uId: 7,
    });
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(2);
  });

  it('keeps read receipts independent for different users', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce([announcementReadRow(7)])
      .mockResolvedValueOnce([createDbRow({ U_ID: 8 })])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([activeAnnouncementRow()])
      .mockResolvedValueOnce(createInsertResult())
      .mockResolvedValueOnce([announcementReadRow(8)]);

    await expect(markAnnouncementRead(7, 41)).resolves.toMatchObject({ uId: 7 });
    await expect(markAnnouncementRead(8, 41)).resolves.toMatchObject({ uId: 8 });

    expect(mockExecuteDatabaseQuery.mock.calls[5][1]).toEqual([8, 41]);
  });

  it('treats a concurrent composite-key duplicate as an idempotent read', async () => {
    const duplicateKeyError = Object.assign(new Error('duplicate key'), { code: 'ER_DUP_ENTRY' });
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([activeAnnouncementRow()])
      .mockRejectedValueOnce(duplicateKeyError)
      .mockResolvedValueOnce([announcementReadRow()]);

    await expect(markAnnouncementRead(7, 41)).resolves.toMatchObject({
      anId: 41,
      uId: 7,
    });
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(5);
  });

  it('rejects a missing reader before checking or writing the receipt', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([]);

    await expect(markAnnouncementRead(999, 41)).rejects.toBeInstanceOf(
      CommunicationReferenceNotFoundError,
    );
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(1);
  });

  it('returns not found for a missing announcement', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    await expect(markAnnouncementRead(7, 404)).rejects.toBeInstanceOf(AnnouncementNotFoundError);
  });

  it.each([
    ['inactive', { IsActive: 0, IsUnexpired: 1 }],
    ['expired', { IsActive: 1, IsUnexpired: 0 }],
  ])('does not create a receipt for an %s announcement', async (_state, values) => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([activeAnnouncementRow(values)]);

    await expect(markAnnouncementRead(7, 41)).rejects.toBeInstanceOf(
      AnnouncementUnavailableError,
    );
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(3);
  });

  it('rejects if the announcement expires between validation and the guarded insert', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([activeAnnouncementRow()])
      .mockResolvedValueOnce(createInsertResult(0))
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([activeAnnouncementRow({ IsUnexpired: 0 })]);

    await expect(markAnnouncementRead(7, 41)).rejects.toBeInstanceOf(
      AnnouncementUnavailableError,
    );
    expect(mockExecuteDatabaseQuery.mock.calls[3][0]).toContain('INSERT INTO announcement_reads');
  });

  it('counts only active, unexpired announcements without this user receipt', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce([createDbRow({ UnreadCount: '2' })]);

    await expect(countUnreadAnnouncements(7)).resolves.toBe(2);

    expect(mockExecuteDatabaseQuery.mock.calls[1][0]).toContain(
      'a.IsActive = 1 AND (a.ExpiresAt IS NULL OR a.ExpiresAt > CURRENT_TIMESTAMP)',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[1][0]).toContain(
      'NOT EXISTS (SELECT 1 FROM announcement_reads ar WHERE ar.AN_ID = a.AN_ID AND ar.U_ID = ?)',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[1][1]).toEqual([7]);
  });

  it('rejects an unsafe unread count from the database', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce([createDbRow({ UnreadCount: '9007199254740992' })]);

    await expect(countUnreadAnnouncements(7)).rejects.toThrow(
      'Communication data operation failed.',
    );
  });
});
