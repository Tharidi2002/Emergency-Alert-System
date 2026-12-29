import { Router } from 'express';
import {
  communicationNotImplemented,
  getDisasterChatRoom,
} from './communication.controller';

const communicationRouter = Router();

// Keep future M08 endpoints registered while their feature stages implement behavior.
communicationRouter.get('/disasters/:diId/chat', getDisasterChatRoom);
communicationRouter.post('/disasters/:diId/chat/messages', communicationNotImplemented);
communicationRouter.get('/disasters/:diId/chat/messages', communicationNotImplemented);
communicationRouter.post('/announcements', communicationNotImplemented);
communicationRouter.get('/announcements', communicationNotImplemented);
communicationRouter.post('/announcements/:anId/read', communicationNotImplemented);
communicationRouter.get('/notifications', communicationNotImplemented);
communicationRouter.post('/devices', communicationNotImplemented);
communicationRouter.delete('/devices/:udId', communicationNotImplemented);

export { communicationRouter };
