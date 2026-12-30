import { Router, type RequestHandler } from 'express';
import { suggestAuthorities, type Authority, type VerifiedDisaster } from './authority.service';
import {
  confirmAuthorityAllocation, StaleSelectionError, type AuthorityNotifier,
} from './authority.notification';

interface AuthorityDependencies {
  getDisaster: (id: number) => Promise<VerifiedDisaster | null>;
  listAuthorities: () => Promise<Authority[]>;
  notify: AuthorityNotifier;
}

export function createAuthorityRouter(
  deps: AuthorityDependencies,
  requireAdmin: RequestHandler
): Router {
  const router = Router();
  router.use(requireAdmin);

  const validId = (value: unknown): value is number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

  router.get('/suggestions/:disasterId', async (req, res, next) => {
    const id = Number(req.params.disasterId);
    if (!validId(id)) {
      res.status(400).json({ error: 'Invalid disaster ID.' });
      return;
    }

    try {
      const disaster = await deps.getDisaster(id);
      if (!disaster) {
        res.status(404).json({ error: 'Disaster not found.' });
        return;
      }
      if (!disaster.verified) {
        res.status(409).json({ error: 'Disaster must be verified first.' });
        return;
      }
      const authorities = await deps.listAuthorities();
      res.json({ suggested: suggestAuthorities(disaster, authorities), available: authorities });
    } catch (error) {
      next(error);
    }
  });

  router.post('/confirm/:disasterId', async (req, res, next) => {
    const id = Number(req.params.disasterId);
    const { additionalIds = [], reviewedIds, confirmed } = req.body ?? {};

    if (!validId(id) || confirmed !== true ||
        !Array.isArray(reviewedIds) || !reviewedIds.length || !reviewedIds.every(validId) ||
        new Set(reviewedIds).size !== reviewedIds.length ||
        !Array.isArray(additionalIds) || !additionalIds.every(validId)) {
      res.status(400).json({ error: 'Invalid selection or missing confirmation.' });
      return;
    }

    try {
      const disaster = await deps.getDisaster(id);
      if (!disaster) {
        res.status(404).json({ error: 'Disaster not found.' });
        return;
      }
      if (!disaster.verified) {
        res.status(409).json({ error: 'Disaster must be verified first.' });
        return;
      }
      const authorities = await deps.listAuthorities();
      const availableIds = new Set(authorities.map(authority => authority.id));
      for (const additionalId of additionalIds) {
        if (availableIds.has(additionalId)) continue;
        if (reviewedIds.includes(additionalId)) throw new StaleSelectionError();
        res.status(400).json({ error: 'Unknown authority ID.' });
        return;
      }
      const notifiedIds = await confirmAuthorityAllocation(
        disaster, authorities, { additionalIds, reviewedIds, confirmed }, deps.notify
      );
      res.json({ notifiedIds });
    } catch (error) {
      if (error instanceof StaleSelectionError) {
        res.status(409).json({ error: error.message });
        return;
      }
      next(error);
    }
  });

  return router;
}