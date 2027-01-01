import crypto from 'crypto';
import type { Request, Response } from 'express';
import type { ActorContext } from '../../middlewares/roleContext';

export interface StatusChangeEvent {
  entityType: 'disaster' | 'incident' | 'allocation' | 'team_allocation' | 'status_type';
  entityId: number;
  changedAt: string;
}

interface StreamTicketEntry {
  actor: ActorContext;
  expiresAt: number;
}

const STREAM_TICKET_TTL_MS = 30_000;
const activeClients = new Set<Response>();
const pendingTickets = new Map<string, StreamTicketEntry>();

function pruneExpiredTickets(now = Date.now()): void {
  for (const [token, entry] of pendingTickets.entries()) {
    if (entry.expiresAt <= now) {
      pendingTickets.delete(token);
    }
  }
}

export function issueStatusStreamTicket(actor: ActorContext): {
  ticket: string;
  expiresInSeconds: number;
} {
  const now = Date.now();
  pruneExpiredTickets(now);
  const ticket = crypto.randomBytes(24).toString('hex');
  pendingTickets.set(ticket, {
    actor,
    expiresAt: now + STREAM_TICKET_TTL_MS,
  });
  return {
    ticket,
    expiresInSeconds: Math.floor(STREAM_TICKET_TTL_MS / 1000),
  };
}

export function consumeStatusStreamTicket(ticket: string): ActorContext | null {
  const trimmed = ticket.trim();
  if (!trimmed) {
    return null;
  }
  const entry = pendingTickets.get(trimmed);
  if (!entry) {
    return null;
  }
  pendingTickets.delete(trimmed);
  if (entry.expiresAt <= Date.now()) {
    return null;
  }
  return entry.actor;
}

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
  pendingTickets.clear();
}

export function getActiveStatusStreamCount(): number {
  return activeClients.size;
}
