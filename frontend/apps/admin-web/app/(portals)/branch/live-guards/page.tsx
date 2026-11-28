'use client';

import {
  listLiveLocations,
  listSites,
  type LiveLocation,
  type Site,
} from '@pssms/api-client';
import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BranchShell } from '../_components/BranchShell';
import { formatApiError, formatDateTime } from '../_components/shared';

/** LINDO — how often the table refreshes while the page is open. */
const POLL_MS = 30_000;

/** The site list changes rarely; fetched once per page load. */
let siteRowsCache: Site[] | null = null;

type Row = Record<string, unknown> & {
  attendanceId: string;
  guardName: string | null;
  employeeNumber: string | null;
  siteLabel: string | null;
  status: 'INSIDE' | 'OUTSIDE' | 'UNKNOWN' | 'STALE';
  distance: string;
  lastSeen: string;
  gpsSource: string;
};

function toRow(row: LiveLocation): Row {
  const status: Row['status'] = row.stale
    ? 'STALE'
    : row.geofence === 'INSIDE' || row.geofence === 'OUTSIDE'
      ? row.geofence
      : 'UNKNOWN';
  return {
    attendanceId: row.attendanceId,
    guardName: row.guardName ?? null,
    employeeNumber: row.employeeNumber ?? null,
    siteLabel:
      row.siteCode || row.siteName
        ? [row.siteCode, row.siteName].filter(Boolean).join(' — ')
        : null,
    status,
    distance: row.distanceM != null ? `${Math.round(row.distanceM)} m` : '—',
    lastSeen: row.lastSeenAt ? formatDateTime(row.lastSeenAt) : '—',
    gpsSource: row.gpsSource ?? '—',
  };
}

function StatusCell({ status }: { status: Row['status'] }) {
  const style =
    status === 'INSIDE'
      ? 'bg-emerald-100 text-emerald-800'
      : status === 'OUTSIDE'
        ? 'bg-rose-100 text-rose-800'
        : status === 'STALE'
          ? 'bg-amber-100 text-amber-900'
          : 'bg-slate-100 text-slate-700';
  const label =
    status === 'INSIDE'
      ? 'Inside lindo'
      : status === 'OUTSIDE'
        ? 'Outside lindo'
        : status === 'STALE'
          ? 'No signal'
          : 'Unknown';
  return (
    <span
      className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium ${style}`}
    >
      {label}
    </span>
  );
}

export default function LiveGuardsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [siteId, setSiteId] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const load = useCallback(
    async (mode: 'initial' | 'manual' | 'poll' = 'manual') => {
      if (busyRef.current) return;
      busyRef.current = true;
      if (mode === 'initial') setLoading(true);
      if (mode === 'manual') setRefreshing(true);
      try {
        const [live, siteRows] = await Promise.all([
          listLiveLocations(siteId === 'all' ? undefined : { siteId }),
          siteRowsCache ? Promise.resolve(siteRowsCache) : listSites(),
        ]);
        siteRowsCache = siteRows;
        setSites(siteRows);
        setRows(live.map(toRow));
        setError(null);
      } catch (err) {
        setError(formatApiError(err));
      } finally {
        busyRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [siteId],
  );

  useEffect(() => {
    void load('initial');
  }, [load]);

  useEffect(() => {
    const timer = setInterval(() => void load('poll'), POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  const outside = rows.filter((r) => r.status === 'OUTSIDE').length;

  return (
    <BranchShell
      title="Live guards"
      description="Guards currently on duty, where they were last seen, and whether they are inside the site's LINDO (geofence)."
      actions={
        <button
          type="button"
          onClick={() => void load('manual')}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#e1dfdd] bg-white px-3 py-1.5 text-xs font-medium text-[#323130] shadow-sm hover:bg-[#f3f9fd] disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
          />
          Refresh
        </button>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-xs font-medium text-[#605e5c]">
          Site
          <select
            value={siteId}
            onChange={(e) => setSiteId(e.target.value)}
            className="rounded-lg border border-[#e1dfdd] bg-white px-2 py-1.5 text-xs text-[#323130] shadow-sm"
          >
            <option value="all">All sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </label>
        <span className="text-[11px] text-[#605e5c]">
          Auto-refresh every 30 s
        </span>
        {outside > 0 ? (
          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
            {outside} outside the lindo
          </span>
        ) : null}
      </div>

      {error ? (
        <p className="mb-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {error}
        </p>
      ) : null}

      <LiveGuardTable rows={rows} loading={loading} />

      <p className="mt-2 text-[11px] text-[#605e5c]">
        Position comes from the guard app: a ping every 15 minutes while on
        duty, plus every clock-in, clock-out and alertness confirmation. A live
        GPS fix is required for an Inside/Outside verdict — cached or fallback
        fixes show as Unknown. “No signal” means no fix for more than 30
        minutes.
      </p>
    </BranchShell>
  );
}

function LiveGuardTable({
  rows,
  loading,
}: {
  rows: Row[];
  loading: boolean;
}) {
  if (loading) {
    return <p className="text-xs text-[#605e5c]">Loading…</p>;
  }
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-[#e1dfdd] bg-white p-6 text-center text-xs text-[#605e5c]">
        No guard is on duty right now.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-[#e1dfdd] bg-white shadow-sm">
      <table className="min-w-full text-left text-[13px]">
        <thead className="border-b border-[#edebe9] bg-[#faf9f8] text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8a8886]">
          <tr>
            <th className="px-4 py-2.5">Guard</th>
            <th className="px-4 py-2.5">Site</th>
            <th className="px-4 py-2.5">LINDO</th>
            <th className="px-4 py-2.5">Distance</th>
            <th className="px-4 py-2.5">Last seen</th>
            <th className="px-4 py-2.5">GPS</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f3f2f1]">
          {rows.map((r) => (
            <tr key={r.attendanceId} className="hover:bg-[#f3f9fd]/60">
              <td className="px-4 py-2.5">
                <p className="font-semibold text-[#1b1a19]">
                  {r.guardName ?? 'Unknown guard'}
                </p>
                <p className="font-mono text-[11px] text-[#8a8886]">
                  {r.employeeNumber ?? r.attendanceId.slice(0, 8)}
                </p>
              </td>
              <td className="px-4 py-2.5 text-[#323130]">
                {r.siteLabel ?? '—'}
              </td>
              <td className="px-4 py-2.5">
                <StatusCell status={r.status} />
              </td>
              <td className="px-4 py-2.5 tabular-nums text-[#323130]">
                {r.distance}
              </td>
              <td className="px-4 py-2.5 text-[#605e5c]">{r.lastSeen}</td>
              <td className="px-4 py-2.5 text-[11px] text-[#605e5c]">
                {r.gpsSource}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
