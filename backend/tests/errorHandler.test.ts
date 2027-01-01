import { afterEach, describe, expect, it, jest } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import { errorHandler } from '../src/middlewares/errorHandler';

function createErrorApp(): express.Express {
  const app = express();

  app.get('/client-error', (_request, _response, next) => {
    next(Object.assign(new Error('Invalid request'), { statusCode: 400 }));
  });
  app.get('/server-error', (_request, _response, next) => {
    next(new Error('Unexpected failure'));
  });
  app.use(errorHandler);

  return app;
}

describe('errorHandler logging', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('does not log expected client errors as server errors', async () => {
    const logError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = await request(createErrorApp()).get('/client-error');

    expect(response.status).toBe(400);
    expect(logError).not.toHaveBeenCalled();
  });

  it('logs unexpected server errors', async () => {
    const logError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = await request(createErrorApp()).get('/server-error');

    expect(response.status).toBe(500);
    expect(logError).toHaveBeenCalledTimes(1);
  });
});
