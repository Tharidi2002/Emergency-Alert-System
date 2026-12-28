import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

export interface HealthResponse {
  status: 'ok' | 'degraded';
  api: 'ok';
  database: 'ok' | 'unavailable';
}

export type UserRole = 'Administrator' | 'Civilian' | 'Government_Officer' | 'Emergency_Team';

export interface UserSession {
  accessToken: string;
  user: { userId: number; username: string; role: UserRole; authorityTypeId: number | null };
  mustResetPassword: boolean;
}

export interface PersonalProfile {
  userId: number;
  username: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  userType: UserRole;
  authorityTypeId: number | null;
}

export interface LocationConsent {
  consentGranted: boolean | number;
  consentAt: string;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  source: 'GPS' | 'Manual' | null;
}

export interface NotificationItem {
  notificationId: number;
  message: string;
  event: string;
  createdAt: string;
}

const ACCESS_TOKEN_KEY = '@dmeas/access-token';
const SESSION_KEY = '@dmeas/session';

export interface CivilianRegistrationRequest {
  firstName: string;
  middleName: string | null;
  lastName: string;
  username: string;
  password: string;
}

export interface CivilianRegistrationResponse {
  success: true;
  message: string;
  data: {
    username: string;
    userType: 'Civilian';
  };
}

export const apiClient = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5000/api',
  timeout: 10000,
});

apiClient.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem(ACCESS_TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) await clearStoredSession();
    return Promise.reject(error);
  },
);

export async function saveSession(session: UserSession): Promise<void> {
  await AsyncStorage.multiSet([
    [ACCESS_TOKEN_KEY, session.accessToken],
    [SESSION_KEY, JSON.stringify(session)],
  ]);
}

export async function getStoredSession(): Promise<UserSession | null> {
  const value = await AsyncStorage.getItem(SESSION_KEY);
  if (!value) return null;
  try { return JSON.parse(value) as UserSession; } catch { await clearStoredSession(); return null; }
}

export async function clearStoredSession(): Promise<void> {
  await AsyncStorage.multiRemove([ACCESS_TOKEN_KEY, SESSION_KEY]);
}

export async function getHealth(): Promise<HealthResponse> {
  const response = await apiClient.get<HealthResponse>('/health');
  return response.data;
}

export async function loginUser(username: string, password: string): Promise<UserSession> {
  const response = await apiClient.post<UserSession & { success: true }>('/auth/login', { username, password });
  return response.data;
}

export async function resetPassword(currentPassword: string, newPassword: string): Promise<void> {
  await apiClient.post('/auth/password-reset', { currentPassword, newPassword });
}

export async function getOwnProfile(): Promise<PersonalProfile> {
  const response = await apiClient.get<{ data: PersonalProfile }>('/profile/me');
  return response.data.data;
}

export async function updateOwnProfile(data: {
  firstName?: string;
  middleName?: string | null;
  lastName?: string;
}): Promise<PersonalProfile> {
  const response = await apiClient.patch<{ data: PersonalProfile }>('/profile/me', data);
  return response.data.data;
}

export async function getLocationConsent(): Promise<LocationConsent | null> {
  const response = await apiClient.get<{ data: LocationConsent | null }>('/location/consent');
  return response.data.data;
}

export async function saveLocationConsent(data: {
  consentGranted: boolean;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  source?: 'GPS' | 'Manual';
}): Promise<void> {
  await apiClient.post('/location/consent', data);
}

export async function requestAccountDeletion(): Promise<{ confirmationToken: string; expiresInSeconds: number }> {
  const response = await apiClient.post<{ confirmationToken: string; expiresInSeconds: number }>('/account/deletion-request');
  return response.data;
}

export async function confirmAccountDeletion(confirmationToken: string): Promise<void> {
  await apiClient.post('/account/deletion-confirm', { confirmationToken });
}

export async function getNotifications(): Promise<NotificationItem[]> {
  const response = await apiClient.get<{ data: NotificationItem[] }>('/notifications');
  return response.data.data;
}

export async function registerDeviceToken(token: string, platform: 'Android' | 'iOS' | 'Web'): Promise<void> {
  await apiClient.post('/notifications/devices', { token, platform });
}

export async function registerCivilian(
  data: CivilianRegistrationRequest,
): Promise<CivilianRegistrationResponse> {
  const response = await apiClient.post<CivilianRegistrationResponse>('/auth/register', data);
  return response.data;
}
