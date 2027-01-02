import dotenv from 'dotenv';

dotenv.config();

function parseInteger(name: string, value: string | undefined, fallback: number): number {
  const parsed = value === undefined || value === '' ? fallback : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`${name} must be an integer between 1 and 65535.`);
  }
  return parsed;
}

function parseBoolean(name: string, value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') {
    return fallback;
  }
  if (value.toLowerCase() === 'true') {
    return true;
  }
  if (value.toLowerCase() === 'false') {
    return false;
  }
  throw new Error(`${name} must be either "true" or "false".`);
}

function parseOriginList(
  name: string,
  value: string | undefined,
  fallback: string[],
): string[] {
  const entries = value === undefined || value.trim() === '' ? fallback : value.split(',');
  return [...new Set(entries.map((entry) => {
    let url: URL;
    try {
      url = new URL(entry.trim());
    } catch {
      throw new Error(`${name} must contain valid HTTP(S) origins.`);
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error(`${name} must contain valid HTTP(S) origins.`);
    }
    return url.origin;
  }))];
}

const nodeEnv = process.env.NODE_ENV || 'development';
if (!['development', 'test', 'production'].includes(nodeEnv)) {
  throw new Error('NODE_ENV must be development, test, or production.');
}

export const env = {
  PORT: parseInteger('PORT', process.env.PORT, 5000),
  NODE_ENV: nodeEnv,
  DB_HOST: process.env.DB_HOST || 'localhost',
  DB_PORT: parseInteger('DB_PORT', process.env.DB_PORT, 3306),
  DB_USER: process.env.DB_USER || '',
  DB_PASSWORD: process.env.DB_PASSWORD || '',
  DB_NAME: process.env.DB_NAME || '',
  DB_SSL: parseBoolean('DB_SSL', process.env.DB_SSL, true),
  FIREBASE_KEY_FILE: process.env.FIREBASE_KEY_FILE || '', // Full path of the private key file
  AUTH_TOKEN_SECRET: process.env.AUTH_TOKEN_SECRET || 'development-only-change-me',
  AUTH_TOKEN_TTL_SECONDS: parseInteger(
    'AUTH_TOKEN_TTL_SECONDS',
    process.env.AUTH_TOKEN_TTL_SECONDS,
    3600,
  ),
  SOCKET_CORS_ORIGINS: parseOriginList(
    'SOCKET_CORS_ORIGINS',
    process.env.SOCKET_CORS_ORIGINS,
    nodeEnv === 'production' ? [] : ['http://localhost:8081', 'http://localhost:19006'],
  ),
  AUDIT_DB_HOST: process.env.AUDIT_DB_HOST || process.env.DB_HOST || 'localhost',
  AUDIT_DB_PORT: parseInteger(
    'AUDIT_DB_PORT',
    process.env.AUDIT_DB_PORT || process.env.DB_PORT,
    3306,
  ),
  AUDIT_DB_USER: process.env.AUDIT_DB_USER || process.env.DB_USER || '',
  AUDIT_DB_PASSWORD: process.env.AUDIT_DB_PASSWORD || process.env.DB_PASSWORD || '',
  AUDIT_DB_NAME: process.env.AUDIT_DB_NAME || 'dmeas_audit',
  AUDIT_DB_SSL: parseBoolean('AUDIT_DB_SSL', process.env.AUDIT_DB_SSL || process.env.DB_SSL, true),
};
