import { describe, expect, it } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import { RadiusStore } from '../src/modules/emergency-alerts/radius.store';
import { createRadiusRouter } from '../src/modules/emergency-alerts/radius.routes';

function createTestApp(): ReturnType<typeof express> {
  const app = express();
  app.use(express.json());

  app.use('/api/radius', createRadiusRouter(new RadiusStore(), (req, res, next) => {
    if (req.get('x-test-admin') !== 'yes') {
      res.sendStatus(403);
      return;
    }
    next();
  }));

  return app;
}

describe('Notification radius API', () => {
  it('saves and retrieves a configured radius', async () => {
    const app = createTestApp();

    await request(app)
      .put('/api/radius/configurations')
      .set('x-test-admin', 'yes')
      .send({ typeId: 1, severityId: 2, radius: 5 })
      .expect(200);

    const result = await request(app)
      .get('/api/radius/effective/1/2')
      .set('x-test-admin', 'yes')
      .expect(200);

    expect(result.body.radius).toBe(5);
  });

  it('uses a disaster-specific override', async () => {
    const app = createTestApp();

    await request(app)
      .put('/api/radius/configurations')
      .set('x-test-admin', 'yes')
      .send({ typeId: 1, severityId: 2, radius: 5 })
      .expect(200);

    await request(app)
      .put('/api/radius/overrides')
      .set('x-test-admin', 'yes')
      .send({ disasterId: 10, radius: 8 })
      .expect(200);

    const result = await request(app)
      .get('/api/radius/effective/1/2/10')
      .set('x-test-admin', 'yes')
      .expect(200);

    expect(result.body.radius).toBe(8);
  });

  it('keeps the 5000 m default for other disasters when disaster 10 uses 8000 m', async () => {
    const app = createTestApp();

    await request(app)
      .put('/api/radius/configurations')
      .set('x-test-admin', 'yes')
      .send({ typeId: 1, severityId: 2, radius: 5000 })
      .expect(200);

    await request(app)
      .get('/api/radius/effective/1/2/10')
      .set('x-test-admin', 'yes')
      .expect(200, { radius: 5000 });

    await request(app)
      .put('/api/radius/overrides')
      .set('x-test-admin', 'yes')
      .send({ disasterId: 10, radius: 8000 })
      .expect(200);

    await request(app)
      .get('/api/radius/effective/1/2/10')
      .set('x-test-admin', 'yes')
      .expect(200, { radius: 8000 });

    await request(app)
      .get('/api/radius/effective/1/2/11')
      .set('x-test-admin', 'yes')
      .expect(200, { radius: 5000 });
  });

  it('rejects an invalid radius', async () => {
    await request(createTestApp())
      .put('/api/radius/configurations')
      .set('x-test-admin', 'yes')
      .send({ typeId: 1, severityId: 2, radius: -5 })
      .expect(400);
  });

  it('reports a missing configuration', async () => {
    await request(createTestApp())
      .get('/api/radius/effective/1/2')
      .set('x-test-admin', 'yes')
      .expect(404);
  });

  it('blocks unauthorized requests', async () => {
    await request(createTestApp())
      .put('/api/radius/configurations')
      .send({ typeId: 1, severityId: 2, radius: 5 })
      .expect(403);
  });
});