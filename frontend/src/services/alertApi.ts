// Requests to the backend for emergency alerts.

import { apiClient } from '../module07/services/api';

export interface CivilianAlert {
  id: number;
  message: string;
  createdAt: string;
}

// Gets the unread alerts for the disasters near this civilian, newest first.
export async function getMyAlerts(): Promise<CivilianAlert[]> {
  const response = await apiClient.get<CivilianAlert[]>('/alerts/mine');
  return response.data;
}

// Saves that these alerts were read, so they do not pop up again.
export async function markAlertsRead(ids: number[]): Promise<void> {
  await apiClient.post('/alerts/read', { ids });
}

// What happened when the alert was sent to one civilian.
export interface AlertDelivery {
  userId: number;
  username: string;
  sent: boolean;
  reason: string | null; // Why it failed
  read: boolean; // True when the person pressed OK in the app
  triedAt: string;
}

// Gets who was sent the alert of a disaster. Only administrators can use this.
export async function getAlertDeliveries(disasterId: number): Promise<AlertDelivery[]> {
  const response = await apiClient.get<AlertDelivery[]>(
    `/alerts/disasters/${disasterId}/deliveries`,
  );
  return response.data;
}
