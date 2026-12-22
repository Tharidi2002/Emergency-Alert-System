import axios from 'axios';
import type { BadgeTone } from '../components/StatusBadge';
import type { AllocationStatusValue, Coordinates } from '../types/status';

export function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { error?: unknown } | undefined;
    if (typeof data?.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export function formatTimestamp(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return parsed.toLocaleString();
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
