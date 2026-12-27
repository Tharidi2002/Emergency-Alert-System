// Photos and videos that civilians add to a report (US-DR-002).

import { randomUUID } from 'crypto';
import { Transform, type Readable } from 'stream';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import { deleteFile, saveFile } from '../../services/fileStorage';
import { IncidentError } from './incident.service';

const MAX_FILES = 5;
const MAX_SIZE_MB = 50;
const MAX_BYTES = MAX_SIZE_MB * 1024 * 1024;

// The file types we accept, and the ending each one gets (NFR-SEC-06).
const ALLOWED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

export interface UploadInfo {
  fileName: string;
  mimeType: string;
  size: number;
}

// Checks that the report belongs to this user and has room for another file.
async function checkReport(incidentId: number, userId: number): Promise<void> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT (SELECT COUNT(*) FROM incident_attachments a
             WHERE a.IN_ID = i.IN_ID AND a.UploadStatus <> 'Failed') AS fileCount
     FROM incidents i
     WHERE i.IN_ID = ? AND i.RecordedBy = ? AND i.IsDeleted = 0`,
    [incidentId, userId],
  );
  if (rows.length === 0) {
    throw new IncidentError('This report was not found.', 404);
  }
  if (rows[0].fileCount >= MAX_FILES) {
    throw new IncidentError(`A report can have up to ${MAX_FILES} files.`, 400);
  }
}

// Sends the file to the file server while it is arriving, and returns its real size.
async function sendToFileServer(source: Readable, filePath: string): Promise<number> {
  let size = 0;
  const counter = new Transform({
    transform(part: Buffer, _encoding, done): void {
      size += part.length;
      // Stop if the file is bigger than it claimed to be.
      done(size > MAX_BYTES ? new Error('The file is too big.') : null, part);
    },
  });
  // If the user's connection drops, stop the upload too.
  source.on('close', () => {
    if (!source.readableEnded) counter.destroy(new Error('The connection was lost.'));
  });

  try {
    await saveFile(source.pipe(counter), filePath);
    return size;
  } catch (error) {
    source.unpipe(counter);
    source.resume();
    throw error;
  }
}

// Uploads one file for a report, and returns its new ID.
export async function addAttachment(
  incidentId: number,
  info: UploadInfo,
  source: Readable,
  userId: number,
): Promise<number> {
  const ending = ALLOWED_TYPES[info.mimeType];
  if (!ending) {
    throw new IncidentError('Only photos and videos can be uploaded.', 415);
  }
  if (info.size > MAX_BYTES) {
    throw new IncidentError(`Each file must be ${MAX_SIZE_MB} MB or smaller.`, 413);
  }
  await checkReport(incidentId, userId);

  // A random name, so two files can never replace each other.
  const filePath = `incidents/${incidentId}/${randomUUID()}.${ending}`;
  const fileType = info.mimeType.startsWith('image/') ? 'Image' : 'Video';

  // "Pending" is saved first, so the admin can see that a file is on its way.
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO incident_attachments
       (IN_ID, FileName, FilePath, FileType, FileSize, MimeType, UploadStatus, UploadedBy)
     VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?)`,
    [incidentId, info.fileName.slice(0, 300), filePath, fileType, info.size, info.mimeType, userId],
  );

  try {
    const size = await sendToFileServer(source, filePath);
    await pool.query(
      `UPDATE incident_attachments SET UploadStatus = 'Uploaded', FileSize = ? WHERE AT_ID = ?`,
      [size, result.insertId],
    );
    return result.insertId;
  } catch (error) {
    console.error('A file could not be uploaded.', error);
    // The report stays safe. Only this file is marked as failed (NFR-REL-03).
    await pool.query(`UPDATE incident_attachments SET UploadStatus = 'Failed' WHERE AT_ID = ?`, [
      result.insertId,
    ]);
    await deleteFile(filePath).catch(() => undefined); // Remove a half-sent file, if any
    throw new IncidentError('The report is saved, but this file could not be uploaded.', 502);
  }
}

// A photo or video in the list the admin sees.
export interface AttachmentSummary {
  id: number;
  name: string;
  type: 'Image' | 'Video' | 'Other';
  status: 'Pending' | 'Uploaded' | 'Failed';
}

// Gets the list of files for a report. It only reads.
export async function getAttachments(incidentId: number): Promise<AttachmentSummary[]> {
  const [rows] = await pool.query<(AttachmentSummary & RowDataPacket)[]>(
    `SELECT AT_ID AS id, FileName AS name, FileType AS type, UploadStatus AS status
     FROM incident_attachments
     WHERE IN_ID = ?
     ORDER BY AT_ID`,
    [incidentId],
  );
  return rows;
}

export interface StoredFile {
  path: string;
  mimeType: string;
  size: number;
}

// Finds where one uploaded file is kept on the file server.
export async function findFile(attachmentId: number): Promise<StoredFile> {
  const [rows] = await pool.query<(StoredFile & RowDataPacket)[]>(
    `SELECT FilePath AS path, MimeType AS mimeType, FileSize AS size
     FROM incident_attachments
     WHERE AT_ID = ? AND UploadStatus = 'Uploaded'`,
    [attachmentId],
  );
  if (rows.length === 0) {
    throw new IncidentError('This file was not found.', 404);
  }
  return rows[0];
}
