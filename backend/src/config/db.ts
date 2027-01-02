import mysql, { type PoolConnection } from 'mysql2/promise';
import type { ExecuteValues } from 'mysql2';
import { env } from './env';

export type SqlParam = string | number | boolean | Date | null;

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

function ensureDatabaseConfigured(action: string): void {
  if (!env.DB_USER) {
    throw new Error(`DB_USER must be configured before ${action}.`);
  }
}

export async function pingDatabase(): Promise<void> {
  ensureDatabaseConfigured('checking MySQL connectivity');
  const [rows] = await pool.query<mysql.RowDataPacket[]>('SELECT 1 AS ok');
  if (rows[0]?.ok !== 1) {
    throw new Error('MySQL health check returned an unexpected result.');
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
  return runDatabaseTransaction(() => pool.getConnection(), async (connection) => {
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
    return work(executor);
  });
}

export async function closeDatabase(): Promise<void> {
  await pool.end();
}
