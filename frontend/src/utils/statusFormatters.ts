import axios from 'axios';
import type { BadgeTone } from '../components/StatusBadge';
import type { AllocationStatusValue, Coordinates } from '../types/status';

export function getErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: unknown } | undefined;
    if (typeof data?.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return fallback;
}

export function formatTimestamp(value: string | null | undefined): string {
  if (!value) {
    return 'N/A';
  }
  const raw = value.trim();
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(raw);
  const normalized = hasZone ? raw : `${raw.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return raw;
  }
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatCoordinates(location: Coordinates | null): string {
  if (!location) {
    return 'Not recorded';
  }
  return `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`;
}

export function getAllocationBadgeTone(status: AllocationStatusValue): BadgeTone {
  switch (status) {
    case 'Active':
      return 'success';
    case 'Accepted':
      return 'info';
    case 'Assigned':
      return 'warning';
    case 'Cancelled':
      return 'danger';
    case 'Released':
      return 'neutral';
  }
}

export function getStatusBadgeTone(statusName: string, eligibleForClosure = false): BadgeTone {
  if (eligibleForClosure) {
    return 'success';
  }
  const key = statusName.trim().toLowerCase();
  if (key === 'closed' || key === 'resolved' || key === 'completed') {
    return 'success';
  }
  if (key === 'critical' || key === 'escalated' || key === 'cancelled' || key === 'rejected') {
    return 'danger';
  }
  if (key === 'monitoring' || key === 'pending' || key === 'reported' || key === 'en route') {
    return 'warning';
  }
  return 'info';
}

export function getSeverityColor(
  severityLevel: string | null | undefined,
  severityColor?: string | null,
): string {
  const explicit = severityColor?.trim();
  if (explicit) {
    return explicit;
  }
  const key = (severityLevel ?? '').trim().toLowerCase();
  if (key.includes('critical') || key.includes('extreme') || key.includes('severe') || key.includes('catastrophic')) {
    return '#991B1B';
  }
  if (key.includes('high') || key.includes('major')) {
    return '#DC2626';
  }
  if (key.includes('medium') || key.includes('moderate')) {
    return '#D97706';
  }
  if (key.includes('low') || key.includes('minor')) {
    return '#2563EB';
  }
  return '#475569';
}
