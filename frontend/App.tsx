import './global.css';

import React, { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import axios from 'axios';
import { StatusBar } from 'expo-status-bar';

import LoginScreen from './src/screens/LoginScreen';
import RegisterCustomerScreen, { RegisterCustomerData } from './src/screens/RegisterCustomerScreen';
import PasswordResetScreen from './src/screens/PasswordResetScreen';
import LocationConsentScreen from './src/screens/LocationConsentScreen';
import CivilianDashboardScreen from './src/screens/CivilianDashboardScreen';
import TeamDashboardScreen from './src/screens/TeamDashboardScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import DeleteAccountScreen from './src/screens/DeleteAccountScreen';
import {
  clearStoredSession,
  confirmAccountDeletion,
  getLocationConsent,
  getNotifications,
  getOwnProfile,
  getStoredSession,
  loginUser,
  registerCivilian,
  requestAccountDeletion,
  resetPassword,
  saveLocationConsent,
  saveSession,
  updateOwnProfile,
  type NotificationItem,
  type PersonalProfile,
  type UserSession,
} from './src/services/api';
import { registerForEmergencyNotifications } from './src/services/notifications';

type Screen = 'login' | 'register' | 'dashboard' | 'password-reset' | 'location' | 'profile' | 'delete-account';

export default function App(): React.JSX.Element {
  const [currentScreen, setCurrentScreen] = useState<Screen>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [session, setSession] = useState<UserSession | null>(null);
  const [profile, setProfile] = useState<PersonalProfile | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    void restoreSession();
    // The callback is intentionally defined in the component so it can update the app session state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const restoreSession = async () => {
    const stored = await getStoredSession();
    if (!stored) return;
    setSession(stored);
    if (stored.mustResetPassword && stored.user.role !== 'Civilian') {
      setCurrentScreen('password-reset');
      return;
    }
    await continueAfterLogin(stored);
  };

  const continueAfterLogin = async (activeSession: UserSession) => {
    setSession(activeSession);
    setError('');
    try {
      const consent = await getLocationConsent();
      if (!consent) {
        setCurrentScreen('location');
        return;
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not check location preferences.'));
    }
    await openDashboard();
  };

  const openDashboard = async () => {
    setCurrentScreen('dashboard');
    try {
      const [loadedProfile, loadedNotifications] = await Promise.all([
        getOwnProfile(),
        getNotifications(),
      ]);
      setProfile(loadedProfile);
      setNotifications(loadedNotifications);
      void registerForEmergencyNotifications().catch(() => undefined);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Some dashboard information could not be loaded.'));
    }
  };

  const handleLogin = async (username: string, password: string): Promise<void> => {
    setError('');
    setLoading(true);
    try {
      const result = await loginUser(username, password);
      await saveSession(result);
      setSession(result);
      if (result.mustResetPassword && result.user.role !== 'Civilian') {
        setCurrentScreen('password-reset');
      } else {
        await continueAfterLogin(result);
      }
    } catch (loginError) {
      setError(getErrorMessage(loginError, 'Unable to sign in.'));
    } finally {
      setLoading(false);
    }
  };

  // Customer registration handler
  const handleCustomerRegister = async (customer: RegisterCustomerData): Promise<void> => {
    setError('');
    setLoading(true);

    try {
      const response = await registerCivilian({
        ...customer,
        middleName: customer.middleName || null,
      });

      Alert.alert('Registration successful', response.message, [
        {
          text: 'Go to Sign In',
          onPress: () => {
            setError('');
            setCurrentScreen('login');
          },
        },
      ], { cancelable: false });
    } catch (registrationError) {
      setError(getErrorMessage(registrationError, 'Registration failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (currentPassword: string, newPassword: string): Promise<void> => {
    setLoading(true);
    try {
      await resetPassword(currentPassword, newPassword);
      const updated = session ? { ...session, mustResetPassword: false } : null;
      if (updated) await saveSession(updated);
      if (updated) await continueAfterLogin(updated);
    } catch (resetError) {
      setError(getErrorMessage(resetError, 'Password reset failed.'));
    } finally {
      setLoading(false);
    }
  };

  const handleLocationComplete = async (
    consentGranted: boolean,
    location?: { latitude: number; longitude: number; accuracyMeters?: number; source: 'GPS' | 'Manual' },
  ): Promise<void> => {
    setLoading(true);
    try {
      await saveLocationConsent({ consentGranted, ...location });
      await openDashboard();
    } catch (locationError) {
      setError(getErrorMessage(locationError, 'Could not save your location preference.'));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = () => {
    setError('');
    setCurrentScreen('delete-account');
  };

  const requestDeletionConfirmation = async (): Promise<{ confirmationToken: string }> => {
    return requestAccountDeletion();
  };

  const completeDeletion = async (confirmationToken: string): Promise<void> => {
    await confirmAccountDeletion(confirmationToken);
    await clearStoredSession();
    setSession(null);
    setProfile(null);
    setCurrentScreen('login');
    Alert.alert('Account deactivated', 'Your account has been deactivated.');
  };

  const handleLogout = async () => {
    await clearStoredSession();
    setSession(null);
    setProfile(null);
    setCurrentScreen('login');
  };

  if (currentScreen === 'password-reset') {
    return <PasswordResetScreen onSubmit={handlePasswordReset} loading={loading} error={error} />;
  }

  if (currentScreen === 'location' && session) {
    return <LocationConsentScreen onComplete={handleLocationComplete} loading={loading} error={error} />;
  }

  if (currentScreen === 'profile' && profile) {
    return (
      <ProfileScreen
        profile={profile}
        loading={loading}
        error={error}
        onBack={() => setCurrentScreen('dashboard')}
        onDelete={handleDelete}
        onSave={async (data) => {
          setLoading(true);
          try {
            setProfile(await updateOwnProfile(data));
            setCurrentScreen('dashboard');
          } catch (profileError) {
            setError(getErrorMessage(profileError, 'Profile update failed.'));
          } finally {
            setLoading(false);
          }
        }}
      />
    );
  }

  if (currentScreen === 'delete-account') {
    return (
      <DeleteAccountScreen
        onCancel={() => setCurrentScreen('dashboard')}
        onRequestConfirmation={requestDeletionConfirmation}
        onConfirm={completeDeletion}
      />
    );
  }

  if (currentScreen === 'dashboard' && session) {
    if (session.user.role !== 'Civilian') {
      return (
        <TeamDashboardScreen
          session={session}
          notifications={notifications}
          onLocation={() => setCurrentScreen('location')}
          onLogout={() => void handleLogout()}
        />
      );
    }
    return (
      <CivilianDashboardScreen
        session={session}
        profile={profile}
        notifications={notifications}
        onProfile={() => setCurrentScreen('profile')}
        onLocation={() => setCurrentScreen('location')}
        onDelete={handleDelete}
        onLogout={() => void handleLogout()}
      />
    );
  }

  return (
    <>
      {currentScreen === 'login' ? (
        <LoginScreen
          onLogin={handleLogin}
          onRegister={() => {
            setError('');
            setCurrentScreen('register');
          }}
          loading={loading}
          error={error}
        />
      ) : (
        <RegisterCustomerScreen
          onRegister={handleCustomerRegister}
          onBackToLogin={() => {
            setError('');
            setCurrentScreen('login');
          }}
          loading={loading}
          error={error}
        />
      )}

      <StatusBar style="dark" />
    </>
  );
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) return error.response?.data?.message || fallback;
  return error instanceof Error ? error.message : fallback;
}
