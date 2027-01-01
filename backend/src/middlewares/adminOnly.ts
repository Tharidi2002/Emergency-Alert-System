// Lets only administrators continue (BR-02). Use it after "authenticate".

import type { NextFunction, Request, Response } from 'express';

export function adminOnly(request: Request, response: Response, next: NextFunction): void {
  if (request.auth?.role !== 'Administrator') {
    response.status(403).json({ error: 'Only administrators can do this.' });
    return;
  }
  next();
}
