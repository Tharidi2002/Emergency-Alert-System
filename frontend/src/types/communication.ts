export type NotificationEvent =
  | 'Disaster_Alert'
  | 'Incident_Alert'
  | 'Safe_Route_Update'
  | 'Route_Update'
  | 'Nearby_Location_Update'
  | 'Announcement'
  | 'Team_Assignment'
  | 'Chat_Message';

export type NotificationAudience =
  | 'Administrator'
  | 'Civilian'
  | 'Government_Officer'
  | 'Emergency_Team'
  | 'All';

export interface CreateNotificationRequest {
  message: string;
  event: NotificationEvent;
  audiences: NotificationAudience[];
  anId?: number | null;
  diId?: number | null;
  inId?: number | null;
}

export type DevicePlatform = 'Android' | 'iOS' | 'Web';

// The backend resolves the sender; clients must not add SentBy to this request.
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

// Notification items expose content and audience only; read and delivery state are not tracked.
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

export interface RegisterDeviceRequest {
  deviceToken: string;
  platform: DevicePlatform;
}

export interface CommunicationWriteResult<T> {
  resource: T;
  // A publish failure is post-commit; clients must not retry the write as new.
  realtimePublishFailed: boolean;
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
    // Pass this ID as cursor when hasMore is true.
    nextCursor: number | null;
    hasMore: boolean;
  };
}
