import { apiClient } from '../../module07/services/api';

export interface LocationConsent {
  consentGranted: boolean | number;
  consentAt: string;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  source: 'GPS' | 'Manual' | null;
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

export interface ResponseTeamLocation {
  teamId: number;
  teamUsername: string;
  latitude: number;
  longitude: number;
  lastUpdatedAt: string;
  isOutdated: boolean | number;
}

export async function updateTeamLocation(data: {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
}): Promise<void> {
  await apiClient.post('/location/team-update', {
    consentGranted: true,
    source: 'GPS',
    ...data,
  });
}

export async function getResponseTeamLocations(): Promise<ResponseTeamLocation[]> {
  const response = await apiClient.get<{ data: ResponseTeamLocation[] }>('/location/response-teams');
  return response.data.data;
}

export interface EmergencyLocationMarker {
  markerId: number;
  disasterId: number;
  name: string;
  description: string | null;
  type: string;
  latitude: number;
  longitude: number;
  updatedAt: string;
}

export interface EmergencyRoute {
  routeId: number;
  disasterId: number;
  name: string;
  coordinates: Array<{ latitude: number; longitude: number }>;
  updatedAt: string;
}

export async function getEmergencyLocations(disasterId?: number): Promise<{
  markers: EmergencyLocationMarker[];
  routes: EmergencyRoute[];
}> {
  const response = await apiClient.get<{ data: { markers: EmergencyLocationMarker[]; routes: EmergencyRoute[] } }>(
    '/location/emergency',
    { params: disasterId === undefined ? undefined : { disasterId } },
  );
  return response.data.data;
}
