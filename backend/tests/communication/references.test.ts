import type { RowDataPacket } from 'mysql2/promise';
import { executeDatabaseQuery } from '../../src/config/db';
import {
  announcementExists,
  chatRoomExists,
  disasterExists,
  incidentExists,
  notificationExists,
  userExists,
} from '../../src/modules/communication/communication.repository';
import {
  CommunicationReferenceNotFoundError,
  InvalidReferenceIdError,
  parsePositiveId,
  requireExistingReference,
} from '../../src/modules/communication/communication.validation';

jest.mock('../../src/config/db', () => ({
  ...jest.requireActual('../../src/config/db'),
  executeDatabaseQuery: jest.fn(),
}));

const mockExecuteDatabaseQuery = jest.mocked(executeDatabaseQuery);

function createReferenceRow(values: Record<string, number>): RowDataPacket {
  return {
    constructor: { name: 'RowDataPacket' },
    ...values,
  };
}

describe('M08 reference validation', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    ['numeric string', '42', 42],
    ['positive number', 42, 42],
    ['largest safe positive integer', Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  ])('parses a valid %s', (_description, value, expected) => {
    expect(parsePositiveId(value)).toBe(expected);
  });

  it.each([
    '',
    '0',
    '-1',
    '1.5',
    ' 42',
    '42 ',
    'not-an-id',
    '9007199254740992',
    0,
    -1,
    1.5,
    Number.MAX_SAFE_INTEGER + 1,
    null,
    undefined,
    {},
  ])('rejects invalid ID %p', (value) => {
    expect(() => parsePositiveId(value)).toThrow(InvalidReferenceIdError);
  });

  it('checks only the documented parent key columns with bound ID values', async () => {
    const checks = [
      {
        lookup: userExists,
        sql: 'SELECT U_ID FROM users WHERE U_ID = ? LIMIT 1',
      },
      {
        lookup: disasterExists,
        sql: 'SELECT DI_ID FROM disasters WHERE DI_ID = ? LIMIT 1',
      },
      {
        lookup: incidentExists,
        sql: 'SELECT IN_ID FROM incidents WHERE IN_ID = ? LIMIT 1',
      },
      {
        lookup: announcementExists,
        sql: 'SELECT AN_ID FROM announcement WHERE AN_ID = ? LIMIT 1',
      },
      {
        lookup: notificationExists,
        sql: 'SELECT NF_ID FROM notifications WHERE NF_ID = ? LIMIT 1',
      },
      {
        lookup: chatRoomExists,
        sql: 'SELECT DCI_ID FROM disaster_chat_info WHERE DCI_ID = ? LIMIT 1',
      },
    ];

    for (const check of checks) {
      mockExecuteDatabaseQuery.mockResolvedValueOnce([createReferenceRow({ id: 42 })]);
      await expect(check.lookup('42')).resolves.toBe(true);
      expect(mockExecuteDatabaseQuery).toHaveBeenLastCalledWith(check.sql, [42]);
    }
  });

  it('rejects every missing parent using read-only primary-key lookups', async () => {
    const checks = [
      {
        lookup: userExists,
        sql: 'SELECT U_ID FROM users WHERE U_ID = ? LIMIT 1',
      },
      {
        lookup: disasterExists,
        sql: 'SELECT DI_ID FROM disasters WHERE DI_ID = ? LIMIT 1',
      },
      {
        lookup: incidentExists,
        sql: 'SELECT IN_ID FROM incidents WHERE IN_ID = ? LIMIT 1',
      },
      {
        lookup: announcementExists,
        sql: 'SELECT AN_ID FROM announcement WHERE AN_ID = ? LIMIT 1',
      },
      {
        lookup: notificationExists,
        sql: 'SELECT NF_ID FROM notifications WHERE NF_ID = ? LIMIT 1',
      },
      {
        lookup: chatRoomExists,
        sql: 'SELECT DCI_ID FROM disaster_chat_info WHERE DCI_ID = ? LIMIT 1',
      },
    ];

    for (const check of checks) {
      mockExecuteDatabaseQuery.mockResolvedValueOnce([]);
      await expect(requireExistingReference('73', check.lookup)).rejects.toBeInstanceOf(
        CommunicationReferenceNotFoundError,
      );
      expect(mockExecuteDatabaseQuery).toHaveBeenLastCalledWith(check.sql, [73]);
    }

    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(checks.length);
  });

  it('returns a validated ID when the referenced parent exists', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([createReferenceRow({ U_ID: 73 })]);

    await expect(requireExistingReference('73', userExists)).resolves.toBe(73);
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledWith(
      'SELECT U_ID FROM users WHERE U_ID = ? LIMIT 1',
      [73],
    );
  });

  it('does not query the database when the reference ID is malformed', async () => {
    await expect(requireExistingReference('0', userExists)).rejects.toBeInstanceOf(
      InvalidReferenceIdError,
    );
    expect(mockExecuteDatabaseQuery).not.toHaveBeenCalled();
  });
});
