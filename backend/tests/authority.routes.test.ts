import { describe, expect, it, jest } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import { createAuthorityRouter } from '../src/modules/emergency-alerts/authority.routes';
import type { AuthorityNotifier } from '../src/modules/emergency-alerts/authority.notification';
import type { Authority } from '../src/modules/emergency-alerts/authority.service';

function setup(): {
  app: ReturnType<typeof express>;
  notify: jest.Mock<AuthorityNotifier>;
  authorities: Authority[];
} {
  const app = express();
  app.use(express.json());
  const notify = jest.fn<AuthorityNotifier>().mockResolvedValue(undefined);
  const authorities = [
    { id: 1, name: 'Fire and Rescue', disasterTypeIds: [1] },
    { id: 2, name: 'Medical Services', disasterTypeIds: [1, 2] },
    { id: 3, name: 'Police', disasterTypeIds: [3] },
  ];

  app.use('/api/authorities', createAuthorityRouter({
    getDisaster: id => Promise.resolve(
      id === 10 ? { id, typeId: 1, verified: true } :
      id === 11 ? { id, typeId: 1, verified: false } : null
    ),
    listAuthorities: () => Promise.resolve(authorities),
    notify,
  }, (req, res, next) => {
    if (req.get('x-test-admin') !== 'yes') {
      res.sendStatus(403);
      return;
    }
    next();
  }));

  return { app, notify, authorities };
}

async function reviewSuggestions(app: ReturnType<typeof express>): Promise<number[]> {
  const result = await request(app).get('/api/authorities/suggestions/10')
    .set('x-test-admin', 'yes').expect(200);
  return result.body.suggested.map((authority: Authority) => authority.id);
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

  it('notifies only the reviewed authorities when mappings are unchanged', async () => {
    const { app, notify } = setup();
    const reviewedIds = await reviewSuggestions(app);
    reviewedIds.push(3);
    const result = await request(app)
      .post('/api/authorities/confirm/10')
      .set('x-test-admin', 'yes')
      .send({ additionalIds: [3, 1], reviewedIds, confirmed: true })
      .expect(200);
    expect(result.body.notifiedIds).toEqual([1, 2, 3]);
    expect(notify.mock.calls).toEqual([[10, 1], [10, 2], [10, 3]]);
  });

  it('returns 409 and sends nothing when a new authority matches after review', async () => {
    const { app, notify, authorities } = setup();
    const reviewedIds = await reviewSuggestions(app);
    expect(reviewedIds).toEqual([1, 2]);
    authorities[2].disasterTypeIds.push(1);

    const result = await request(app).post('/api/authorities/confirm/10')
      .set('x-test-admin', 'yes')
      .send({ reviewedIds, confirmed: true }).expect(409);
    expect(result.body.error).toMatch(/review/i);
    expect(notify).not.toHaveBeenCalled();
  });

  it('returns 409 and sends nothing when all suggested mappings disappear', async () => {
    const { app, notify, authorities } = setup();
    const reviewedIds = await reviewSuggestions(app);
    for (const authority of authorities) authority.disasterTypeIds = [];

    await request(app).post('/api/authorities/confirm/10')
      .set('x-test-admin', 'yes')
      .send({ reviewedIds, confirmed: true }).expect(409);
    expect(notify).not.toHaveBeenCalled();
  });

  it('returns 409 if a reviewed additional authority is no longer available', async () => {
    const { app, notify, authorities } = setup();
    const reviewedIds = [...await reviewSuggestions(app), 3];
    authorities.pop();

    await request(app).post('/api/authorities/confirm/10')
      .set('x-test-admin', 'yes')
      .send({ additionalIds: [3], reviewedIds, confirmed: true }).expect(409);
    expect(notify).not.toHaveBeenCalled();
  });

  it('rejects confirmation with an unreviewed addition before notifying anyone', async () => {
    const { app, notify } = setup();
    await request(app).post('/api/authorities/confirm/10')
      .set('x-test-admin', 'yes')
      .send({ additionalIds: [3], reviewedIds: [1, 2], confirmed: true }).expect(409);
    expect(notify).not.toHaveBeenCalled();
  });

  it.each([
    { reviewedIds: undefined }, { reviewedIds: [] }, { reviewedIds: [1, '2'] },
    { reviewedIds: [1, 2, 2] },
  ])('rejects missing or invalid reviewed IDs: $reviewedIds', async ({ reviewedIds }) => {
    const { app, notify } = setup();
    await request(app).post('/api/authorities/confirm/10')
      .set('x-test-admin', 'yes')
      .send({ reviewedIds, confirmed: true }).expect(400);
    expect(notify).not.toHaveBeenCalled();
  });

  it('blocks confirmation without approval', async () => {
    const { app, notify } = setup();
    await request(app).post('/api/authorities/confirm/10')
      .set('x-test-admin', 'yes')
      .send({ reviewedIds: [1, 2], confirmed: false }).expect(400);
    expect(notify).not.toHaveBeenCalled();
  });

  it('blocks confirmation for an unverified disaster', async () => {
    const { app, notify } = setup();
    await request(app).post('/api/authorities/confirm/11')
      .set('x-test-admin', 'yes')
      .send({ reviewedIds: [1, 2], confirmed: true }).expect(409);
    expect(notify).not.toHaveBeenCalled();
  });

  it('rejects an unknown additional authority', async () => {
    const { app, notify } = setup();
    await request(app).post('/api/authorities/confirm/10')
      .set('x-test-admin', 'yes')
      .send({ additionalIds: [99], reviewedIds: [1, 2], confirmed: true }).expect(400);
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
      .send({ reviewedIds: [1, 2], confirmed: true }).expect(403);
    expect(notify).not.toHaveBeenCalled();
  });
});