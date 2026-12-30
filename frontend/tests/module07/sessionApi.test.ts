import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearStoredSession, getStoredSession, saveSession } from '../../src/module07/services/api';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  multiSet: jest.fn(),
  multiRemove: jest.fn(),
}));

const mockedStorage = jest.mocked(AsyncStorage);

describe('frontend session storage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('persists the access token and session together', async () => {
    const session = {
      accessToken: 'access-token',
      mustResetPassword: false,
      user: { userId: 1, username: 'jane', role: 'Civilian' as const, authorityTypeId: null },
    };

    await saveSession(session);

    expect(mockedStorage.multiSet).toHaveBeenCalledWith([
      ['@dmeas/access-token', 'access-token'],
      ['@dmeas/session', JSON.stringify(session)],
    ]);
  });

  it('restores a valid session and clears it on logout', async () => {
    const session = {
      accessToken: 'access-token',
      mustResetPassword: false,
      user: { userId: 1, username: 'jane', role: 'Civilian' as const, authorityTypeId: null },
    };
    mockedStorage.getItem.mockResolvedValue(JSON.stringify(session));

    await expect(getStoredSession()).resolves.toEqual(session);
    await clearStoredSession();
    expect(mockedStorage.multiRemove).toHaveBeenCalledWith(['@dmeas/access-token', '@dmeas/session']);
  });

  it('clears malformed persisted session shapes', async () => {
    // Issue: JSON parsing alone accepted malformed objects as UserSession.
    // This test verifies that the runtime shape guard clears and rejects them.
    mockedStorage.getItem.mockResolvedValue(JSON.stringify({ accessToken: 'only-a-token' }));

    await expect(getStoredSession()).resolves.toBeNull();
    expect(mockedStorage.multiRemove).toHaveBeenCalledWith(['@dmeas/access-token', '@dmeas/session']);
  });
});
