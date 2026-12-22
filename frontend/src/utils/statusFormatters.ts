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

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString();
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
