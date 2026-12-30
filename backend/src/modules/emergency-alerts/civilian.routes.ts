import { Router } from 'express';
import { adminOnly } from '../../middlewares/adminOnly';
import { authenticate } from '../module07/middlewares/authentication';
import {
  countNearbyCivilians,
  listDeliveries,
  listMyAlerts,
  readMyAlerts,
} from './civilian.controller';

const civilianRouter = Router();

// Everything here needs a logged-in user (NFR-SEC-01).
civilianRouter.use(authenticate);

civilianRouter.get('/mine', listMyAlerts); // Reads the alerts for the logged-in person
civilianRouter.post('/read', readMyAlerts); // Saves which alerts were read

// Everything below is only for administrators. \\d+ means the ID must be a number.
civilianRouter.use(adminOnly);

civilianRouter.get('/disasters/:id(\\d+)/civilians', countNearbyCivilians); // Counts the civilians nearby
civilianRouter.get('/disasters/:id(\\d+)/deliveries', listDeliveries); // Reads who got the alert

export { civilianRouter };
