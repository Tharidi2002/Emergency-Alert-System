import { Router } from 'express';
import { communicationNotImplemented } from './communication.controller';

const communicationRouter = Router();

// Register the agreed endpoints now so the route contract can be tested before
// database and business behavior are added in later stages.
communicationRouter.get('/disasters/:diId/chat', communicationNotImplemented);
communicationRouter.post('/disasters/:diId/chat/messages', communicationNotImplemented);
communicationRouter.get('/disasters/:diId/chat/messages', communicationNotImplemented);
communicationRouter.post('/announcements', communicationNotImplemented);
communicationRouter.get('/announcements', communicationNotImplemented);
communicationRouter.post('/announcements/:anId/read', communicationNotImplemented);
communicationRouter.get('/notifications', communicationNotImplemented);
communicationRouter.post('/devices', communicationNotImplemented);
communicationRouter.delete('/devices/:udId', communicationNotImplemented);

export { communicationRouter };
