import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { executeDatabaseQuery } from '../../src/config/db';
import {
  sendDisasterChatMessage,
  readDisasterChatHistory,
} from '../../src/modules/communication/communication.service';
import {
  ChatRoomClosedError,
  ChatRoomNotFoundError,
  ChatAccessDeniedError,
} from '../../src/modules/communication/communication.service';
import {
  CommunicationReferenceNotFoundError,
  InvalidChatHistoryQueryError,
  InvalidChatMessageError,
} from '../../src/modules/communication/communication.validation';
import { userCanAccessDisasterChat } from '../../src/modules/communication/communication.repository';

jest.mock('../../src/config/db', () => ({
  ...jest.requireActual('../../src/config/db'),
  executeDatabaseQuery: jest.fn(),
}));

const mockExecuteDatabaseQuery = jest.mocked(executeDatabaseQuery);
const emergencyTeamActor = { userId: 8, role: 'Emergency_Team' as const };

function createDbRow(values: Record<string, string | number | Date | null>): RowDataPacket {
  return {
    constructor: { name: 'RowDataPacket' },
    ...values,
  };
}

function createInsertResult(insertId = 71): ResultSetHeader {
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

function roomRow(endedAt: Date | null = null): RowDataPacket {
  return createDbRow({
    DCI_ID: 15,
    DI_ID: 27,
    StartedAt: new Date('2026-01-01T10:00:00.000Z'),
    EndedAt: endedAt,
  });
}

function messageRow(
  dcId: number,
  message: string,
  sentAt = new Date('2026-01-01T10:01:00.000Z'),
): RowDataPacket {
  return createDbRow({
    DC_ID: dcId,
    DCI_ID: 15,
    SentBy: 8,
    SentAt: sentAt,
    Message: message,
  });
}

function queueExistingSenderAndOpenRoom(): void {
  mockExecuteDatabaseQuery
    .mockResolvedValueOnce([createDbRow({ U_ID: 8 })])
    .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
    .mockResolvedValueOnce([createDbRow({ IN_ID: 91 })])
    .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
    .mockResolvedValueOnce([roomRow()]);
}

describe('M08 chat message send and history', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('inserts one trimmed message using bound values and maps the generated row', async () => {
    queueExistingSenderAndOpenRoom();
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce(createInsertResult())
      .mockResolvedValueOnce([messageRow(71, 'Emergency team is on the way.')]);

    await expect(
      sendDisasterChatMessage(27, emergencyTeamActor, '  Emergency team is on the way.  '),
    ).resolves.toEqual({
      dcId: 71,
      dciId: 15,
      sentBy: 8,
      sentAt: '2026-01-01T10:01:00.000Z',
      message: 'Emergency team is on the way.',
    });

    expect(mockExecuteDatabaseQuery.mock.calls[5][0]).toBe(
      'INSERT INTO disaster_chat (DCI_ID, SentBy, Message) VALUES (?, ?, ?)',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[5][1]).toEqual([
      15,
      8,
      'Emergency team is on the way.',
    ]);
    expect(mockExecuteDatabaseQuery.mock.calls[6][1]).toEqual([71]);
  });

  it('rejects whitespace-only messages before any database operation', async () => {
    await expect(sendDisasterChatMessage(27, emergencyTeamActor, ' \t \n ')).rejects.toBeInstanceOf(
      InvalidChatMessageError,
    );
    expect(mockExecuteDatabaseQuery).not.toHaveBeenCalled();
  });

  it('accepts a message at the documented maximum length', async () => {
    const message = 'x'.repeat(2000);
    queueExistingSenderAndOpenRoom();
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce(createInsertResult())
      .mockResolvedValueOnce([messageRow(71, message)]);

    await expect(sendDisasterChatMessage(27, emergencyTeamActor, message)).resolves.toMatchObject({ message });
    expect(mockExecuteDatabaseQuery.mock.calls[5][1]).toEqual([15, 8, message]);
  });

  it('rejects messages above the documented maximum before any database operation', async () => {
    await expect(sendDisasterChatMessage(27, emergencyTeamActor, 'x'.repeat(2001))).rejects.toBeInstanceOf(
      InvalidChatMessageError,
    );
    expect(mockExecuteDatabaseQuery).not.toHaveBeenCalled();
  });

  it('rejects non-string message content before any database operation', async () => {
    await expect(sendDisasterChatMessage(27, emergencyTeamActor, { text: 'not a string' })).rejects.toBeInstanceOf(
      InvalidChatMessageError,
    );
    expect(mockExecuteDatabaseQuery).not.toHaveBeenCalled();
  });

  it('rejects a missing sender before room creation or message insertion', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([]);

    await expect(
      sendDisasterChatMessage(27, { userId: 404, role: 'Emergency_Team' }, 'hello'),
    ).rejects.toBeInstanceOf(
      CommunicationReferenceNotFoundError,
    );
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(1);
    expect(mockExecuteDatabaseQuery.mock.calls.every(([sql]) => !sql.startsWith('INSERT'))).toBe(
      true,
    );
  });

  it('rejects a missing history reader before loading room messages', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([]);

    await expect(
      readDisasterChatHistory(27, { userId: 404, role: 'Emergency_Team' }),
    ).rejects.toBeInstanceOf(
      CommunicationReferenceNotFoundError,
    );
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(1);
  });

  it('rejects a missing disaster before creating a room or message', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 8 })])
      .mockResolvedValueOnce([]);

    await expect(sendDisasterChatMessage(404, emergencyTeamActor, 'hello')).rejects.toBeInstanceOf(
      CommunicationReferenceNotFoundError,
    );
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(2);
    expect(mockExecuteDatabaseQuery.mock.calls.every(([sql]) => !sql.startsWith('INSERT'))).toBe(
      true,
    );
  });

  it('creates the first room only after sender and message validation, then inserts the message', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 8 })])
      .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
      .mockResolvedValueOnce([createDbRow({ IN_ID: 91 })])
      .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(createInsertResult(15))
      .mockResolvedValueOnce([roomRow()])
      .mockResolvedValueOnce(createInsertResult(71))
      .mockResolvedValueOnce([messageRow(71, 'hello')]);

    await expect(sendDisasterChatMessage(27, emergencyTeamActor, 'hello')).resolves.toMatchObject({
      dcId: 71,
      dciId: 15,
      message: 'hello',
    });
    expect(mockExecuteDatabaseQuery.mock.calls[5][0]).toContain('INSERT INTO disaster_chat_info');
    expect(mockExecuteDatabaseQuery.mock.calls[7][0]).toBe(
      'INSERT INTO disaster_chat (DCI_ID, SentBy, Message) VALUES (?, ?, ?)',
    );
  });

  it('rejects messages for closed rooms without inserting a message', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 8 })])
      .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
      .mockResolvedValueOnce([createDbRow({ IN_ID: 91 })])
      .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
      .mockResolvedValueOnce([roomRow(new Date('2026-01-01T11:00:00.000Z'))]);

    await expect(sendDisasterChatMessage(27, emergencyTeamActor, 'hello')).rejects.toBeInstanceOf(
      ChatRoomClosedError,
    );
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(5);
    expect(mockExecuteDatabaseQuery.mock.calls.every(([sql]) => !sql.startsWith('INSERT'))).toBe(
      true,
    );
  });

  it('returns history in database order and uses the next primary-key cursor', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 8 })])
      .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
      .mockResolvedValueOnce([createDbRow({ IN_ID: 91 })])
      .mockResolvedValueOnce([roomRow()])
      .mockResolvedValueOnce([
        messageRow(11, 'first', new Date('2026-01-01T10:01:00.000Z')),
        messageRow(12, 'second', new Date('2026-01-01T10:01:00.000Z')),
        messageRow(13, 'third', new Date('2026-01-01T10:03:00.000Z')),
      ]);

    await expect(readDisasterChatHistory(27, emergencyTeamActor, { limit: '2' })).resolves.toEqual({
      items: [
        {
          dcId: 11,
          dciId: 15,
          sentBy: 8,
          sentAt: '2026-01-01T10:01:00.000Z',
          message: 'first',
        },
        {
          dcId: 12,
          dciId: 15,
          sentBy: 8,
          sentAt: '2026-01-01T10:01:00.000Z',
          message: 'second',
        },
      ],
      pagination: { nextCursor: 12, hasMore: true },
    });
    expect(mockExecuteDatabaseQuery.mock.calls[4][0]).toContain(
      'ORDER BY SentAt ASC, DC_ID ASC LIMIT ?',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[4][1]).toEqual([15, 0, 3]);
  });

  it('uses the cursor and avoids duplicate messages on the next history page', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 8 })])
      .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
      .mockResolvedValueOnce([createDbRow({ IN_ID: 91 })])
      .mockResolvedValueOnce([roomRow()])
      .mockResolvedValueOnce([messageRow(13, 'third', new Date('2026-01-01T10:03:00.000Z'))]);

    await expect(
      readDisasterChatHistory(27, emergencyTeamActor, { limit: '2', cursor: '12' }),
    ).resolves.toMatchObject({
      items: [{ dcId: 13, message: 'third' }],
      pagination: { nextCursor: null, hasMore: false },
    });
    expect(mockExecuteDatabaseQuery.mock.calls[4][1]).toEqual([15, 12, 3]);
  });

  it('returns 404 history when the room has not been started', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 8 })])
      .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
      .mockResolvedValueOnce([createDbRow({ IN_ID: 91 })])
      .mockResolvedValueOnce([]);

    await expect(readDisasterChatHistory(27, emergencyTeamActor)).rejects.toBeInstanceOf(ChatRoomNotFoundError);
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(4);
  });

  it.each([
    ['zero limit', { limit: '0' }],
    ['non-numeric limit', { limit: 'many' }],
    ['limit above maximum', { limit: '101' }],
    ['invalid cursor', { cursor: '-1' }],
  ])('rejects %s before querying history', async (_name, query) => {
    await expect(readDisasterChatHistory(27, emergencyTeamActor, query)).rejects.toBeInstanceOf(
      InvalidChatHistoryQueryError,
    );
    expect(mockExecuteDatabaseQuery).not.toHaveBeenCalled();
  });

  it('denies a user without a role-appropriate disaster assignment before creating a room', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ U_ID: 8 })])
      .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
      .mockResolvedValueOnce([]);

    await expect(
      sendDisasterChatMessage(27, emergencyTeamActor, 'hello'),
    ).rejects.toBeInstanceOf(ChatAccessDeniedError);
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(3);
    expect(mockExecuteDatabaseQuery.mock.calls.every(([sql]) => !sql.startsWith('INSERT'))).toBe(
      true,
    );
  });

  it.each([
    ['Civilian', 'i.RecordedBy = ?', [27, 8]],
    ['Government_Officer', 'assigned_user.AuthorityTypeID = actor.AuthorityTypeID', [8, 27]],
    ['Emergency_Team', 'team.AllocatedTo = ?', [27, 8]],
  ] as const)('uses the existing %s ownership/assignment boundary for chat access', async (
    role,
    rule,
    values,
  ) => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([createDbRow({ IN_ID: 91 })]);

    await expect(userCanAccessDisasterChat(8, role, 27)).resolves.toBe(true);

    expect(mockExecuteDatabaseQuery.mock.calls[0][0]).toContain(rule);
    expect(mockExecuteDatabaseQuery.mock.calls[0][1]).toEqual(values);
  });

  it('grants administrators disaster chat access without a redundant assignment lookup', async () => {
    await expect(userCanAccessDisasterChat(8, 'Administrator', 27)).resolves.toBe(true);
    expect(mockExecuteDatabaseQuery).not.toHaveBeenCalled();
  });
});
