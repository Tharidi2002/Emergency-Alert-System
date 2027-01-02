import './global.css';

import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import * as Location from 'expo-location';
import { StatusBar } from 'expo-status-bar';
import { CommunicationScreen } from './src/screens/CommunicationScreen';
import { AlertPopup } from './src/components/AlertPopup';
import { AppShell } from './src/components/layout/AppShell';
import { MessageBox } from './src/components/MessageBox';
import { NotificationBell } from './src/components/NotificationBell';
import { getMenu, type MenuKey } from './src/navigation/menuConfig';
import { CreateDisasterScreen } from './src/screens/CreateDisasterScreen';
import { ManageDisastersScreen } from './src/screens/ManageDisastersScreen';
import { NewReportsScreen } from './src/screens/NewReportsScreen';
import { ReportIncidentScreen } from './src/screens/ReportIncidentScreen';
import { StatusMonitoringScreen } from './src/screens/StatusMonitoringScreen';
import { ReportsAnalyticsScreen } from './src/screens/reports';
import type { ActorSession } from './src/types/status';
import LoginScreen from './src/module07/screens/LoginScreen';
import RegisterCustomerScreen, {
  RegisterCustomerData,
} from './src/module07/screens/RegisterCustomerScreen';
import PasswordResetScreen from './src/module07/screens/PasswordResetScreen';
import LocationConsentScreen from './src/module05/screens/LocationConsentScreen';
import CivilianDashboardScreen from './src/module07/screens/CivilianDashboardScreen';
import TeamDashboardScreen from './src/module07/screens/TeamDashboardScreen';
import ResponseTeamLocationsScreen from './src/module05/screens/ResponseTeamLocationsScreen';
import EmergencyLocationsScreen from './src/module05/screens/EmergencyLocationsScreen';
import ProfileScreen from './src/module07/screens/ProfileScreen';
import DeleteAccountScreen from './src/module07/screens/DeleteAccountScreen';
import {
  clearStoredSession,
  confirmAccountDeletion,
  getNotifications,
  getOwnProfile,
  getStoredSession,
  loginUser,
  registerCivilian,
  requestAccountDeletion,
  resetPassword,
  saveSession,
  subscribeAuthExpired,
  updateOwnProfile,
  type NotificationItem,
  type PersonalProfile,
  type UserSession,
} from './src/module07/services/api';
import { getLocationConsent, saveLocationConsent } from './src/module05/services/location';
import { updateTeamLocation } from './src/module05/services/location';
import { registerForEmergencyNotifications } from './src/module07/services/notifications';

type Screen = 'login' | 'register' | 'password-reset' | 'delete-account' | MenuKey; // The pages in the sidebar

// A success message for the message box. "then" runs after OK is pressed.
interface Notice {
  title: string;
  lines: string[];
  then?: () => void;
}

export default function App(): React.JSX.Element {
  const [currentScreen, setCurrentScreen] = useState<Screen>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [session, setSession] = useState<UserSession | null>(null);
  const [profile, setProfile] = useState<PersonalProfile | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [refreshingNotifications, setRefreshingNotifications] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  // The report chosen from the bell. "click" changes each time, so the same one can open again.
  const [openReport, setOpenReport] = useState<{ id: number | null; click: number }>({
    id: null,
    click: 0,
  });
  const [bellState, setBellState] = useState({ busy: false, reportCount: 0 });

  /*
  useEffect(() => {
    void restoreSession();
    // The callback is intentionally defined in the component so it can update the app session state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  */

  useEffect(() => {
    // Issue: The mount effect called a closure without dependencies and suppressed exhaustive-deps.
    // This fix performs session restoration directly and includes cleanup for a 401 expiry event.
    let active = true;
    void (async () => {
      const stored = await getStoredSession();
      if (!active || !stored) return;
      setSession(stored);
      if (stored.mustResetPassword && stored.user.role !== 'Civilian') {
        setCurrentScreen('password-reset');
        return;
      }
      setError('');
      try {
        const consent = await getLocationConsent();
        if (!active) return;
        if (!consent) {
          setCurrentScreen('location');
          return;
        }
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError, 'Could not check location preferences.'));
      }
      setCurrentScreen('dashboard');
      const dashboardResults = await Promise.allSettled([getOwnProfile(), getNotifications()]);
      if (!active) return;
      if (dashboardResults[0].status === 'fulfilled') setProfile(dashboardResults[0].value);
      if (dashboardResults[1].status === 'fulfilled') setNotifications(dashboardResults[1].value);
      if (dashboardResults[0].status === 'rejected' || dashboardResults[1].status === 'rejected') {
        setError('Some dashboard information could not be loaded.');
      }
      if (active) void registerForEmergencyNotifications().catch(() => undefined);
    })();

    const unsubscribe = subscribeAuthExpired(() => {
      if (!active) return;
      setSession(null);
      setProfile(null);
      setNotifications([]);
      setError('');
      setCurrentScreen('login');
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (currentScreen !== 'dashboard' || session?.user.role !== 'Civilian') return undefined;

    const refreshEmergencyInformation = async () => {
      try {
        setNotifications(await getNotifications());
      } catch (requestError) {
        setError(getErrorMessage(requestError, 'Emergency information could not be refreshed.'));
      }
    };

    const interval = setInterval(() => {
      void refreshEmergencyInformation();
    }, 60_000);

    return () => clearInterval(interval);
  }, [currentScreen, session?.user.role]);

  /*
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
  */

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
    // Issue: Promise.all discarded partial dashboard data when only profile or notifications failed.
    // This fix loads independently with Promise.allSettled and preserves successful results.
    /*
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
    */
    const dashboardResults = await Promise.allSettled([getOwnProfile(), getNotifications()]);
    if (dashboardResults[0].status === 'fulfilled') setProfile(dashboardResults[0].value);
    if (dashboardResults[1].status === 'fulfilled') setNotifications(dashboardResults[1].value);
    if (dashboardResults[0].status === 'rejected' || dashboardResults[1].status === 'rejected') {
      setError('Some dashboard information could not be loaded.');
    }
    void registerForEmergencyNotifications().catch(() => undefined);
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
      await registerCivilian({
        ...customer,
        middleName: customer.middleName || null,
      });
      // Alert.alert does nothing in a web browser, so our own message box is used.
      // Going to the login page also clears the register form.
      setNotice({
        title: 'Account created',
        lines: ['Your account is ready. Please sign in.'],
        then: () => setCurrentScreen('login'),
      });
    } catch (registrationError) {
      setError(getErrorMessage(registrationError, 'Registration failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (
    currentPassword: string,
    newPassword: string,
  ): Promise<void> => {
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
    location?: {
      latitude: number;
      longitude: number;
      accuracyMeters?: number;
      source: 'GPS' | 'Manual';
    },
  ): Promise<void> => {
    setLoading(true);
    try {
      await saveLocationConsent({ consentGranted, ...location });
      if (location) {
        setNotice({
          title: 'Location updated',
          lines: [
            `${location.source === 'GPS' ? 'Current GPS location' : 'Manual location'} saved:`,
            `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`,
          ],
        });
      }
      await openDashboard();
    } catch (locationError) {
      setError(getErrorMessage(locationError, 'Could not save your location preference.'));
    } finally {
      setLoading(false);
    }
  };

  const handleTeamLocationUpdate = async (): Promise<void> => {
    setLoading(true);
    setError('');
    try {
      if (!(await Location.hasServicesEnabledAsync())) {
        throw new Error(
          'Location services are disabled. Enable them in your phone settings and try again.',
        );
      }
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted')
        throw new Error('Location permission is required to share a team location.');
      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
        mayShowUserSettingsDialog: true,
      });
      await updateTeamLocation({
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
        accuracyMeters: current.coords.accuracy ?? undefined,
      });
      setNotice({
        title: 'Location shared',
        lines: ['Your current team location was sent successfully.'],
      });
    } catch (locationError) {
      setError(
        getErrorMessage(
          locationError,
          'Current location is unavailable. Enable phone location services or check the app permission.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshEmergencyInformation = async (): Promise<void> => {
    setRefreshingNotifications(true);
    setError('');
    try {
      setNotifications(await getNotifications());
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Emergency information could not be refreshed.'));
    } finally {
      setRefreshingNotifications(false);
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
    setNotice({ title: 'Account deactivated', lines: ['Your account has been deactivated.'] });
  };

  const handleLogout = async () => {
    await clearStoredSession();
    setSession(null);
    setProfile(null);
    setCurrentScreen('login');
  };

  // Opens a page from the sidebar or a dashboard card.
  const openPage = (key: MenuKey): void => {
    setError('');
    setOpenReport({ id: null, click: 0 });
    setCurrentScreen(key);
  };

  // Lets the bell know what is happening on the New reports page.
  const handleReportsChange = useCallback((boxOpen: boolean, reportCount: number) => {
    setBellState({ busy: boxOpen, reportCount });
  }, []);

  // Chooses the page to show.
  const actorSession: ActorSession | null = session
    ? {
        userId: session.user.userId,
        role: session.user.role,
        displayName:
          [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') ||
          session.user.username,
        authorityTypeId: session.user.authorityTypeId ?? undefined,
      }
    : null;

  const renderPage = (): React.JSX.Element => {
    // Pages from the sidebar. A page opens only if it is in this user's own menu.
    // The backend also checks who may use each page.
    if (session && getMenu(session.user.role).some(({ key }) => key === currentScreen)) {
      switch (currentScreen) {
        // Module 1: reports and disasters
        case 'report-incident':
          return <ReportIncidentScreen />;
        case 'new-reports':
          return (
            <NewReportsScreen
              key={openReport.click} // A new key opens the page again for each bell click
              openReportId={openReport.id}
              onChange={handleReportsChange}
            />
          );
        case 'manage-disasters':
          return <ManageDisastersScreen />;
        case 'create-disaster':
          return <CreateDisasterScreen />;
        case 'communication':
          return <CommunicationScreen />;

        // Module 4: disaster status monitoring
        case 'status-monitoring':
          return <StatusMonitoringScreen actor={actorSession!} />;

        // Module 6: reporting and analytics
        case 'reports-analytics':
          return <ReportsAnalyticsScreen actor={actorSession!} />;
      }
    }

    if (currentScreen === 'password-reset') {
      return <PasswordResetScreen onSubmit={handlePasswordReset} loading={loading} error={error} />;
    }

    if (currentScreen === 'location' && session) {
      return (
        <LocationConsentScreen
          onComplete={handleLocationComplete}
          loading={loading}
          error={error}
        />
      );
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

    if (currentScreen === 'response-team-locations') {
      return <ResponseTeamLocationsScreen onBack={() => setCurrentScreen('dashboard')} />;
    }

    if (currentScreen === 'emergency-locations') {
      return <EmergencyLocationsScreen onBack={() => setCurrentScreen('dashboard')} />;
    }

    if (session && currentScreen !== 'login' && currentScreen !== 'register') {
      if (session.user.role !== 'Civilian') {
        return (
          <TeamDashboardScreen
            session={session}
            notifications={notifications}
            onLocation={() => setCurrentScreen('location')}
            onTeamLocations={() => setCurrentScreen('response-team-locations')}
            onShareLocation={() => void handleTeamLocationUpdate()}
            onAdminPage={openPage}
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
          onEmergencyMap={() => setCurrentScreen('emergency-locations')}
          onReportIncident={() => setCurrentScreen('report-incident')}
          onRefreshEmergencyInformation={() => void handleRefreshEmergencyInformation()}
          refreshingEmergencyInformation={refreshingNotifications}
          onDelete={handleDelete}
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
  };

  // Login, a forced password change, and the first location question have no sidebar.
  const firstLocationQuestion = currentScreen === 'location' && !profile;
  const showShell =
    !['login', 'register', 'password-reset'].includes(currentScreen) && !firstLocationQuestion;

  return (
    <>
      {session && showShell ? (
        <AppShell
          user={session.user}
          activeKey={currentScreen}
          onSelect={openPage}
          onSignOut={() => void handleLogout()}
          bell={
            session.user.role === 'Administrator' && (
              <NotificationBell
                {...bellState}
                onOpen={(incidentId) => {
                  setOpenReport(({ click }) => ({ id: incidentId, click: click + 1 }));
                  setCurrentScreen('new-reports');
                }}
              />
            )
          }
        >
          {renderPage()}
        </AppShell>
      ) : (
        renderPage()
      )}
      {/* Module 2: emergency alerts pop up on every page of a logged-in civilian */}
      {session?.user.role === 'Civilian' && !notice && <AlertPopup key={session.user.userId} />}
      <MessageBox
        type="success"
        title={notice?.title ?? ''}
        messages={notice?.lines ?? []}
        onClose={() => {
          notice?.then?.();
          setNotice(null);
        }}
      />
    </>
  );
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) return error.response?.data?.message || fallback;
  return error instanceof Error ? error.message : fallback;
}
