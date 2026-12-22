import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../../utils/httpError';
import {
  getDisasterStatusById,
  getIncidentProgressById,
  listDisasterStatuses,
  listResponderAssignments,
  listStatusTypes,
  type StatusScope,
} from './status.service';

const VALID_SCOPES: ReadonlyArray<StatusScope> = ['Administrator', 'Authorities', 'Team'];

function getParamString(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

function parsePositiveId(rawValue: string | string[] | undefined, fieldName: string): number {
  const text = getParamString(rawValue).trim();
  if (!/^\d+$/.test(text)) {
    throw new HttpError(400, `${fieldName} must be a positive integer.`);
  }
  const parsed = Number(text);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, `${fieldName} must be a positive integer.`);
  }
  return parsed;
}

export async function getStatusTypes(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawScope = request.query.scope;
    let scope: StatusScope | undefined;

    if (rawScope !== undefined) {
      if (typeof rawScope !== 'string' || !VALID_SCOPES.includes(rawScope as StatusScope)) {
        throw new HttpError(400, 'scope must be one of Administrator, Authorities, or Team.');
      }
      scope = rawScope as StatusScope;
    }

    const items = await listStatusTypes(scope);
    response.status(200).json({ count: items.length, items });
  } catch (error) {
    next(error);
  }
}

export async function getDisasterStatuses(
  _request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const items = await listDisasterStatuses();
    response.status(200).json({ count: items.length, items });
  } catch (error) {
    next(error);
  }
}

export async function getDisasterStatusDetail(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const disasterId = parsePositiveId(request.params.disasterId, 'disasterId');
    const disaster = await getDisasterStatusById(disasterId);
    response.status(200).json(disaster);
  } catch (error) {
    next(error);
  }
}

export async function getIncidentProgress(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const incidentId = parsePositiveId(request.params.incidentId, 'incidentId');
    const incident = await getIncidentProgressById(incidentId);
    response.status(200).json(incident);
  } catch (error) {
    next(error);
  }
}

export async function getResponderAssignments(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = parsePositiveId(request.params.userId, 'userId');
    const items = await listResponderAssignments(userId);
    response.status(200).json({ count: items.length, items });
  } catch (error) {
    next(error);
  }
}