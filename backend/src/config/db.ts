import mysql from 'mysql2/promise';
import { env } from './env';

export type SqlParam = string | number | boolean | Date | null;

const pool = mysql.createPool({
  timezone: 'Z',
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

function ensureDatabaseConfigured(action: string): void {
  if (!env.DB_USER) {
    throw new Error(`DB_USER must be configured before ${action}.`);
  }
}

export async function executeReadQuery<T extends mysql.RowDataPacket[]>(
  sql: string,
  params: ReadonlyArray<SqlParam> = [],
): Promise<T> {
  ensureDatabaseConfigured('querying MySQL');
  const [rows] = await pool.query<T>(sql, [...params]);
  return rows;
}

export async function executeWriteQuery(
  sql: string,
  params: ReadonlyArray<SqlParam> = [],
): Promise<mysql.ResultSetHeader> {
  ensureDatabaseConfigured('writing to MySQL');
  const [result] = await pool.execute<mysql.ResultSetHeader>(sql, [...params]);
  return result;
}

export interface TransactionExecutor {
  queryRead: <T extends mysql.RowDataPacket[]>(
    sql: string,
    params?: ReadonlyArray<SqlParam>,
  ) => Promise<T>;
  queryWrite: (sql: string, params?: ReadonlyArray<SqlParam>) => Promise<mysql.ResultSetHeader>;
}

export async function runInTransaction<T>(
  work: (tx: TransactionExecutor) => Promise<T>,
): Promise<T> {
  ensureDatabaseConfigured('running a MySQL transaction');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const executor: TransactionExecutor = {
      queryRead: async <R extends mysql.RowDataPacket[]>(
        sql: string,
        params: ReadonlyArray<SqlParam> = [],
      ): Promise<R> => {
        const [rows] = await connection.query<R>(sql, [...params]);
        return rows;
      },
      queryWrite: async (
        sql: string,
        params: ReadonlyArray<SqlParam> = [],
      ): Promise<mysql.ResultSetHeader> => {
        const [result] = await connection.execute<mysql.ResultSetHeader>(sql, [...params]);
        return result;
      },
    };
    const outcome = await work(executor);
    await connection.commit();
    return outcome;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function pingDatabase(): Promise<void> {
  ensureDatabaseConfigured('checking MySQL connectivity');
  const [rows] = await pool.query<mysql.RowDataPacket[]>('SELECT 1 AS ok');
  if (rows[0]?.ok !== 1) {
    throw new Error('MySQL health check returned an unexpected result.');
  }
}

export async function closeDatabase(): Promise<void> {
  await pool.end();
}
