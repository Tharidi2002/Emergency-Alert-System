import type { Request, Response } from 'express';

export interface StatusChangeEvent {
  entityType: 'disaster' | 'incident' | 'allocation' | 'team_allocation' | 'status_type';
  entityId: number;
  changedAt: string;
}

const activeClients = new Set<Response>();

export function subscribeStatusStream(request: Request, response: Response): void {
  response.setHeader('Content-Type', 'text/event-stream');
  response.setHeader('Cache-Control', 'no-cache, no-transform');
  response.setHeader('Connection', 'keep-alive');
  response.setHeader('X-Accel-Buffering', 'no');
  response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  response.flushHeaders();

  activeClients.add(response);
  response.write(`event: connected\ndata: ${JSON.stringify({ status: 'live' })}\n\n`);

  const heartbeat = setInterval(() => {
    if (!response.writableEnded) {
      response.write(': keep-alive\n\n');
    }
  }, 25000);
  heartbeat.unref();

  request.on('close', () => {
    clearInterval(heartbeat);
    activeClients.delete(response);
  });
}

export function broadcastStatusChange(payload: StatusChangeEvent): void {
  if (activeClients.size === 0) {
    return;
  }

  const message = `event: status-updated\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of activeClients) {
    if (client.writableEnded) {
      activeClients.delete(client);
      continue;
    }
    client.write(message);
  }
}

export function closeAllStatusStreams(): void {
  for (const client of activeClients) {
    if (!client.writableEnded) {
      client.end();
    }
  }
  activeClients.clear();
}

export function getActiveStatusStreamCount(): number {
  return activeClients.size;
}
