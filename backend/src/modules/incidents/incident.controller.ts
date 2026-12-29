import type { NextFunction, Request, Response } from 'express';
import { alertCivilians } from '../emergency-alerts/alert.service';
import { readFile } from '../../services/fileStorage';
import {
  createDisaster,
  getDisaster,
  getDisasters,
  moveReport,
  updateDisaster,
} from './disaster.service';
import { addAttachment, findFile, getAttachments } from './incident.attachments';
import { getAdminNotifications, markViewed, notifyAdmins } from './incident.notifications';
import {
  getDisasterChoices,
  rejectIncident,
  verifyIncident,
  type Classification,
} from './incident.review';
import {
  createIncident,
  getNewIncidents,
  getReportOptions,
  IncidentError,
} from './incident.service';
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
    await notifyAdmins(id, result.incident.name, TEST_USER_ID);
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
    const alert = await alertCivilians(disasterId, TEST_ADMIN_ID); // BR-05
    response.json({ disasterId, message: 'Report verified.', alert });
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

// Sends the list of photos and videos for a report.
export async function listAttachments(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    response.json(await getAttachments(Number(request.params.id)));
  } catch (error) {
    next(error);
  }
}

// Sends one photo or video from the file server to the screen.
// TEMPORARY: anyone can open this. Only admins should, once login is ready.
export async function showAttachment(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const file = await findFile(Number(request.params.fileId));

    // A video player asks for "bytes=500-" when the user skips forward.
    const range = /^bytes=(\d+)-$/.exec(request.get('range') ?? '');
    const start = range && Number(range[1]) < file.size ? Number(range[1]) : 0;
    if (range) {
      response.status(206);
      response.set('Content-Range', `bytes ${start}-${file.size - 1}/${file.size}`);
    }
    response.set({
      'Content-Type': file.mimeType,
      'Content-Length': String(file.size - start),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=3600',
      // Lets our own frontend, which uses another port, show the file.
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    await readFile(file.path, response, start);
    response.end();
  } catch (error) {
    if (response.headersSent) {
      // The user closed the file or skipped forward, so just stop sending.
      response.destroy();
      return;
    }
    for (const header of ['Content-Type', 'Content-Length', 'Content-Range', 'Cache-Control']) {
      response.removeHeader(header);
    }
    next(
      error instanceof IncidentError
        ? error
        : new IncidentError('This file is not available on this computer.', 404),
    );
  }
}

// Saves a disaster that the admin creates without a report.
export async function submitDisaster(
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
    const id = await createDisaster(result.incident, TEST_ADMIN_ID);
    response.status(201).json({ id, message: 'Disaster created.' });
  } catch (error) {
    next(error);
  }
}

// Sends the notifications about new reports to the admin.
// TEMPORARY: anyone can open this. Only admins should, once login is ready.
export async function listNotifications(
  _request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    response.json(await getAdminNotifications());
  } catch (error) {
    next(error);
  }
}

// Remembers that the admin has opened this report.
export async function viewReport(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await markViewed(Number(request.params.id), TEST_ADMIN_ID);
    response.json({ message: 'Report marked as viewed.' });
  } catch (error) {
    next(error);
  }
}

// Sends the list of disasters to the admin.
// TEMPORARY: anyone can open this. Only admins should, once login is ready.
export async function listDisasters(
  _request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    response.json(await getDisasters());
  } catch (error) {
    next(error);
  }
}

// Sends one disaster and the reports that belong to it.
// TEMPORARY: anyone can open this. Only admins should, once login is ready.
export async function showDisaster(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    response.json(await getDisaster(Number(request.params.id)));
  } catch (error) {
    next(error);
  }
}

// Saves the admin's changes to a disaster.
// TEMPORARY: anyone can use this. Only admins should, once login is ready.
export async function editDisaster(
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
    await updateDisaster(Number(request.params.id), result.incident);
    response.json({ message: 'Disaster updated.' });
  } catch (error) {
    next(error);
  }
}

// Moves a report to another disaster.
// TEMPORARY: anyone can use this. Only admins should, once login is ready.
export async function changeReportDisaster(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const disasterId: unknown = request.body.disasterId;
  if (typeof disasterId !== 'number' || !Number.isInteger(disasterId)) {
    response.status(400).json({ error: 'Please choose a disaster.' });
    return;
  }

  try {
    await moveReport(Number(request.params.id), disasterId, TEST_ADMIN_ID);
    response.json({ message: 'Report moved.' });
  } catch (error) {
    next(error);
  }
}
