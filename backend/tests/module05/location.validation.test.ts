import type { NextFunction, Request, Response } from 'express';
import { validateLocationConsent } from '../../src/modules/module05/location/location.validation';

function createResponse(): Response {
  const response = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
  } as unknown as Response;
  return response;
}

describe('location consent validation', () => {
  it('accepts a granted GPS location', () => {
    const request = { body: { consentGranted: true, latitude: 6.9271, longitude: 79.8612, source: 'GPS' } } as Request;
    const response = createResponse();
    const next = jest.fn() as NextFunction;

    validateLocationConsent(request, response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(response.status).not.toHaveBeenCalled();
  });

  it('accepts a denied permission without coordinates', () => {
    const request = { body: { consentGranted: false } } as Request;
    const response = createResponse();
    const next = jest.fn() as NextFunction;

    validateLocationConsent(request, response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(request.body).toEqual({ consentGranted: false });
  });

  it('accepts a manually registered location without GPS permission', () => {
    const request = {
      body: { consentGranted: false, latitude: 7.2906, longitude: 80.6337, source: 'Manual' },
    } as Request;
    const response = createResponse();
    const next = jest.fn() as NextFunction;

    validateLocationConsent(request, response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(request.body).toMatchObject({ consentGranted: false, latitude: 7.2906, source: 'Manual' });
  });

  it('rejects invalid coordinates when permission is granted', () => {
    const request = { body: { consentGranted: true, latitude: 99, longitude: 79.8612, source: 'Manual' } } as Request;
    const response = createResponse();
    const next = jest.fn() as NextFunction;

    validateLocationConsent(request, response, next);

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    expect(next).not.toHaveBeenCalled();
  });
});
