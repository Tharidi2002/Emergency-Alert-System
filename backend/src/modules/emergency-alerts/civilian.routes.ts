import { Router } from 'express';
import { countNearbyCivilians } from './civilian.controller';

const civilianRouter = Router();

// \\d+ means the ID must be a number.
civilianRouter.get('/disasters/:id(\\d+)/civilians', countNearbyCivilians); // Counts the civilians nearby

export { civilianRouter };
