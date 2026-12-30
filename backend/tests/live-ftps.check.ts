// Checks the real file server: saves a small file, reads it back, and deletes it.

import { Readable, Writable } from 'stream';
import { deleteFile, readFile, saveFile } from '../src/services/fileStorage';

const TEST_FILE = 'test/connection-check.txt';
const TEXT = 'DMEAS file server test';

async function checkFileServer(): Promise<void> {
  await saveFile(Readable.from([Buffer.from(TEXT)]), TEST_FILE);

  const parts: Buffer[] = [];
  const destination = new Writable({
    write(part: Buffer, _encoding, done): void {
      parts.push(part);
      done();
    },
  });
  await readFile(TEST_FILE, destination);
  await deleteFile(TEST_FILE);

  if (Buffer.concat(parts).toString() !== TEXT) {
    throw new Error('The file that came back was different.');
  }
  console.log('File server check succeeded: saved, read and deleted a test file.');
}

void checkFileServer().catch((error: unknown) => {
  console.error('File server check failed.', error);
  process.exitCode = 1;
});
