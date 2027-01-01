import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../../../config/env';
import type { AuthenticatedUser, UserRole } from './auth.types';

interface TokenPayload extends AuthenticatedUser {
  exp: number;
}

interface DeletionConfirmationPayload {
  purpose: 'account-deletion';
  userId: number;
  exp: number;
}

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function sign(value: string): string {
  return createHmac('sha256', env.AUTH_TOKEN_SECRET).update(value).digest('base64url');
}

export function createAccessToken(user: AuthenticatedUser): string {
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    ...user,
    exp: Math.floor(Date.now() / 1000) + env.AUTH_TOKEN_TTL_SECONDS,
  });

  return `${header}.${payload}.${sign(`${header}.${payload}`)}`;
}

export function verifyAccessToken(token: string): AuthenticatedUser {
  const parts = token.split('.');

  if (parts.length !== 3) {
    throw new Error('Malformed access token.');
  }

  const [header, payload, signature] = parts;
  const expectedSignature = sign(`${header}.${payload}`);
  const receivedSignature = Buffer.from(signature);
  const calculatedSignature = Buffer.from(expectedSignature);

  if (
    receivedSignature.length !== calculatedSignature.length ||
    !timingSafeEqual(receivedSignature, calculatedSignature)
  ) {
    throw new Error('Invalid access token signature.');
  }

  const decodedHeader = JSON.parse(Buffer.from(header, 'base64url').toString()) as {
    alg?: string;
    typ?: string;
  };
  const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Partial<TokenPayload>;

  if (
    decodedHeader.alg !== 'HS256' ||
    decodedHeader.typ !== 'JWT' ||
    typeof decoded.userId !== 'number' ||
    typeof decoded.username !== 'string' ||
    !isUserRole(decoded.role) ||
    (decoded.authorityTypeId !== null && typeof decoded.authorityTypeId !== 'number') ||
    typeof decoded.exp !== 'number' ||
    decoded.exp <= Math.floor(Date.now() / 1000)
  ) {
    throw new Error('Invalid access token payload.');
  }

  return {
    userId: decoded.userId,
    username: decoded.username,
    role: decoded.role,
    authorityTypeId: decoded.authorityTypeId,
  };
}

export function createDeletionConfirmationToken(userId: number): string {
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    purpose: 'account-deletion',
    userId,
    exp: Math.floor(Date.now() / 1000) + 900,
  });

  return `${header}.${payload}.${sign(`${header}.${payload}`)}`;
}

export function verifyDeletionConfirmationToken(token: string): number {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed deletion confirmation token.');
  }

  const [header, payload, signature] = parts;
  const expectedSignature = sign(`${header}.${payload}`);
  const receivedSignature = Buffer.from(signature);
  const calculatedSignature = Buffer.from(expectedSignature);

  if (
    receivedSignature.length !== calculatedSignature.length ||
    !timingSafeEqual(receivedSignature, calculatedSignature)
  ) {
    throw new Error('Invalid deletion confirmation token signature.');
  }

  const decodedHeader = JSON.parse(Buffer.from(header, 'base64url').toString()) as {
    alg?: string;
    typ?: string;
  };
  const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Partial<
    DeletionConfirmationPayload
  >;

  if (
    decodedHeader.alg !== 'HS256' ||
    decodedHeader.typ !== 'JWT' ||
    decoded.purpose !== 'account-deletion' ||
    typeof decoded.userId !== 'number' ||
    typeof decoded.exp !== 'number' ||
    decoded.exp <= Math.floor(Date.now() / 1000)
  ) {
    throw new Error('Invalid deletion confirmation token payload.');
  }

  return decoded.userId;
}

function isUserRole(value: unknown): value is UserRole {
  return (
    value === 'Administrator' ||
    value === 'Civilian' ||
    value === 'Government_Officer' ||
    value === 'Emergency_Team'
  );
}
