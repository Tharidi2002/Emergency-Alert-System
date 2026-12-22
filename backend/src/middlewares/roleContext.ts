import type { NextFunction, Request, Response } from 'express';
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

const VALID_ROLES: ReadonlyArray<UserRole> = [
  'Administrator',
  'Civilian',
  'Government_Officer',
  'Emergency_Team',
];

function readHeaderValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0]?.trim();
  }
  return value?.trim();
}

function parseOptionalPositiveInt(value: string | undefined, headerName: string): number | undefined {
  if (!value) {
    return undefined;
  }
  if (!/^\d+$/.test(value)) {
    throw new HttpError(400, `${headerName} header must be a positive integer.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, `${headerName} header must be a positive integer.`);
  }
  return parsed;
}

/**
 * Extracts actor identity headers (x-user-id, x-user-role, x-authority-type-id)
 * so Module 04 can enforce RBAC now and plug directly into Module 07 auth middleware later.
 */
export function attachActorContext(
  request: Request,
  _response: Response,
  next: NextFunction,
): void {
  try {
    const rawUserId = readHeaderValue(request.headers['x-user-id']);
    const rawRole = readHeaderValue(request.headers['x-user-role']);
    const rawAuthorityId = readHeaderValue(request.headers['x-authority-type-id']);

    if (!rawUserId && !rawRole) {
      next();
      return;
    }

    const userId = parseOptionalPositiveInt(rawUserId, 'x-user-id');
    if (userId === undefined) {
      throw new HttpError(401, 'Authentication required: x-user-id header is missing.');
    }

    if (!rawRole || !VALID_ROLES.includes(rawRole as UserRole)) {
      throw new HttpError(
        400,
        'x-user-role header must be Administrator, Civilian, Government_Officer, or Emergency_Team.',
      );
    }

    const authorityTypeId = parseOptionalPositiveInt(rawAuthorityId, 'x-authority-type-id');
    (request as RequestWithActor).actor = {
      userId,
      role: rawRole as UserRole,
      authorityTypeId,
    };

    next();
  } catch (error) {
    next(error);
  }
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
