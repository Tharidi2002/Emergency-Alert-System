import { apiClient } from '../module07/services/api';
import type {
  AnnouncementResponse,
  AnnouncementReadResponse,
  ChatMessageResponse,
  ChatRoomResponse,
  CreateAnnouncementRequest,
  CreateChatMessageRequest,
  DeviceResponse,
  NotificationResponse,
  PaginatedResponse,
  RegisterDeviceRequest,
} from '../types/communication';

export async function getChatRoom(
  disasterId: number,
): Promise<ChatRoomResponse> {
  const response = await apiClient.get<ChatRoomResponse>(`/m08/disasters/${disasterId}/chat`);
  return response.data;
}

export async function getChatHistory(
  disasterId: number,
  cursor: number | null = null,
): Promise<PaginatedResponse<ChatMessageResponse>> {
  const response = await apiClient.get<PaginatedResponse<ChatMessageResponse>>(
    `/m08/disasters/${disasterId}/chat/messages`,
    {
      params: { limit: 20, ...(cursor === null ? {} : { cursor }) },
    },
  );
  return response.data;
}

export async function sendChatMessage(
  disasterId: number,
  input: CreateChatMessageRequest,
): Promise<ChatMessageResponse> {
  const response = await apiClient.post<ChatMessageResponse>(
    `/m08/disasters/${disasterId}/chat/messages`,
    input,
  );
  return response.data;
}

export async function getAnnouncements(
  cursor: number | null = null,
): Promise<PaginatedResponse<AnnouncementResponse>> {
  const response = await apiClient.get<PaginatedResponse<AnnouncementResponse>>(
    '/m08/announcements',
    { params: { limit: 20, ...(cursor === null ? {} : { cursor }) } },
  );
  return response.data;
}

export async function createAnnouncement(
  input: CreateAnnouncementRequest,
): Promise<AnnouncementResponse> {
  const response = await apiClient.post<AnnouncementResponse>(
    '/m08/announcements',
    input,
  );
  return response.data;
}

export async function markAnnouncementRead(
  announcementId: number,
): Promise<AnnouncementReadResponse> {
  const response = await apiClient.post<AnnouncementReadResponse>(
    `/m08/announcements/${announcementId}/read`,
    {},
  );
  return response.data;
}

export async function getNotifications(
  cursor: number | null = null,
): Promise<PaginatedResponse<NotificationResponse>> {
  const response = await apiClient.get<PaginatedResponse<NotificationResponse>>(
    '/m08/notifications',
    {
      params: { limit: 20, ...(cursor === null ? {} : { cursor }) },
    },
  );
  return response.data;
}

export async function registerDevice(
  input: RegisterDeviceRequest,
): Promise<DeviceResponse> {
  const response = await apiClient.post<DeviceResponse>(
    '/m08/devices',
    input,
  );
  return response.data;
}
