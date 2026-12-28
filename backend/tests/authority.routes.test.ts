import { describe, expect, it, jest } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import { createAuthorityRouter } from '../src/modules/emergency-alerts/authority.routes';
import type { AuthorityNotifier } from '../src/modules/emergency-alerts/authority.notification';

function setup(): {
  app: ReturnType<typeof express>;
  notify: jest.Mock<AuthorityNotifier>;
} {
  const app = express();
  app.use(express.json());
  const notify = jest.fn<AuthorityNotifier>().mockResolvedValue(undefined);

  app.use('/api/authorities', createAuthorityRouter({
    getDisaster: id => Promise.resolve(
      id === 10 ? { id, typeId: 1, verified: true } :
      id === 11 ? { id, typeId: 1, verified: false } : null
    ),
    listAuthorities: () => Promise.resolve([
      { id: 1, name: 'Fire and Rescue', disasterTypeIds: [1] },
      { id: 2, name: 'Medical Services', disasterTypeIds: [1, 2] },
      { id: 3, name: 'Police', disasterTypeIds: [3] },
    ]),
    notify,
  }, (req, res, next) => {
    if (req.get('x-test-admin') !== 'yes') {
      res.sendStatus(403);
      return;
    }
    next();
  }));

  return { app, notify };
}

describe('Authority API', () => {
  it('returns suggestions without sending notifications', async () => {
    const { app, notify } = setup();
    const result = await request(app)
      .get('/api/authorities/suggestions/10')
      .set('x-test-admin', 'yes')
      .expect(200);
    expect(result.body.suggested).toHaveLength(2);
    expect(result.body.available).toHaveLength(3);
    expect(notify).not.toHaveBeenCalled();
  });

  it('notifies selected authorities after confirmation', async () => {
    const { app, notify } = setup();
    const result = await request(app)
      .post('/api/authorities/confirm/10')
      .set('x-test-admin', 'yes')
      .send({ additionalIds: [3, 1], confirmed: true })
      .expect(200);
    expect(result.body.notifiedIds).toEqual([1, 2, 3]);
    expect(notify).toHaveBeenCalledTimes(3);
  });

  it('blocks confirmation without approval', async () => {
    const { app, notify } = setup();
    await request(app).post('/api/authorities/confirm/10')
      .set('x-test-admin', 'yes')
      .send({ confirmed: false }).expect(400);
    expect(notify).not.toHaveBeenCalled();
  });

  it('blocks confirmation for an unverified disaster', async () => {
    const { app, notify } = setup();
    await request(app).post('/api/authorities/confirm/11')
      .set('x-test-admin', 'yes')
      .send({ confirmed: true }).expect(409);
    expect(notify).not.toHaveBeenCalled();
  });

  it('rejects an unknown additional authority', async () => {
    const { app, notify } = setup();
    await request(app).post('/api/authorities/confirm/10')
      .set('x-test-admin', 'yes')
      .send({ additionalIds: [99], confirmed: true }).expect(400);
    expect(notify).not.toHaveBeenCalled();
  });

  it('returns not found for an unknown disaster', async () => {
    const { app } = setup();
    await request(app).get('/api/authorities/suggestions/99')
      .set('x-test-admin', 'yes').expect(404);
  });

  it('blocks unauthorized requests', async () => {
    const { app, notify } = setup();
    await request(app).post('/api/authorities/confirm/10')
      .send({ confirmed: true }).expect(403);
    expect(notify).not.toHaveBeenCalled();
  });
});