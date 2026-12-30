// Tests that a photo is sent in the right form from a phone and from a browser (FR-DR-04).

import type { InternalAxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';
import { apiClient } from '../src/module07/services/api';
import { uploadEvidence } from '../src/services/incidentApi';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn() }));

const photo = { uri: 'file:///photo.jpg', mimeType: 'image/jpeg', fileName: 'my photo.jpg' };

// Uploads the photo, and returns what would be sent to the backend.
async function getSentRequest(system: 'android' | 'web'): Promise<InternalAxiosRequestConfig> {
  jest.replaceProperty(Platform, 'OS', system);
  const adapter = jest.fn(async (config: InternalAxiosRequestConfig) => ({
    data: {},
    status: 201,
    statusText: '',
    headers: {},
    config,
  }));
  jest.replaceProperty(apiClient.defaults, 'adapter', adapter);

  await uploadEvidence(5, photo);
  return adapter.mock.calls[0][0];
}

afterEach(() => jest.restoreAllMocks());

it('sends the address of the file on a phone, not text about it', async () => {
  const request = await getSentRequest('android');

  expect(request.data).toEqual({ uri: 'file:///photo.jpg' });
  expect(request.headers.get('Content-Type')).toBe('image/jpeg');
  expect(request.headers.get('X-File-Name')).toBe('my%20photo.jpg');
});

it('sends the file itself in a browser', async () => {
  const file = new Blob(['photo']);
  jest.spyOn(global, 'fetch').mockResolvedValue({ blob: async () => file } as unknown as Response);

  const request = await getSentRequest('web');
  expect(request.data).toBe(file);
});
