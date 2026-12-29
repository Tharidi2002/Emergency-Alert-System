import type { RowDataPacket } from 'mysql2/promise';
import { executeDatabaseQuery } from '../src/config/db';
import {
  CommunicationRepositoryError,
  findNotificationUserRole,
  findNotificationsForAudience,
} from '../src/modules/communication/communication.repository';

jest.mock('../src/config/db', () => ({
  ...jest.requireActual('../src/config/db'),
  executeDatabaseQuery: jest.fn(),
}));

const mockExecuteDatabaseQuery = jest.mocked(executeDatabaseQuery);

function createDbRow(values: Record<string, string | number | Date | null>): RowDataPacket {
  return { constructor: { name: 'RowDataPacket' }, ...values };
}

function notificationRow(
  nfId: number,
  audienceTypes = 'All,Civilian',
): RowDataPacket {
  return createDbRow({
    NF_ID: nfId,
    CreatedBy: 7,
    CreatedAt: new Date('2026-01-01T10:00:00.000Z'),
    Message: `Notification ${nfId}`,
    Event: 'Announcement',
    AN_ID: null,
    DI_ID: null,
    IN_ID: null,
    AudienceTypes: audienceTypes,
  });
}

describe('M08 notification audience repository', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('loads the existing user_info role without treating All as a user role', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([createDbRow({ UserType: 'Civilian' })]);

    await expect(findNotificationUserRole(7)).resolves.toBe('Civilian');
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledWith(
      'SELECT UserType FROM user_info WHERE U_ID = ? LIMIT 1',
      [7],
    );
  });

  it('returns no role when the user has no user_info row', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([]);

    await expect(findNotificationUserRole(7)).resolves.toBeNull();
  });

  it('rejects an unknown or invalid user_info role safely', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([createDbRow({ UserType: 'All' })]);

    await expect(findNotificationUserRole(7)).rejects.toBeInstanceOf(
      CommunicationRepositoryError,
    );
  });

  it('filters by exact role plus All and groups duplicate audience matches once', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([
      notificationRow(10, 'All,Civilian,All'),
    ]);

    await expect(findNotificationsForAudience('Civilian', 5, 6)).resolves.toEqual([
      {
        nfId: 10,
        createdBy: 7,
        createdAt: '2026-01-01T10:00:00.000Z',
        message: 'Notification 10',
        event: 'Announcement',
        anId: null,
        diId: null,
        inId: null,
        audiences: ['All', 'Civilian'],
      },
    ]);

    const [sql, values] = mockExecuteDatabaseQuery.mock.calls[0];
    expect(sql).toContain("audience.UserType = 'All' OR (? IS NOT NULL AND audience.UserType = ?)");
    expect(sql).toContain('GROUP_CONCAT(DISTINCT audience.UserType');
    expect(sql).toContain('ORDER BY n.CreatedAt ASC, n.NF_ID ASC LIMIT ?');
    expect(values).toEqual(['Civilian', 'Civilian', 5, 6]);
  });

  it('uses only Administrator and All for an administrator identity', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([notificationRow(10, 'All,Administrator')]);

    await findNotificationsForAudience('Administrator', 0, 10);

    expect(mockExecuteDatabaseQuery.mock.calls[0][1]).toEqual([
      'Administrator',
      'Administrator',
      0,
      10,
    ]);
  });

  it('returns only All-targeted notifications when a user has no role row', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([notificationRow(10, 'All')]);

    await findNotificationsForAudience(null, 0, 10);

    expect(mockExecuteDatabaseQuery.mock.calls[0][1]).toEqual([null, null, 0, 10]);
  });

  it('rejects unknown audience values returned by the database', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([notificationRow(10, 'Unexpected_Role')]);

    await expect(findNotificationsForAudience('Civilian', 0, 10)).rejects.toBeInstanceOf(
      CommunicationRepositoryError,
    );
  });
});
