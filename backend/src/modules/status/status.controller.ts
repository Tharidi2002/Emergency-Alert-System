import type { NextFunction, Request, Response } from 'express';
import { attachActorContext, type ActorContext, type RequestWithActor } from '../../middlewares/roleContext';
import { writeAudit } from '../../services/currentUser';
import { HttpError } from '../../utils/httpError';
import {
  broadcastStatusChange,
  consumeStatusStreamTicket,
  issueStatusStreamTicket,
  subscribeStatusStream,
} from './status.events';
import {
  createStatusType,
  getDisasterStatusById,
  getIncidentProgressById,
  listAuthorityAllocations,
  listDisasterStatuses,
  listIncidents,
  listResponderAssignments,
  listStatusTypes,
  updateAllocationStatus,
  updateDisasterStatus,
  updateIncidentOperationalStatus,
  updateStatusTypeState,
  updateTeamAllocationStatus,
} from './status.service';
import {
  VALID_ALLOCATION_STATUSES,
  VALID_STATUS_SCOPES,
  type AllocationStatusValue,
  type StatusScope,
} from './status.types';

function getParamString(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

function parsePositiveId(rawValue: unknown, fieldName: string): number {
  const text =
    typeof rawValue === 'number'
      ? String(rawValue)
      : typeof rawValue === 'string'
        ? rawValue.trim()
        : getParamString(rawValue as string | string[] | undefined).trim();
  if (!/^\d+$/.test(text)) {
    throw new HttpError(400, `${fieldName} must be a positive integer.`);
  }
  const parsed = Number(text);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, `${fieldName} must be a positive integer.`);
  }
  return parsed;
}

function getOptionalQueryString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function requireActor(request: Request): ActorContext {
  const actor = (request as RequestWithActor).actor;
  if (!actor) {
    throw new HttpError(401, 'Authentication is required for this operation.');
  }
  return actor;
}

function parseOptionalNotes(rawValue: unknown): string | undefined {
  if (rawValue === undefined || rawValue === null) {
    return undefined;
  }
  if (typeof rawValue !== 'string') {
    throw new HttpError(400, 'notes must be a string.');
  }
  const trimmed = rawValue.trim();
  if (trimmed.length > 500) {
    throw new HttpError(400, 'notes must be 500 characters or fewer.');
  }
  return trimmed.length > 0 ? trimmed : undefined;
}

export function postStatusStreamTicket(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  try {
    const actor = requireActor(request);
    const issued = issueStatusStreamTicket(actor);
    response.status(201).json(issued);
  } catch (error) {
    next(error);
  }
}

export function authenticateStatusStream(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const rawTicket = typeof request.query.ticket === 'string' ? request.query.ticket.trim() : '';
  if (rawTicket) {
    const actor = consumeStatusStreamTicket(rawTicket);
    if (!actor) {
      response.status(401).json({
        success: false,
        code: 'INVALID_STREAM_TICKET',
        message: 'The live stream ticket is invalid or expired.',
      });
      return;
    }
    (request as RequestWithActor).actor = actor;
    next();
    return;
  }

  attachActorContext(request, response, next);
}

export function getStatusStream(request: Request, response: Response): void {
  subscribeStatusStream(request, response);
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
      if (typeof rawScope !== 'string' || !VALID_STATUS_SCOPES.includes(rawScope as StatusScope)) {
        throw new HttpError(400, 'scope must be one of Administrator, Authorities, or Team.');
      }
      scope = rawScope as StatusScope;
    }

    const includeInactive = request.query.includeInactive === 'true';
    const items = await listStatusTypes(scope, includeInactive);
    response.status(200).json({ count: items.length, items });
  } catch (error) {
    next(error);
  }
}

export async function postStatusType(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = request.body as Record<string, unknown>;
    const rawName = body?.name;
    const rawScope = body?.scope;
    const rawIsActive = body?.isActive;

    if (typeof rawName !== 'string' || rawName.trim().length < 2 || rawName.trim().length > 60) {
      throw new HttpError(400, 'name must be a string between 2 and 60 characters.');
    }
    if (typeof rawScope !== 'string' || !VALID_STATUS_SCOPES.includes(rawScope as StatusScope)) {
      throw new HttpError(400, 'scope must be one of Administrator, Authorities, or Team.');
    }
    if (rawIsActive !== undefined && typeof rawIsActive !== 'boolean') {
      throw new HttpError(400, 'isActive must be a boolean.');
    }

    const created = await createStatusType({
      name: rawName,
      scope: rawScope as StatusScope,
      isActive: rawIsActive as boolean | undefined,
    });
    broadcastStatusChange({
      entityType: 'status_type',
      entityId: created.id,
      changedAt: new Date().toISOString(),
    });
    await writeAudit(request, {
      actionCode: 'status.type.create',
      targetType: 'status_type',
      targetId: String(created.id),
      description: `Created status type "${created.name}" (${created.scope}).`,
      metadata: { name: created.name, scope: created.scope, isActive: created.isActive },
    });
    response.status(201).json(created);
  } catch (error) {
    next(error);
  }
}

export async function patchStatusTypeState(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const statusId = parsePositiveId(request.params.statusId, 'statusId');
    const body = request.body as Record<string, unknown>;
    if (typeof body?.isActive !== 'boolean') {
      throw new HttpError(400, 'isActive must be a boolean.');
    }

    const updated = await updateStatusTypeState(statusId, body.isActive);
    broadcastStatusChange({
      entityType: 'status_type',
      entityId: updated.id,
      changedAt: new Date().toISOString(),
    });
    await writeAudit(request, {
      actionCode: 'status.type.toggle',
      targetType: 'status_type',
      targetId: String(updated.id),
      description: `Set status type "${updated.name}" active=${updated.isActive}.`,
      metadata: { name: updated.name, scope: updated.scope, isActive: updated.isActive },
    });
    response.status(200).json(updated);
  } catch (error) {
    next(error);
  }
}

export async function getDisasterStatuses(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawSource = getOptionalQueryString(request.query.statusSource);
    if (rawSource !== undefined && rawSource !== 'derived' && rawSource !== 'direct') {
      throw new HttpError(400, 'statusSource must be derived or direct.');
    }

    const rawClosure = getOptionalQueryString(request.query.eligibleForClosure);
    let eligibleForClosure: boolean | undefined;
    if (rawClosure !== undefined) {
      if (rawClosure !== 'true' && rawClosure !== 'false') {
        throw new HttpError(400, 'eligibleForClosure must be true or false.');
      }
      eligibleForClosure = rawClosure === 'true';
    }

    const items = await listDisasterStatuses({
      search: getOptionalQueryString(request.query.search),
      severity: getOptionalQueryString(request.query.severity),
      statusSource: rawSource,
      eligibleForClosure,
    });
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
    const actor = requireActor(request);
    const disasterId = parsePositiveId(request.params.disasterId, 'disasterId');
    const disaster = await getDisasterStatusById(disasterId, actor);
    response.status(200).json(disaster);
  } catch (error) {
    next(error);
  }
}

export async function patchDisasterStatus(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = requireActor(request);
    const disasterId = parsePositiveId(request.params.disasterId, 'disasterId');
    const body = request.body as Record<string, unknown>;
    const statusId = parsePositiveId(body?.statusId, 'statusId');

    const result = await updateDisasterStatus(disasterId, statusId, actor);
    broadcastStatusChange({
      entityType: 'disaster',
      entityId: result.entityId,
      changedAt: result.changedAt,
    });
    await writeAudit(request, {
      actionCode: 'status.disaster.update',
      targetType: 'disaster',
      targetId: String(result.entityId),
      description: `Updated disaster #${result.entityId} status from ${result.previousStatus ?? 'Unassigned'} to ${result.newStatus}.`,
      metadata: { previousStatus: result.previousStatus, newStatus: result.newStatus },
    });
    response.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getIncidentList(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const recordedByQuery = request.query.recordedBy;
    const rawRecordedBy =
      typeof recordedByQuery === 'string'
        ? recordedByQuery.trim()
        : Array.isArray(recordedByQuery) && typeof recordedByQuery[0] === 'string'
          ? recordedByQuery[0].trim()
          : '';
    let recordedBy: number | undefined;
    if (rawRecordedBy.length > 0) {
      const parsedRecordedBy = Number(rawRecordedBy);
      if (!Number.isInteger(parsedRecordedBy) || parsedRecordedBy <= 0) {
        throw new HttpError(400, 'recordedBy must be a positive integer.');
      }
      recordedBy = parsedRecordedBy;
    }
    const rawDisasterId = getOptionalQueryString(request.query.disasterId);
    const disasterId =
      rawDisasterId !== undefined ? parsePositiveId(rawDisasterId, 'disasterId') : undefined;

    const actor = requireActor(request);
    const items = await listIncidents(
      {
        recordedBy,
        search: getOptionalQueryString(request.query.search),
        severity: getOptionalQueryString(request.query.severity),
        status: getOptionalQueryString(request.query.status),
        disasterId,
      },
      actor,
    );
    response.status(200).json({ count: items.length, items });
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
    const actor = requireActor(request);
    const incident = await getIncidentProgressById(incidentId, actor);
    response.status(200).json(incident);
  } catch (error) {
    next(error);
  }
}

export async function patchIncidentStatus(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = requireActor(request);
    const incidentId = parsePositiveId(request.params.incidentId, 'incidentId');
    const body = request.body as Record<string, unknown>;
    const statusId = parsePositiveId(body?.statusId, 'statusId');
    const notes = parseOptionalNotes(body?.notes);

    const result = await updateIncidentOperationalStatus(incidentId, { statusId, notes }, actor);
    broadcastStatusChange({
      entityType: 'incident',
      entityId: result.entityId,
      changedAt: result.changedAt,
    });
    await writeAudit(request, {
      actionCode: 'status.incident.update',
      targetType: 'incident',
      targetId: String(result.entityId),
      description: `Updated incident #${result.entityId} status from ${result.previousStatus ?? 'Unassigned'} to ${result.newStatus}.`,
      metadata: { previousStatus: result.previousStatus, newStatus: result.newStatus },
    });
    response.status(200).json(result);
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
    const actor = requireActor(request);
    const items = await listResponderAssignments(userId, actor);
    response.status(200).json({ count: items.length, items });
  } catch (error) {
    next(error);
  }
}

export async function getAuthorityAllocations(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = requireActor(request);
    const rawIncidentId = getOptionalQueryString(request.query.incidentId);
    const incidentId =
      rawIncidentId !== undefined ? parsePositiveId(rawIncidentId, 'incidentId') : undefined;

    const items = await listAuthorityAllocations(actor, incidentId);
    response.status(200).json({ count: items.length, items });
  } catch (error) {
    next(error);
  }
}

export async function patchAllocationStatus(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = requireActor(request);
    const allocationId = parsePositiveId(request.params.allocationId, 'allocationId');
    const body = request.body as Record<string, unknown>;
    const rawStatus = body?.allocationStatus;

    if (
      typeof rawStatus !== 'string' ||
      !VALID_ALLOCATION_STATUSES.includes(rawStatus as AllocationStatusValue)
    ) {
      throw new HttpError(
        400,
        `allocationStatus must be one of ${VALID_ALLOCATION_STATUSES.join(', ')}.`,
      );
    }

    const result = await updateAllocationStatus(
      allocationId,
      rawStatus as AllocationStatusValue,
      actor,
    );
    broadcastStatusChange({
      entityType: 'allocation',
      entityId: result.entityId,
      changedAt: result.changedAt,
    });
    await writeAudit(request, {
      actionCode: 'status.allocation.update',
      targetType: 'allocation',
      targetId: String(result.entityId),
      description: `Updated allocation #${result.entityId} status from ${result.previousStatus ?? 'Unassigned'} to ${result.newStatus}.`,
      metadata: { previousStatus: result.previousStatus, newStatus: result.newStatus },
    });
    response.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function patchTeamAllocationStatus(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = requireActor(request);
    const teamAllocationId = parsePositiveId(request.params.teamAllocationId, 'teamAllocationId');
    const body = request.body as Record<string, unknown>;
    const statusId = parsePositiveId(body?.statusId, 'statusId');
    const notes = parseOptionalNotes(body?.notes);

    const result = await updateTeamAllocationStatus(teamAllocationId, { statusId, notes }, actor);
    broadcastStatusChange({
      entityType: 'team_allocation',
      entityId: result.entityId,
      changedAt: result.changedAt,
    });
    await writeAudit(request, {
      actionCode: 'status.team_allocation.update',
      targetType: 'team_allocation',
      targetId: String(result.entityId),
      description: `Updated team dispatch #${result.entityId} status from ${result.previousStatus ?? 'Unassigned'} to ${result.newStatus}.`,
      metadata: { previousStatus: result.previousStatus, newStatus: result.newStatus },
    });
    response.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
