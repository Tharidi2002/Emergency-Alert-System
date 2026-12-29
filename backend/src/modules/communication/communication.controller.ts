import type { Request, Response } from 'express';
import { readDisasterChatRoom } from './communication.service';

// Keep unfinished endpoints explicit instead of returning success-shaped placeholders.
export function communicationNotImplemented(_request: Request, response: Response): void {
  response.status(501).json({ error: 'Communication endpoint not implemented' });
}

export async function getDisasterChatRoom(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
): Promise<void> {
  try {
    const room = await readDisasterChatRoom(request.params.diId);
    response.status(200).json(room);
  } catch (error) {
    next(error);
  }
}
