import { Router } from 'express';
import { countNearbyCivilians, listDeliveries, listMyAlerts } from './civilian.controller';

const civilianRouter = Router();

civilianRouter.get('/mine', listMyAlerts); // Reads the alerts for this civilian

// \\d+ means the ID must be a number.
civilianRouter.get('/disasters/:id(\\d+)/civilians', countNearbyCivilians); // Counts the civilians nearby
civilianRouter.get('/disasters/:id(\\d+)/deliveries', listDeliveries); // Reads who got the alert

export { civilianRouter };
