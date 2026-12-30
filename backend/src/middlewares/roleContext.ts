import type { NextFunction, Request, Response } from 'express';
import { authenticate } from '../modules/module07/middlewares/authentication';
import { HttpError } from '../utils/httpError';

export type UserRole = 'Administrator' | 'Civilian' | 'Government_Officer' | 'Emergency_Team';

export interface ActorContext {
  userId: number;
  role: UserRole;
  authorityTypeId?: number;
}

export interface RequestWithActor extends Request {
  actor?: ActorContext;
}

export function attachActorContext(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  void authenticate(request, response, (authError?: unknown) => {
    if (authError) {
      next(authError);
      return;
    }
    if (!request.auth) {
      next(new HttpError(401, 'Authentication is required for this operation.'));
      return;
    }
    (request as RequestWithActor).actor = {
      userId: request.auth.userId,
      role: request.auth.role,
      authorityTypeId: request.auth.authorityTypeId ?? undefined,
    };
    next();
  }).catch((error: unknown) => {
    next(error);
  });
}

export function requireRoles(
  ...allowedRoles: ReadonlyArray<UserRole>
): (request: Request, response: Response, next: NextFunction) => void {
  return (request: Request, _response: Response, next: NextFunction): void => {
    const actor = (request as RequestWithActor).actor;
    if (!actor) {
      next(new HttpError(401, 'Authentication is required for this operation.'));
      return;
    }
    if (!allowedRoles.includes(actor.role)) {
      next(
        new HttpError(
          403,
          `Role ${actor.role} is not authorized for this operation. Allowed: ${allowedRoles.join(', ')}.`,
        ),
      );
      return;
    }
    next();
  };
}
