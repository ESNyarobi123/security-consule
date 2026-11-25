import { apiRequest } from '@/services/api';
import type { VisitorEntry } from '@/services/verify';

export type Appointment = {
  id: string;
  referenceNumber: string;
  visitorName: string;
  hostName?: string | null;
  purpose: string;
  status: string;
  visitKind?: string | null;
  validFrom: string;
  validUntil: string;
  idType?: string | null;
  idNumber?: string | null;
  vehiclePlate?: string | null;
  companyName?: string | null;
  siteCode?: string | null;
};

export type AccessLog = {
  id: string;
  employeeName?: string | null;
  employeeNumber?: string | null;
  entryType: string;
  accessMethod: string;
  recordedAt: string;
  gateCode?: string | null;
  gateName?: string | null;
};

export function getAppointments(siteId: string) {
  return apiRequest<Appointment[]>(
    `/visitors/appointments?siteId=${encodeURIComponent(siteId)}`,
  );
}

export function getEntries(siteId: string) {
  return apiRequest<VisitorEntry[]>(
    `/visitors/entries?siteId=${encodeURIComponent(siteId)}`,
  );
}

export function getStaffAccess(siteId: string, from: string) {
  const query = new URLSearchParams({ siteId, from });
  return apiRequest<AccessLog[]>(`/access/entries?${query.toString()}`);
}

export const readable = (value: string) =>
  value
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());

export const stamp = (value: string) =>
  new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

export function startOfToday(): Date {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return start;
}

export function overlapsToday(from: string, until: string): boolean {
  const start = startOfToday().getTime();
  const end = start + 24 * 60 * 60 * 1000;
  const a = new Date(from).getTime();
  const b = new Date(until).getTime();
  return a < end && b >= start;
}
