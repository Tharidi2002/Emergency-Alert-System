import { app } from './app';
import { closeDatabase } from './config/db';
import { closeAuditDatabase } from './modules/module07/config/audit-db';
import { env } from './config/env';
import { closeAllStatusStreams } from './modules/status/status.events';

const server = app.listen(env.PORT, () => {
  console.log(`DMEAS API listening on port ${env.PORT}`);
});

function shutdown(): void {
  closeAllStatusStreams();

  server.close((error) => {
    if (error) {
      console.error('Failed to close the HTTP server cleanly.', error);
      process.exitCode = 1;
    }

    void closeDatabase().catch((databaseError: unknown) => {
      console.error('Failed to close the MySQL pool cleanly.', databaseError);
      process.exitCode = 1;
    });
    void closeAuditDatabase().catch((auditDatabaseError: unknown) => {
      console.error('Failed to close the audit MySQL pool cleanly.', auditDatabaseError);
      process.exitCode = 1;
    });
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
