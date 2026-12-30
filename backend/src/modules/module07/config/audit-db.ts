import mysql from 'mysql2/promise';
import { env } from '../../../config/env';

export const auditPool = mysql.createPool({
  host: env.AUDIT_DB_HOST,
  port: env.AUDIT_DB_PORT,
  user: env.AUDIT_DB_USER,
  password: env.AUDIT_DB_PASSWORD,
  database: env.AUDIT_DB_NAME,
  ssl: env.AUDIT_DB_SSL ? { rejectUnauthorized: true } : undefined,
  waitForConnections: true,
  connectionLimit: 5,
  queueLimit: 0,
});

export async function closeAuditDatabase(): Promise<void> {
  await auditPool.end();
}
