// Sends one alert to one device with Firebase Cloud Messaging (FR-AN-07).

import { readFileSync } from 'fs';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging, type Message } from 'firebase-admin/messaging';
import { env } from '../../config/env';

const TITLE = 'DMEAS emergency alert';

// One device of a civilian, saved by Module 7 at login.
export interface Device {
  token: string;
  platform: 'Android' | 'iOS' | 'Web';
}

// Connects to Firebase the first time a push is sent.
// The key is secret. It stays in a file outside the project, and .env has only its path.
function connect(): void {
  if (getApps().length > 0) return;
  if (!env.FIREBASE_KEY_FILE) {
    throw new Error('The Firebase key is not set up on the server.');
  }
  let key: string;
  try {
    key = readFileSync(env.FIREBASE_KEY_FILE, 'utf8');
  } catch {
    throw new Error('The Firebase key file was not found on the server.');
  }
  initializeApp({ credential: cert(JSON.parse(key)) });
}

function buildMessage({ token, platform }: Device, text: string): Message {
  // In a browser, firebase-messaging-sw.js shows the message, so it gets only the data.
  if (platform === 'Web') {
    return {
      token,
      data: { title: TITLE, body: text },
      webpush: { headers: { Urgency: 'high' } },
    };
  }
  return {
    token,
    notification: { title: TITLE, body: text },
    android: { priority: 'high' },
  };
}

// Throws an error if it fails. delivery.service.ts then saves the reason.
export async function sendPush(device: Device, text: string): Promise<void> {
  connect();
  await getMessaging().send(buildMessage(device, text));
}
