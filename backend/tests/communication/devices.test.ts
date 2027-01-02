import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { executeDatabaseQuery } from '../../src/config/db';
import {
  CommunicationRepositoryError,
  type DeviceRow,
  deactivateUserDevice,
  mapDeviceRow,
  registerUserDevice,
} from '../../src/modules/communication/communication.repository';
import {
  DeviceNotFoundError,
  DeviceTokenAlreadyRegisteredError,
  InvalidDeviceError,
  validateDeviceInput,
} from '../../src/modules/communication/communication.validation';

jest.mock('../../src/config/db', () => ({
  ...jest.requireActual('../../src/config/db'),
  executeDatabaseQuery: jest.fn(),
}));

const mockExecuteDatabaseQuery = jest.mocked(executeDatabaseQuery);
const token = 'stage-11-test-device-token';

function createDbRow(values: Record<string, string | number | Date | null>): RowDataPacket {
  return {
    constructor: { name: 'RowDataPacket' },
    ...values,
  };
}

function createResultHeader(values: { affectedRows?: number; insertId?: number } = {}): ResultSetHeader {
  return {
    constructor: { name: 'ResultSetHeader' as const },
    affectedRows: 1,
    changedRows: 1,
    fieldCount: 0,
    info: '',
    insertId: 21,
    serverStatus: 0,
    warningStatus: 0,
    ...values,
  };
}

function deviceRow(
  overrides: Record<string, string | number | Date | null> = {},
): DeviceRow & RowDataPacket {
  return createDbRow({
    UD_ID: 21,
    U_ID: 7,
    DeviceToken: token,
    Platform: 'Web',
    IsActive: 1,
    CreatedAt: new Date('2026-01-01T10:00:00.000Z'),
    LastSeenAt: new Date('2026-01-01T10:05:00.000Z'),
    ...overrides,
  }) as DeviceRow & RowDataPacket;
}

describe('M08 device registration', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it.each(['Android', 'iOS', 'Web'] as const)('accepts the %s platform', (platform) => {
    expect(validateDeviceInput({ deviceToken: `token-${platform}`, platform })).toEqual({
      deviceToken: `token-${platform}`,
      platform,
    });
  });

  it('rejects unsupported platforms and empty or oversized tokens', () => {
    expect(() => validateDeviceInput({ deviceToken: token, platform: 'Desktop' })).toThrow(
      InvalidDeviceError,
    );
    expect(() => validateDeviceInput({ deviceToken: '  ', platform: 'Web' })).toThrow(
      InvalidDeviceError,
    );
    expect(() =>
      validateDeviceInput({ deviceToken: 'x'.repeat(513), platform: 'Web' }),
    ).toThrow(InvalidDeviceError);
  });

  it.each(['Android', 'iOS', 'Web'] as const)(
    'inserts a new %s device with both timestamps and omits the token from its DTO',
    async (platform) => {
      mockExecuteDatabaseQuery
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(createResultHeader({ insertId: 21 }))
        .mockResolvedValueOnce([deviceRow({ Platform: platform })]);

      const device = await registerUserDevice(7, token, platform);

      expect(device).toEqual({
        udId: 21,
        uId: 7,
        platform,
        isActive: true,
        createdAt: '2026-01-01T10:00:00.000Z',
        lastSeenAt: '2026-01-01T10:05:00.000Z',
      });
      expect(JSON.stringify(device)).not.toContain(token);
      expect(mockExecuteDatabaseQuery.mock.calls[1][0]).toContain(
        'CreatedAt, LastSeenAt) VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)',
      );
      expect(mockExecuteDatabaseQuery.mock.calls[1][1]).toEqual([7, token, platform]);
    },
  );

  it('reactivates an owned token without changing its stored platform or ownership', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([deviceRow({ Platform: 'Android', IsActive: 0 })])
      .mockResolvedValueOnce(createResultHeader())
      .mockResolvedValueOnce([deviceRow({ Platform: 'Android', IsActive: 1 })]);

    const device = await registerUserDevice(7, token, 'Web');

    expect(device.platform).toBe('Android');
    expect(device.isActive).toBe(true);
    expect(mockExecuteDatabaseQuery.mock.calls[1][0]).toBe(
      'UPDATE user_devices SET IsActive = 1, LastSeenAt = CURRENT_TIMESTAMP WHERE UD_ID = ? AND U_ID = ?',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[1][1]).toEqual([21, 7]);
  });

  it('recovers a same-user duplicate-token race by reactivating the winning row', async () => {
    const duplicateError = Object.assign(new Error('duplicate key'), { code: 'ER_DUP_ENTRY' });
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(duplicateError)
      .mockResolvedValueOnce([deviceRow({ IsActive: 0 })])
      .mockResolvedValueOnce(createResultHeader())
      .mockResolvedValueOnce([deviceRow()]);

    await expect(registerUserDevice(7, token, 'Web')).resolves.toMatchObject({
      udId: 21,
      uId: 7,
      isActive: true,
    });
    expect(mockExecuteDatabaseQuery.mock.calls[3][0]).toContain(
      'UPDATE user_devices SET IsActive = 1, LastSeenAt = CURRENT_TIMESTAMP',
    );
  });

  it('rejects a token already owned by another user without exposing it', async () => {
    mockExecuteDatabaseQuery.mockResolvedValueOnce([deviceRow({ U_ID: 8 })]);

    let caughtError: unknown;
    try {
      await registerUserDevice(7, token, 'Web');
    } catch (error) {
      caughtError = error;
    }
    expect(caughtError).toBeInstanceOf(DeviceTokenAlreadyRegisteredError);
    expect(String(caughtError)).not.toContain(token);
    expect(mockExecuteDatabaseQuery).toHaveBeenCalledTimes(1);
  });

  it('soft-deactivates a device and treats repeated deactivation as successful', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce(createResultHeader({ affectedRows: 0 }))
      .mockResolvedValueOnce([deviceRow({ IsActive: 0 })]);

    await expect(deactivateUserDevice(7, 21)).resolves.toBeUndefined();
    expect(mockExecuteDatabaseQuery.mock.calls[0][0]).toBe(
      'UPDATE user_devices SET IsActive = 0, LastSeenAt = CURRENT_TIMESTAMP WHERE UD_ID = ? AND U_ID = ?',
    );
    expect(mockExecuteDatabaseQuery.mock.calls[0][1]).toEqual([21, 7]);
    expect(mockExecuteDatabaseQuery.mock.calls[1][0]).toContain(
      'FROM user_devices WHERE UD_ID = ? AND U_ID = ?',
    );
  });

  it('rejects deactivation when the device is missing or owned by someone else', async () => {
    mockExecuteDatabaseQuery
      .mockResolvedValueOnce(createResultHeader({ affectedRows: 0 }))
      .mockResolvedValueOnce([]);

    await expect(deactivateUserDevice(7, 21)).rejects.toBeInstanceOf(DeviceNotFoundError);
  });

  it('does not expose a stored token when mapping a device row', () => {
    const device = mapDeviceRow(deviceRow());

    expect(device).not.toHaveProperty('deviceToken');
    expect(device).not.toHaveProperty('DeviceToken');
    expect(JSON.stringify(device)).not.toContain(token);
  });

  it('hides database details if device persistence fails', async () => {
    mockExecuteDatabaseQuery.mockRejectedValueOnce(new Error(`failure: ${token}`));

    let caughtError: unknown;
    try {
      await registerUserDevice(7, token, 'Web');
    } catch (error) {
      caughtError = error;
    }
    expect(caughtError).toBeInstanceOf(CommunicationRepositoryError);
    expect(String(caughtError)).not.toContain(token);
  });
});
