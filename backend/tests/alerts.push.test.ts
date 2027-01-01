// Tests what is sent to Firebase (FR-AN-07). Nothing is really sent.

import { beforeEach, expect, it, jest } from '@jest/globals';
import { env } from '../src/config/env';
import { sendPush } from '../src/modules/emergency-alerts/push.service';

const mockSend = jest.fn<(message: unknown) => Promise<string>>();
const mockApps: unknown[] = []; // Empty means Firebase is not connected yet

jest.mock('firebase-admin/app', () => ({
  cert: (key: unknown): unknown => key,
  getApps: (): unknown[] => mockApps,
  initializeApp: (options: unknown): number => mockApps.push(options),
}));
jest.mock('firebase-admin/messaging', () => ({
  getMessaging: (): unknown => ({ send: (message: unknown) => mockSend(message) }),
}));

beforeEach(() => {
  mockSend.mockReset().mockResolvedValue('sent');
  mockApps.length = 0;
});

it('explains what is wrong when the key is missing', async () => {
  const device = { token: 'abc', platform: 'Web' as const };

  env.FIREBASE_KEY_FILE = '';
  await expect(sendPush(device, 'Flood.')).rejects.toThrow('key is not set up');
  env.FIREBASE_KEY_FILE = 'no-such-file.json';
  await expect(sendPush(device, 'Flood.')).rejects.toThrow('key file was not found');
  expect(mockSend).not.toHaveBeenCalled();
});

it('sends the alert text to a browser and to a phone', async () => {
  mockApps.push('connected');
  const title = 'DMEAS emergency alert';

  await sendPush({ token: 'abc', platform: 'Web' }, 'Flood.');
  await sendPush({ token: 'xyz', platform: 'Android' }, 'Flood.');

  expect(mockSend.mock.calls[0][0]).toMatchObject({
    token: 'abc',
    data: { title, body: 'Flood.' },
  });
  expect(mockSend.mock.calls[1][0]).toMatchObject({
    token: 'xyz',
    notification: { title, body: 'Flood.' },
  });
});
