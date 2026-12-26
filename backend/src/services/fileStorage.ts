// Saves and reads photos and videos on the separate file server (FR-DR-04).
// Any module can use these functions.

import '../config/env'; // Loads the settings from .env
import { readFileSync } from 'fs';
import path from 'path';
import type { Readable, Writable } from 'stream';
import { Client } from 'basic-ftp';

// Opens a secure connection, does the work, and always closes the connection.
async function withFileServer<T>(work: (client: Client) => Promise<T>): Promise<T> {
  const { FTPS_HOST, FTPS_PORT, FTPS_USER, FTPS_PASSWORD, FTPS_CERT } = process.env;
  if (!FTPS_HOST || !FTPS_USER || !FTPS_PASSWORD || !FTPS_CERT) {
    throw new Error('The FTPS settings are missing from backend/.env.');
  }

  const client = new Client(30000);
  try {
    await client.access({
      host: FTPS_HOST,
      port: Number(FTPS_PORT || 2121),
      user: FTPS_USER,
      password: FTPS_PASSWORD,
      secure: true, // FTPS, not plain FTP
      // Trust only our own server's certificate.
      secureOptions: { ca: readFileSync(FTPS_CERT) },
    });
    return await work(client);
  } finally {
    client.close();
  }
}

// Sends a file to the file server, for example to "incidents/5/photo.jpg".
export async function saveFile(source: Readable, filePath: string): Promise<void> {
  await withFileServer(async (client) => {
    await client.ensureDir(path.posix.dirname(filePath));
    await client.uploadFrom(source, path.posix.basename(filePath));
  });
}

// Reads a file from the file server and writes it to the destination.
export async function readFile(filePath: string, destination: Writable): Promise<void> {
  await withFileServer((client) => client.downloadTo(destination, filePath));
}

// Removes a file from the file server.
export async function deleteFile(filePath: string): Promise<void> {
  await withFileServer((client) => client.remove(filePath));
}
