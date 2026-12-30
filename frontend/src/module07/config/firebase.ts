import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { FirebaseError, getApp, getApps, initializeApp } from 'firebase/app';

import { initializeAuth, getAuth, browserLocalPersistence } from 'firebase/auth';

// Issue: Firebase 13.5.1 React Native persistence export was missing from public declarations.
// The runtime export remains required, so this suppression documents the declaration mismatch.
/*
// @ts-expect-error Firebase 13.5.1 React Native export is missing from public TypeScript declarations.
import { getReactNativePersistence } from 'firebase/auth';
*/
// Issue: The fixed import retains the runtime export while documenting why the TypeScript mismatch exists.
// @ts-expect-error Firebase 13.5.1 React Native export is missing from public TypeScript declarations.
import { getReactNativePersistence } from 'firebase/auth';

// Firebase project configuration
export const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

// Check required configuration
const missingConfig = Object.entries(firebaseConfig)
  .filter(([, value]) => !value)
  .map(([key]) => key);

if (missingConfig.length > 0) {
  throw new Error(`Missing Firebase configuration: ${missingConfig.join(', ')}`);
}

// Initialize Firebase only once
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize authentication with platform-specific persistence
function initializeFirebaseAuth() {
  try {
    if (Platform.OS === 'web') {
      return initializeAuth(app, {
        persistence: browserLocalPersistence,
      });
    }

    return initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch (error) {
    // Support Expo Fast Refresh without initializing Auth twice
    if (error instanceof FirebaseError && error.code === 'auth/already-initialized') {
      return getAuth(app);
    }

    throw error;
  }
}

export const auth = initializeFirebaseAuth();
export default app;
