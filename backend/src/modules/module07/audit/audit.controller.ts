import type { Request, Response, NextFunction } from 'express';
import { findAuditLogs } from './audit.repository';

export async function getAuditLogs(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const limit = parseQueryInteger(request.query.limit, 100, 1, 500);
    const offset = parseQueryInteger(request.query.offset, 0, 0, Number.MAX_SAFE_INTEGER);
    const logs = await findAuditLogs(limit, offset);

    response.status(200).json({
      success: true,
      data: logs,
      pagination: { limit, offset, count: logs.length },
    });
  } catch (error) {
    next(error);
  }
}

function parseQueryInteger(
  value: unknown,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  if (value === undefined) {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error('Audit log pagination values are invalid.');
  }

  return parsed;
}
