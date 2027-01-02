import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { executeDatabaseQuery } from '../../src/config/db';
import {
  createAnnouncement,
  deactivateAnnouncement,
  listActiveAnnouncements,
} from '../../src/modules/communication/communication.service';
import {
  AnnouncementNotFoundError,
  InvalidAnnouncementError,
} from '../../src/modules/communication/communication.validation';
import { CommunicationReferenceNotFoundError } from '../../src/modules/communication/communication.validation';

jest.mock('../../src/config/db', () => ({
  ...jest.requireActual('../../src/config/db'),
  executeDatabaseQuery: jest.fn(),
}));

const mockExecuteDatabaseQuery = jest.mocked(executeDatabaseQuery);

function createDbRow(values: Record<string, string | number | Date | null>): RowDataPacket {
  return { constructor: { name: 'RowDataPacket' }, ...values };
}

function createInsertResult(insertId = 41): ResultSetHeader {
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

function announcementRow(
  anId: number,
  overrides: Partial<Record<string, string | number | Date | null>> = {},
): RowDataPacket {
  return createDbRow({
    AN_ID: anId,
    CreatedBy: 7,
    CreatedAt: new Date('2026-01-01T10:00:00.000Z'),
    Title: 'Emergency update',
    Message: 'Teams are responding.',
    IsActive: 1,
    ExpiresAt: null,
    ...overrides,
  });
}

describe('M08 emergency announcements', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('creates a global announcement with a verified creator and only existing columns', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce(createInsertResult())
      .mockResolvedValueOnce([announcementRow(41)]);

    await expect(
      createAnnouncement(7, {
        title: '  Emergency update ',
        message: ' Teams are responding. ',
        createdBy: 999,
      }),
    ).resolves.toEqual({
      anId: 41,
      createdBy: 7,
      createdAt: '2026-01-01T10:00:00.000Z',
      title: 'Emergency update',
      message: 'Teams are responding.',
      isActive: true,
      expiresAt: null,
    });

    expect(mockExecuteDatabaseQuery.mock.calls[1][0]).toBe(
      'INSERT INTO announcement (CreatedBy, Title, Message, IsActive, ExpiresAt) VALUES (?, ?, ?, 1, ?)',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[1][1]).toEqual([
      7,
      'Emergency update',
      'Teams are responding.',
      null,
    ]);
    expect(mockExecuteDatabaseQuery.mock.calls[2][1]).toEqual([41]);
  });

  it('stores a whitespace-only optional title as null and binds a future expiry', async () => {
    const expiresAt = '2099-01-01T10:00:00.000Z';
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce(createInsertResult())
      .mockResolvedValueOnce([
        announcementRow(41, {
          Title: null,
          Message: 'Update',
          ExpiresAt: new Date(expiresAt),
        }),
      ]);

    await expect(
      createAnnouncement(7, { title: '   ', message: 'Update', expiresAt }),
    ).resolves.toMatchObject({ title: null, message: 'Update', isActive: true });

    expect(mockExecuteDatabaseQuery.mock.calls[1][1]).toEqual([
      7,
      null,
      'Update',
      new Date(expiresAt),
    ]);
  });

  it('accepts a title at the 150-character schema limit', async () => {
    const title = 'T'.repeat(150);
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce(createInsertResult())
      .mockResolvedValueOnce([announcementRow(41, { Title: title })]);

    await expect(
      createAnnouncement(7, { title, message: 'Update' }),
    ).resolves.toMatchObject({ title });
    expect(mockExecuteDatabaseQuery.mock.calls[1][1]?.[1]).toBe(title);
  });

  it.each([
    ['title longer than the schema limit', { title: 'T'.repeat(151), message: 'Update' }],
    ['empty message', { message: '   ' }],
    ['non-string message', { message: 22 }],
    ['non-string title', { title: 22, message: 'Update' }],
    ['invalid expiry', { message: 'Update', expiresAt: 'tomorrow' }],
    ['past expiry', { message: 'Update', expiresAt: '2000-01-01T00:00:00.000Z' }],
    ['non-string expiry', { message: 'Update', expiresAt: 123 }],
  ])('rejects %s before attempting an insert', async (_case, input) => {
    await expect(createAnnouncement(7, input)).rejects.toBeInstanceOf(InvalidAnnouncementError);
    expect(mockExecuteDatabaseQuery).not.toHaveBeenCalled();
  });

  it('rejects a missing creator before attempting an insert', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([]);

    await expect(createAnnouncement(404, { message: 'Update' })).rejects.toBeInstanceOf(
      CommunicationReferenceNotFoundError,
    );
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(1);
    expect(mockExecuteDatabaseQuery.mock.calls.every(([sql]) => !sql.startsWith('INSERT'))).toBe(
      true,
    );
  });

  it('lists only active, unexpired global announcements in cursor order', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([
      announcementRow(11),
      announcementRow(12),
      announcementRow(13),
    ]);

    await expect(listActiveAnnouncements({ limit: '2' })).resolves.toEqual({
      items: [
        {
          anId: 11,
          createdBy: 7,
          createdAt: '2026-01-01T10:00:00.000Z',
          title: 'Emergency update',
          message: 'Teams are responding.',
          isActive: true,
          expiresAt: null,
        },
        {
          anId: 12,
          createdBy: 7,
          createdAt: '2026-01-01T10:00:00.000Z',
          title: 'Emergency update',
          message: 'Teams are responding.',
          isActive: true,
          expiresAt: null,
        },
      ],
      pagination: { nextCursor: 12, hasMore: true },
    });
    expect(mockExecuteDatabaseQuery.mock.calls[0][0]).toContain(
      'WHERE IsActive = 1 AND (ExpiresAt IS NULL OR ExpiresAt > CURRENT_TIMESTAMP)',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[0][0]).toContain('ORDER BY AN_ID ASC LIMIT ?');
    expect(mockExecuteDatabaseQuery.mock.calls[0][1]).toEqual([0, 3]);
  });

  it('deactivates an existing announcement by changing only IsActive', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce({
        constructor: { name: 'ResultSetHeader' },
        affectedRows: 1,
      } as ResultSetHeader);
    await expect(deactivateAnnouncement(7, 41)).resolves.toBeUndefined();
    expect(mockExecuteDatabaseQuery.mock.calls[1][0]).toBe(
      'UPDATE announcement SET IsActive = 0 WHERE AN_ID = ? AND IsActive = 1',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[1][1]).toEqual([41]);
  });

  it('makes repeat deactivation idempotent without updating other columns', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce({
        constructor: { name: 'ResultSetHeader' },
        affectedRows: 0,
      } as ResultSetHeader)
      .mockResolvedValueOnce([createDbRow({ AN_ID: 41 })]);

    await expect(deactivateAnnouncement(7, 41)).resolves.toBeUndefined();
    // The follow-up lookup confirms the row exists even though it was already inactive.
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(3);
    expect(mockExecuteDatabaseQuery.mock.calls[1][0]).toBe(
      'UPDATE announcement SET IsActive = 0 WHERE AN_ID = ? AND IsActive = 1',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[2][0]).toBe(
      'SELECT AN_ID FROM announcement WHERE AN_ID = ? LIMIT 1',
    );
  });

  it('returns not found when deactivating an announcement that does not exist', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce({
        constructor: { name: 'ResultSetHeader' },
        affectedRows: 0,
      } as ResultSetHeader)
      .mockResolvedValueOnce([]);

    await expect(deactivateAnnouncement(7, 404)).rejects.toBeInstanceOf(
      AnnouncementNotFoundError,
    );
  });

  it('validates history pagination before querying the database', async () => {
    await expect(listActiveAnnouncements({ limit: '101' })).rejects.toBeInstanceOf(
      InvalidAnnouncementError,
    );
    await expect(listActiveAnnouncements({ cursor: '-1' })).rejects.toBeInstanceOf(
      InvalidAnnouncementError,
    );
    expect(mockExecuteDatabaseQuery).not.toHaveBeenCalled();
  });
});
