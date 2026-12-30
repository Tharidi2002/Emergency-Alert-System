import type { NextFunction, Request, Response } from 'express';
import { alertCivilians } from '../emergency-alerts/alert.service';
import { getUserId, writeAudit } from '../../services/currentUser';
import { readFile } from '../../services/fileStorage';
import {
  createDisaster,
  getDisaster,
  getDisasters,
  moveReport,
  updateDisaster,
} from './disaster.service';
import { createFileLink, isFileLinkValid } from './fileLink';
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
    const userId = getUserId(request);
    const id = await createIncident(result.incident, userId);
    await notifyAdmins(id, result.incident.name, userId);
    await writeAudit(request, {
      actionCode: 'incident.report',
      targetType: 'incident',
      targetId: String(id),
    });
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
    const adminId = getUserId(request);
    const disasterId = await verifyIncident(Number(request.params.id), choice, adminId);
    await writeAudit(request, {
      actionCode: 'incident.verify',
      targetType: 'incident',
      targetId: String(request.params.id),
      metadata: { disasterId },
    });
    const alert = await alertCivilians(disasterId, adminId); // BR-05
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
  const reason = typeof request.body?.reason === 'string' ? request.body.reason : '';

  try {
    await rejectIncident(Number(request.params.id), reason, getUserId(request));
    await writeAudit(request, {
      actionCode: 'incident.reject',
      targetType: 'incident',
      targetId: String(request.params.id),
      metadata: { reason },
    });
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
      getUserId(request),
    );
    response.status(201).json({ id, message: 'File uploaded.' });
  } catch (error) {
    next(error);
  }
}

// Sends the list of photos and videos for a report, each with a temporary link.
export async function listAttachments(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const files = await getAttachments(Number(request.params.id));
    response.json(files.map((file) => ({ ...file, link: createFileLink(file.id) })));
  } catch (error) {
    next(error);
  }
}

// Sends one photo or video from the file server to the screen.
// There is no login check here. The temporary link shows that an admin asked for the file.
export async function showAttachment(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const fileId = Number(request.params.fileId);
  if (!isFileLinkValid(fileId, request.query.expires, request.query.signature)) {
    response.status(403).json({ error: 'This link has expired. Please refresh the page.' });
    return;
  }

  try {
    const file = await findFile(fileId);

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
    const id = await createDisaster(result.incident, getUserId(request));
    await writeAudit(request, {
      actionCode: 'disaster.create',
      targetType: 'disaster',
      targetId: String(id),
    });
    response.status(201).json({ id, message: 'Disaster created.' });
  } catch (error) {
    next(error);
  }
}

// Sends the notifications about new reports to the admin.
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
    await markViewed(Number(request.params.id), getUserId(request));
    response.json({ message: 'Report marked as viewed.' });
  } catch (error) {
    next(error);
  }
}

// Sends the list of disasters to the admin.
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
    await writeAudit(request, {
      actionCode: 'disaster.update',
      targetType: 'disaster',
      targetId: String(request.params.id),
      metadata: { ...result.incident },
    });
    response.json({ message: 'Disaster updated.' });
  } catch (error) {
    next(error);
  }
}

// Moves a report to another disaster.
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
    await moveReport(Number(request.params.id), disasterId, getUserId(request));
    await writeAudit(request, {
      actionCode: 'incident.move',
      targetType: 'incident',
      targetId: String(request.params.id),
      metadata: { disasterId },
    });
    response.json({ message: 'Report moved.' });
  } catch (error) {
    next(error);
  }
}
