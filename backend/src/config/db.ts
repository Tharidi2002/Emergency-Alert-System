import mysql, { type PoolConnection } from 'mysql2/promise';
import type { ExecuteValues } from 'mysql2';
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

export interface TransactionConnection {
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  release(): void;
}

// Keep SQL values separate from the statement so every caller uses prepared parameters.
export async function executeParameterizedQuery<T>(
  execute: (sql: string, values: ExecuteValues[]) => Promise<T>,
  sql: string,
  values: readonly ExecuteValues[] = [],
): Promise<T> {
  return execute(sql, [...values]);
}

export async function executeDatabaseQuery<T extends mysql.QueryResult>(
  sql: string,
  values: readonly ExecuteValues[] = [],
): Promise<T> {
  return executeParameterizedQuery(
    async (statement, parameters) => {
      const [result] = await pool.execute<T>(statement, parameters);
      return result;
    },
    sql,
    values,
  );
}

// Isolate transaction sequencing so it can be tested without connecting to MySQL.
export async function runDatabaseTransaction<T, TConnection extends TransactionConnection>(
  getConnection: () => Promise<TConnection>,
  operation: (connection: TConnection) => Promise<T>,
): Promise<T> {
  const connection = await getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const result = await operation(connection);
    await connection.commit();
    return result;
  } catch (operationError) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        throw new AggregateError(
          [operationError, rollbackError],
          'Database transaction failed and rollback could not complete.',
        );
      }
    }

    throw operationError;
  } finally {
    connection.release();
  }
}

export function withDatabaseTransaction<T>(
  operation: (connection: PoolConnection) => Promise<T>,
): Promise<T> {
  return runDatabaseTransaction(() => pool.getConnection(), operation);
}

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
