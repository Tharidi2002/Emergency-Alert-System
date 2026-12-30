import mysql from 'mysql2/promise';
import { env } from './env';

export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME || undefined,
  ssl: env.DB_SSL ? { rejectUnauthorized: true } : undefined,
  waitForConnections: true,
  connectionLimit: 5,
  queueLimit: 0,
});

export async function pingDatabase(): Promise<void> {
  if (!env.DB_USER) {
    throw new Error('DB_USER must be configured before checking MySQL connectivity.');
  }

  const [rows] = await pool.query<mysql.RowDataPacket[]>('SELECT 1 AS ok');

  if (rows[0]?.ok !== 1) {
    throw new Error('MySQL health check returned an unexpected result.');
  }
}

export async function closeDatabase(): Promise<void> {
  await pool.end();
}
