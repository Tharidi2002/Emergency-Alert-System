import { Router } from 'express';
import { countNearbyCivilians, listMyAlerts } from './civilian.controller';

const civilianRouter = Router();

civilianRouter.get('/mine', listMyAlerts); // Reads the alerts for this civilian

// \\d+ means the ID must be a number.
civilianRouter.get('/disasters/:id(\\d+)/civilians', countNearbyCivilians); // Counts the civilians nearby

export { civilianRouter };
