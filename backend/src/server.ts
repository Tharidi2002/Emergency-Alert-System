import { createServer } from 'node:http';
import { app } from './app';
import { closeDatabase } from './config/db';
import { env } from './config/env';
import {
  attachCommunicationSocket,
  closeCommunicationSocket,
} from './modules/communication/communication.socket';

const server = createServer(app);
attachCommunicationSocket(server);
server.listen(env.PORT, () => {
  console.log(`DMEAS API listening on port ${env.PORT}`);
});

let isShuttingDown = false;

function shutdown(): void {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  closeCommunicationSocket(() => {
    void closeDatabase().catch((databaseError: unknown) => {
      console.error('Failed to close the MySQL pool cleanly.', databaseError);
      process.exitCode = 1;
    });
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
