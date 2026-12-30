import type { Request, Response, NextFunction } from 'express';

export interface AuthenticatedUserContext {
  uId: number;
  role?: 'Administrator' | 'Civilian' | 'Government_Officer' | 'Emergency_Team';
}

export class AuthenticationRequiredError extends Error {
  readonly statusCode = 401;
  readonly code = 'AUTHENTICATION_REQUIRED';

  constructor() {
    super('Authentication is required.');
    this.name = 'AuthenticationRequiredError';
  }
}

export class ForbiddenError extends Error {
  readonly statusCode = 403;
  readonly code = 'FORBIDDEN';

  constructor() {
    super('You do not have permission to perform this action.');
    this.name = 'ForbiddenError';
  }
}

export function requireAuthenticatedUser(
  request: Request,
  _response: Response,
  next: NextFunction,
): void {
  const context = request.auth;
  if (
    !context ||
    !Number.isSafeInteger(context.uId) ||
    context.uId < 1
  ) {
    next(new AuthenticationRequiredError());
    return;
  }
  next();
}

export function requireAdministrator(request: Request): void {
  if (request.auth?.role !== 'Administrator') {
    throw new ForbiddenError();
  }
}
