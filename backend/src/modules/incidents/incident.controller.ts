import type { NextFunction, Request, Response } from 'express';
import { addAttachment } from './incident.attachments';
import {
  getDisasterChoices,
  rejectIncident,
  verifyIncident,
  type Classification,
} from './incident.review';
import { createIncident, getNewIncidents, getReportOptions } from './incident.service';
import { validateIncident } from './incident.validation';

// TEMPORARY: the TEST accounts. Replace with the logged-in user when login is ready.
const TEST_USER_ID = 1; // TEST_civilian
const TEST_ADMIN_ID = 2; // TEST_admin

// Saves a new incident report.
export async function submitIncident(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const result = validateIncident(request.body);
  if (!result.valid) {
    response.status(400).json({ error: 'Please check the form.', details: result.errors });
    return;
  }

  try {
    const id = await createIncident(result.incident, TEST_USER_ID);
    response.status(201).json({ id, message: 'Incident report submitted.' });
  } catch (error) {
    // Pass the error to the team's shared errorHandler.
    next(error);
  }
}

// Sends the disaster types and severity levels to the form.
export async function listReportOptions(
  _request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    response.json(await getReportOptions());
  } catch (error) {
    next(error);
  }
}

// Sends the list of new reports to the admin.
// TEMPORARY: anyone can open this. Only admins should, once login is ready.
export async function listNewIncidents(
  _request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    response.json(await getNewIncidents());
  } catch (error) {
    next(error);
  }
}

// Sends the existing disasters to the admin's Verify box.
export async function listDisasterChoices(
  _request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    response.json(await getDisasterChoices());
  } catch (error) {
    next(error);
  }
}

// Checks the admin's choice before it is used. Returns null if it is not correct.
function readClassification(body: unknown): Classification | null {
  const data = (body ?? {}) as Record<string, unknown>;
  if (
    data.kind === 'new' &&
    typeof data.disasterName === 'string' &&
    Number.isInteger(data.severityLevelId)
  ) {
    return {
      kind: 'new',
      disasterName: data.disasterName,
      severityLevelId: data.severityLevelId as number,
    };
  }
  if (data.kind === 'existing' && Number.isInteger(data.disasterId)) {
    return { kind: 'existing', disasterId: data.disasterId as number };
  }
  return null;
}

// Accepts a report and links it to a disaster.
export async function verifyReport(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const choice = readClassification(request.body);
  if (!choice) {
    response.status(400).json({ error: 'Please choose a new or an existing disaster.' });
    return;
  }

  try {
    const disasterId = await verifyIncident(Number(request.params.id), choice, TEST_ADMIN_ID);
    response.json({ disasterId, message: 'Report verified.' });
  } catch (error) {
    next(error);
  }
}

// Rejects a report and saves the reason.
export async function rejectReport(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const reason: unknown = request.body?.reason;

  try {
    await rejectIncident(
      Number(request.params.id),
      typeof reason === 'string' ? reason : '',
      TEST_ADMIN_ID,
    );
    response.json({ message: 'Report rejected.' });
  } catch (error) {
    next(error);
  }
}

// Receives one photo or video for a report. The file itself is the request body.
export async function uploadAttachment(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = await addAttachment(
      Number(request.params.id),
      {
        fileName: decodeURIComponent(request.get('x-file-name') || 'file'),
        mimeType: (request.get('content-type') ?? '').split(';')[0],
        size: Number(request.get('content-length') ?? 0),
      },
      request,
      TEST_USER_ID,
    );
    response.status(201).json({ id, message: 'File uploaded.' });
  } catch (error) {
    next(error);
  }
}
