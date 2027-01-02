import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { executeDatabaseQuery } from '../../src/config/db';
import {
  closeChatRoom,
  CommunicationRepositoryError,
  findChatRoomByDisasterId,
  getOrCreateChatRoomForFirstMessage,
} from '../../src/modules/communication/communication.repository';
import {
  ChatRoomClosedError,
  requireOpenChatRoom,
} from '../../src/modules/communication/communication.service';
import { CommunicationReferenceNotFoundError } from '../../src/modules/communication/communication.validation';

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

function createResultHeader(): ResultSetHeader {
  return {
    constructor: { name: 'ResultSetHeader' },
    affectedRows: 1,
    changedRows: 1,
    fieldCount: 0,
    info: '',
    insertId: 1,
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

describe('M08 disaster chat room lifecycle', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('finds a room by disaster without writing to the database', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([roomRow()]);

    await expect(findChatRoomByDisasterId(27)).resolves.toEqual({
      dciId: 15,
      diId: 27,
      startedAt: '2026-01-01T10:00:00.000Z',
      endedAt: null,
    });
    expect(mockExecuteDatabaseQuery.mock.calls[0][0]).toContain(
      'FROM disaster_chat_info WHERE DI_ID = ?',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[0][1]).toEqual([27]);
  });

  it('rejects room creation when the referenced disaster does not exist', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([]);

    await expect(getOrCreateChatRoomForFirstMessage(27)).rejects.toBeInstanceOf(
      CommunicationReferenceNotFoundError,
    );
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(1);
  });

  it('reuses an existing room instead of inserting a duplicate', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
      .mockResolvedValueOnce([roomRow()]);

    await expect(getOrCreateChatRoomForFirstMessage(27)).resolves.toMatchObject({
      dciId: 15,
      diId: 27,
      endedAt: null,
    });
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(2);
  });

  it('creates a room for the first message flow and reads back the generated row', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(createResultHeader())
      .mockResolvedValueOnce([roomRow()]);

    await expect(getOrCreateChatRoomForFirstMessage(27)).resolves.toMatchObject({
      dciId: 15,
      diId: 27,
      endedAt: null,
    });
    expect(mockExecuteDatabaseQuery.mock.calls[2][0]).toBe(
      'INSERT INTO disaster_chat_info (DI_ID, StartedAt, EndedAt) VALUES (?, CURRENT_TIMESTAMP, NULL)',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[2][1]).toEqual([27]);
  });

  it('re-reads and reuses the room if a concurrent request wins the unique DI_ID insert', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('Duplicate DI_ID'))
      .mockResolvedValueOnce([roomRow()]);

    await expect(getOrCreateChatRoomForFirstMessage(27)).resolves.toMatchObject({
      dciId: 15,
      diId: 27,
    });
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(4);
  });

  it('surfaces an insert error when no concurrent room appeared', async () => {
    const insertError = new CommunicationRepositoryError();
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([createDbRow({ DI_ID: 27 })])
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(insertError)
      .mockResolvedValueOnce([]);

    await expect(getOrCreateChatRoomForFirstMessage(27)).rejects.toBeInstanceOf(
      CommunicationRepositoryError,
    );
  });

  it('closes an open room by setting EndedAt and preserves the room row', async () => {
    const closedAt = new Date('2026-01-01T11:00:00.000Z');
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([roomRow()])
      .mockResolvedValueOnce(createResultHeader())
      .mockResolvedValueOnce([roomRow(closedAt)]);

    await expect(closeChatRoom(15)).resolves.toMatchObject({
      dciId: 15,
      endedAt: '2026-01-01T11:00:00.000Z',
    });
    expect(mockExecuteDatabaseQuery.mock.calls[1][0]).toBe(
      'UPDATE disaster_chat_info SET EndedAt = CURRENT_TIMESTAMP WHERE DCI_ID = ? AND EndedAt IS NULL',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[1][1]).toEqual([15]);
  });

  it('does not update a room that is already closed', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([roomRow(new Date('2026-01-01T11:00:00.000Z'))]);

    await expect(closeChatRoom(15)).resolves.toMatchObject({
      dciId: 15,
      endedAt: '2026-01-01T11:00:00.000Z',
    });
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(1);
  });

  it('keeps a closed room readable so its history remains available', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([roomRow(new Date('2026-01-01T11:00:00.000Z'))]);

    await expect(findChatRoomByDisasterId(27)).resolves.toMatchObject({
      dciId: 15,
      diId: 27,
      endedAt: '2026-01-01T11:00:00.000Z',
    });
  });

  it('returns a not-found error when asked to close a missing room', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([]);

    await expect(closeChatRoom(15)).rejects.toBeInstanceOf(CommunicationReferenceNotFoundError);
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(1);
  });

  it('allows messages only in open rooms', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([roomRow()]);

    await expect(requireOpenChatRoom(15)).resolves.toMatchObject({ dciId: 15, endedAt: null });
  });

  it('rejects use of a closed room for a new message', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([roomRow(new Date('2026-01-01T11:00:00.000Z'))]);

    await expect(requireOpenChatRoom(15)).rejects.toBeInstanceOf(ChatRoomClosedError);
  });
});
