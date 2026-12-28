import type { Request, Response } from 'express';

// Stage 1 reserves the API contract; feature behavior is implemented in later stages.
export function communicationNotImplemented(_request: Request, response: Response): void {
  response.status(501).json({ error: 'Communication endpoint not implemented' });
}
