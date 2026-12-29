// Keep these values aligned with the corresponding database ENUM definitions.
export const notificationEvents = [
  'Disaster_Alert',
  'Incident_Alert',
  'Safe_Route_Update',
  'Route_Update',
  'Nearby_Location_Update',
  'Announcement',
  'Team_Assignment',
  'Chat_Message',
] as const;

export type NotificationEvent = (typeof notificationEvents)[number];

export const notificationAudiences = [
  'Administrator',
  'Civilian',
  'Government_Officer',
  'Emergency_Team',
  'All',
] as const;

export type NotificationAudience = (typeof notificationAudiences)[number];
export type NotificationUserRole = Exclude<NotificationAudience, 'All'>;

export const devicePlatforms = ['Android', 'iOS', 'Web'] as const;

export type DevicePlatform = (typeof devicePlatforms)[number];

// The sender is resolved by the backend and is intentionally not accepted in the JSON body.
export interface CreateChatMessageRequest {
  message: string;
}

export interface ChatRoomResponse {
  dciId: number;
  diId: number;
  startedAt: string;
  endedAt: string | null;
}

export interface ChatMessageResponse {
  dcId: number;
  dciId: number;
  sentBy: number;
  sentAt: string;
  message: string;
}

export interface CreateAnnouncementRequest {
  title?: string | null;
  message: string;
  expiresAt?: string | null;
}

export interface AnnouncementResponse {
  anId: number;
  createdBy: number;
  createdAt: string;
  title: string | null;
  message: string;
  isActive: boolean;
  expiresAt: string | null;
}

export interface AnnouncementReadResponse {
  anId: number;
  uId: number;
  readAt: string;
}

export interface NotificationResponse {
  nfId: number;
  createdBy: number;
  createdAt: string;
  message: string;
  event: NotificationEvent;
  anId: number | null;
  diId: number | null;
  inId: number | null;
  audiences: NotificationAudience[];
}

// Creator identity is resolved by the backend and is not accepted as a request field.
export interface CreateNotificationRequest {
  message: string;
  event: NotificationEvent;
  audiences: NotificationAudience[];
  anId?: number | null;
  diId?: number | null;
  inId?: number | null;
}

export interface RegisterDeviceRequest {
  deviceToken: string;
  platform: DevicePlatform;
}

// Device tokens are intentionally excluded from API response types.
export interface DeviceResponse {
  udId: number;
  uId: number;
  platform: DevicePlatform;
  isActive: boolean;
  createdAt: string;
  lastSeenAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: {
    // The last item ID to pass as cursor when hasMore is true.
    nextCursor: number | null;
    hasMore: boolean;
  };
}
