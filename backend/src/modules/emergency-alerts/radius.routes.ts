import { Router, type RequestHandler } from 'express';
import { RadiusStore } from './radius.store';

export function createRadiusRouter(
  store: RadiusStore,
  requireAdmin: RequestHandler
): Router {
  const router = Router();
  router.use(requireAdmin);

  const validId = (value: unknown): value is number =>
    typeof value === 'number' &&
    Number.isSafeInteger(value) && value > 0;

  const validRadius = (value: unknown): value is number =>
    typeof value === 'number' &&
    Number.isFinite(value) && value > 0;

  router.put('/configurations', (req, res) => {
    const { typeId, severityId, radius } = req.body ?? {};

    if (!validId(typeId) || !validId(severityId) || !validRadius(radius)) {
      res.status(400).json({ error: 'Invalid configuration.' });
      return;
    }

    store.saveConfiguration(typeId, severityId, radius);
    res.json({ typeId, severityId, radius });
  });

  router.put('/overrides', (req, res) => {
    const { disasterId, radius } = req.body ?? {};

    if (!validId(disasterId) || !validRadius(radius)) {
      res.status(400).json({ error: 'Invalid override.' });
      return;
    }

    store.saveOverride(disasterId, radius);
    res.json({ disasterId, radius });
  });

  router.get<{
    typeId: string;
    severityId: string;
    disasterId?: string;
  }>('/effective/:typeId/:severityId/:disasterId?', (req, res) => {
    const typeId = Number(req.params.typeId);
    const severityId = Number(req.params.severityId);
    const disasterId = req.params.disasterId === undefined
      ? undefined : Number(req.params.disasterId);

    if (!validId(typeId) || !validId(severityId) ||
        (disasterId !== undefined && !validId(disasterId))) {
      res.status(400).json({ error: 'Invalid IDs.' });
      return;
    }

    try {
      res.json({ radius: store.getRadius(typeId, severityId, disasterId) });
    } catch {
      res.status(404).json({ error: 'Radius not configured.' });
    }
  });

  return router;
}