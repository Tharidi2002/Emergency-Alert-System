// Makes temporary links to photos and videos.
// A picture on a page cannot send login details, so the link itself proves it came from us.

import { createHmac, timingSafeEqual } from 'crypto';
import { env } from '../../config/env';

const VALID_FOR = 60 * 60 * 1000; // 1 hour

// Only our server knows the secret, so nobody else can make a correct signature.
function sign(fileId: number, expires: number): string {
  return createHmac('sha256', env.AUTH_TOKEN_SECRET)
    .update(`file:${fileId}:${expires}`)
    .digest('hex');
}

export function createFileLink(fileId: number): string {
  const expires = Date.now() + VALID_FOR;
  return `/incidents/attachments/${fileId}?expires=${expires}&signature=${sign(fileId, expires)}`;
}

export function isFileLinkValid(fileId: number, expires: unknown, signature: unknown): boolean {
  if (typeof expires !== 'string' || typeof signature !== 'string') return false;
  if (!(Number(expires) > Date.now())) return false;

  const expected = Buffer.from(sign(fileId, Number(expires)));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
