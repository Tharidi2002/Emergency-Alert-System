import { Router } from 'express';
import { authenticate } from '../../middlewares/authentication';
import { getNotifications, registerDevice } from './notifications.controller';
import { validateDeviceToken } from './notifications.validation';

const notificationsRouter = Router();

notificationsRouter.get('/', authenticate, getNotifications);
notificationsRouter.post('/devices', authenticate, validateDeviceToken, registerDevice);

export { notificationsRouter };
