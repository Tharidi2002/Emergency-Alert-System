import { Router } from 'express';
import { authenticate } from '../../modules/module07/middlewares/authentication';
import { adminOnly } from '../../middlewares/adminOnly';
import {
  getActiveAnnouncements,
  getAnnouncementUnreadCount,
  getDisasterChatHistory,
  getDisasterChatRoom,
  postDisasterChatMessage,
  postAnnouncement,
  patchDeactivateAnnouncement,
  postAnnouncementRead,
  postNotification,
  getNotificationsForCurrentUser,
  postDevice,
  deleteDevice,
} from './communication.controller';

const communicationRouter = Router();

// This router is mounted under /api/m08 in the main API router.

// Room reads are side-effect free; the first valid message creates a room when needed.
communicationRouter.get('/disasters/:diId/chat', authenticate, getDisasterChatRoom);

// Messages belong to a disaster's room. The POST handler validates the sender and message;
// the GET handler returns oldest-first history with optional limit/cursor pagination.
communicationRouter.post(
  '/disasters/:diId/chat/messages',
  authenticate,
  postDisasterChatMessage,
);
communicationRouter.get(
  '/disasters/:diId/chat/messages',
  authenticate,
  getDisasterChatHistory,
);

// Announcement administration is limited to authenticated administrators.
communicationRouter.post('/announcements', authenticate, adminOnly, postAnnouncement);
communicationRouter.get('/announcements', authenticate, getActiveAnnouncements);
communicationRouter.patch(
  '/announcements/:anId/deactivate',
  authenticate,
  adminOnly,
  patchDeactivateAnnouncement,
);

// Read state is scoped to the current user; it is never accepted from the request body.
communicationRouter.get(
  '/announcements/unread-count',
  authenticate,
  getAnnouncementUnreadCount,
);
communicationRouter.post('/announcements/:anId/read', authenticate, postAnnouncementRead);

// Audience rows are persisted with their notification in one database transaction.
communicationRouter.post('/notifications', authenticate, adminOnly, postNotification);

communicationRouter.get('/notifications', authenticate, getNotificationsForCurrentUser);

// Device tokens are accepted for registration but never included in responses.
communicationRouter.post('/devices', authenticate, postDevice);
communicationRouter.delete('/devices/:udId', authenticate, deleteDevice);

export { communicationRouter };
