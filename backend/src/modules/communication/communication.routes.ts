import { Router } from 'express';
import {
  communicationNotImplemented,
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
} from './communication.controller';

const communicationRouter = Router();

// This router is mounted under /api/m08 in the main API router.

// Room reads are side-effect free; the first valid message creates a room when needed.
communicationRouter.get('/disasters/:diId/chat', getDisasterChatRoom);

// Messages belong to a disaster's room. The POST handler validates the sender and message;
// the GET handler returns oldest-first history with optional limit/cursor pagination.
communicationRouter.post('/disasters/:diId/chat/messages', postDisasterChatMessage);
communicationRouter.get('/disasters/:diId/chat/messages', getDisasterChatHistory);

// Announcements are global and cursor-paginated; writes use the development-only identity shim.
communicationRouter.post('/announcements', postAnnouncement);
communicationRouter.get('/announcements', getActiveAnnouncements);
communicationRouter.patch('/announcements/:anId/deactivate', patchDeactivateAnnouncement);

// Read state is scoped to the current user; it is never accepted from the request body.
communicationRouter.get('/announcements/unread-count', getAnnouncementUnreadCount);
communicationRouter.post('/announcements/:anId/read', postAnnouncementRead);

// Audience rows are persisted with their notification in one database transaction.
communicationRouter.post('/notifications', postNotification);

// These routes are reserved for later M08 stages and return 501 until implemented.
communicationRouter.get('/notifications', getNotificationsForCurrentUser);
communicationRouter.post('/devices', communicationNotImplemented);
communicationRouter.delete('/devices/:udId', communicationNotImplemented);

export { communicationRouter };
