import { apiClient } from './api';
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

// Development identity is passed explicitly until the shared authentication module exists.
function developmentHeaders(developmentUserId: number): Record<string, string> {
  return { 'X-Dev-User-Id': String(developmentUserId) };
}

export async function getChatRoom(
  disasterId: number,
  developmentUserId: number,
): Promise<ChatRoomResponse> {
  const response = await apiClient.get<ChatRoomResponse>(
    `/m08/disasters/${disasterId}/chat`,
    { headers: developmentHeaders(developmentUserId) },
  );
  return response.data;
}

export async function getChatHistory(
  disasterId: number,
  developmentUserId: number,
  cursor: number | null = null,
): Promise<PaginatedResponse<ChatMessageResponse>> {
  const response = await apiClient.get<PaginatedResponse<ChatMessageResponse>>(
    `/m08/disasters/${disasterId}/chat/messages`,
    {
      headers: developmentHeaders(developmentUserId),
      params: { limit: 20, ...(cursor === null ? {} : { cursor }) },
    },
  );
  return response.data;
}

export async function sendChatMessage(
  disasterId: number,
  developmentUserId: number,
  input: CreateChatMessageRequest,
): Promise<ChatMessageResponse> {
  const response = await apiClient.post<ChatMessageResponse>(
    `/m08/disasters/${disasterId}/chat/messages`,
    input,
    { headers: developmentHeaders(developmentUserId) },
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
  developmentUserId: number,
  input: CreateAnnouncementRequest,
): Promise<AnnouncementResponse> {
  const response = await apiClient.post<AnnouncementResponse>(
    '/m08/announcements',
    input,
    { headers: developmentHeaders(developmentUserId) },
  );
  return response.data;
}

export async function markAnnouncementRead(
  announcementId: number,
  developmentUserId: number,
): Promise<AnnouncementReadResponse> {
  const response = await apiClient.post<AnnouncementReadResponse>(
    `/m08/announcements/${announcementId}/read`,
    {},
    { headers: developmentHeaders(developmentUserId) },
  );
  return response.data;
}

export async function getNotifications(
  developmentUserId: number,
  cursor: number | null = null,
): Promise<PaginatedResponse<NotificationResponse>> {
  const response = await apiClient.get<PaginatedResponse<NotificationResponse>>(
    '/m08/notifications',
    {
      headers: developmentHeaders(developmentUserId),
      params: { limit: 20, ...(cursor === null ? {} : { cursor }) },
    },
  );
  return response.data;
}

export async function registerDevice(
  developmentUserId: number,
  input: RegisterDeviceRequest,
): Promise<DeviceResponse> {
  const response = await apiClient.post<DeviceResponse>(
    '/m08/devices',
    input,
    { headers: developmentHeaders(developmentUserId) },
  );
  return response.data;
}
