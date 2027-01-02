import type { RowDataPacket } from 'mysql2/promise';
import { executeDatabaseQuery } from '../../src/config/db';
import { listNotificationsForUser } from '../../src/modules/communication/communication.service';

jest.mock('../../src/config/db', () => ({
  ...jest.requireActual('../../src/config/db'),
  executeDatabaseQuery: jest.fn(),
}));

const mockExecuteDatabaseQuery = jest.mocked(executeDatabaseQuery);

function createDbRow(values: Record<string, string | number | Date | null>): RowDataPacket {
  return {
    constructor: { name: 'RowDataPacket' },
    ...values,
  };
}

function notificationRow(nfId: number): RowDataPacket {
  return createDbRow({
    NF_ID: nfId,
    CreatedBy: 7,
    CreatedAt: new Date('2026-01-01T10:00:00.000Z'),
    Message: `Notice ${nfId}`,
    Event: 'Announcement',
    AN_ID: null,
    DI_ID: null,
    IN_ID: null,
    AudienceTypes: 'All,Civilian',
  });
}

describe('M08 notification read and delivery gap', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('returns a paginated content-only response using read-only queries', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 7 })])
      .mockResolvedValueOnce([createDbRow({ UserType: 'Civilian' })])
      .mockResolvedValueOnce([notificationRow(10), notificationRow(11)]);

    const response = await listNotificationsForUser(7, { limit: '1', cursor: '9' });

    expect(response).toEqual({
      items: [
        {
          nfId: 10,
          createdBy: 7,
          createdAt: '2026-01-01T10:00:00.000Z',
          message: 'Notice 10',
          event: 'Announcement',
          anId: null,
          diId: null,
          inId: null,
          audiences: ['All', 'Civilian'],
        },
      ],
      pagination: { nextCursor: 10, hasMore: true },
    });

    const statements = mockExecuteDatabaseQuery.mock.calls.map(([sql]) => sql);
    expect(statements).toHaveLength(3);
    expect(statements.every((sql) => /^\s*SELECT\b/i.test(sql))).toBe(true);
    expect(statements.join(' ')).not.toMatch(
      /\b(notification_reads|ReadAt|IsRead|ReadStatus|DeliveryStatus|DeliveredAt|RetryCount)\b/i,
    );
    expect(Object.keys(response.items[0])).toEqual([
      'nfId',
      'createdBy',
      'createdAt',
      'message',
      'event',
      'anId',
      'diId',
      'inId',
      'audiences',
    ]);
  });
});
