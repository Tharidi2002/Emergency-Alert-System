import type { PoolConnection } from 'mysql2/promise';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { pool } from '../../src/config/db';
import {
  findLocationConsent,
  findEmergencyLocations,
  findResponseTeamLocations,
  saveLocationConsent,
} from '../../src/modules/module05/location/location.repository';

jest.mock('../../src/config/db', () => ({
  pool: {
    query: jest.fn(),
    getConnection: jest.fn(),
  },
}));

const mockedQuery = jest.mocked(pool.query);
const mockedGetConnection = jest.mocked(pool.getConnection);

describe('location repository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('reads the latest registered location rather than an older history row', async () => {
    mockedQuery.mockResolvedValue([
      [{ consentGranted: 1, latitude: 7.2906, longitude: 80.6337, source: 'Manual' }],
      [],
    ] as never);

    await expect(findLocationConsent(42)).resolves.toMatchObject({
      latitude: 7.2906,
      longitude: 80.6337,
      source: 'Manual',
    });

    expect(mockedQuery).toHaveBeenCalledWith(
      expect.stringContaining('ORDER BY latest.RecordedAt DESC, latest.LC_ID DESC'),
      [42],
    );
  });

  it('stores a manually selected location as the newest location record', async () => {
    const execute = jest.fn() as jest.Mock;
    const resolve = execute.mockResolvedValue as unknown as (value: unknown) => void;
    resolve([{ affectedRows: 1 }]);
    const connection = {
      beginTransaction: jest.fn(),
      commit: jest.fn(),
      rollback: jest.fn(),
      release: jest.fn(),
      execute,
    } as unknown as PoolConnection;
    mockedGetConnection.mockResolvedValue(connection);

    await saveLocationConsent(42, {
      consentGranted: true,
      latitude: 7.2906,
      longitude: 80.6337,
      source: 'Manual',
    });

    expect(execute).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO user_location'),
      [42, 80.6337, 7.2906, null, 'Manual'],
    );
    expect(connection.commit).toHaveBeenCalledTimes(1);
  });

  it('returns only enabled response teams for the officer authority with freshness data', async () => {
    mockedQuery.mockResolvedValue([
      [{ teamId: 8, teamUsername: 'responder-8', latitude: 6.9271, longitude: 79.8612, isOutdated: 1 }],
      [],
    ] as never);

    await expect(findResponseTeamLocations(3)).resolves.toHaveLength(1);

    expect(mockedQuery).toHaveBeenCalledWith(
      expect.stringContaining("responder_info.UserType = 'Emergency_Team'"),
      [3],
    );
    expect(mockedQuery).toHaveBeenCalledWith(
      expect.stringContaining('latest_consent.ConsentGranted = 1'),
      [3],
    );
  });

  it('returns latest emergency markers and available evacuation routes', async () => {
    mockedQuery
      .mockResolvedValueOnce([
        [{ markerId: 4, disasterId: 9, name: 'Central Shelter', type: 'Shelter', latitude: 6.9271, longitude: 79.8612 }],
        [],
      ] as never)
      .mockResolvedValueOnce([
        [{ routeId: 5, disasterId: 9, name: 'North evacuation route', routeGeometry: '{"type":"LineString","coordinates":[[79.86,6.92],[79.87,6.93]]}' }],
        [],
      ] as never);

    const result = await findEmergencyLocations(9);

    expect(result.markers).toHaveLength(1);
    expect(result.markers[0]?.name).toBe('Central Shelter');
    expect(result.routes[0]?.coordinates).toEqual([
      { longitude: 79.86, latitude: 6.92 },
      { longitude: 79.87, latitude: 6.93 },
    ]);
    expect(mockedQuery).toHaveBeenNthCalledWith(1, expect.stringContaining('disaster_link.DI_ID = ?'), [9]);
    expect(mockedQuery).toHaveBeenNthCalledWith(2, expect.stringContaining('routes.is_aval = 1'), [9]);
  });

  it('stores a manual location even when GPS tracking consent is denied', async () => {
    const execute = jest.fn() as jest.Mock;
    const resolve = execute.mockResolvedValue as unknown as (value: unknown) => void;
    resolve([{ affectedRows: 1 }]);
    const connection = {
      beginTransaction: jest.fn(),
      commit: jest.fn(),
      rollback: jest.fn(),
      release: jest.fn(),
      execute,
    } as unknown as PoolConnection;
    mockedGetConnection.mockResolvedValue(connection);

    await saveLocationConsent(42, {
      consentGranted: false,
      latitude: 7.2906,
      longitude: 80.6337,
      source: 'Manual',
    });

    expect(execute).toHaveBeenCalledTimes(2);
    expect(execute).toHaveBeenNthCalledWith(2, expect.stringContaining('INSERT INTO user_location'), [
      42,
      80.6337,
      7.2906,
      null,
      'Manual',
    ]);
  });
});
