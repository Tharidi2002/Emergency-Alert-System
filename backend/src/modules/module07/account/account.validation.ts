import type { NextFunction, Request, Response } from 'express';

export interface DeletionConfirmationRequest {
  confirmationToken: string;
}

export function validateDeletionConfirmation(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const confirmationToken =
    typeof req.body?.confirmationToken === 'string' ? req.body.confirmationToken.trim() : '';

  if (!confirmationToken) {
    res.status(400).json({
      success: false,
      message: 'A deletion confirmation token is required.',
    });
    return;
  }

  req.body = { confirmationToken } satisfies DeletionConfirmationRequest;
  next();
}
