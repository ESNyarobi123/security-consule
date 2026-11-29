'use client';

import {
  listGuards,
  listOffDays,
  setOffDays,
  type Guard,
  type OffDay,
} from '@pssms/api-client';
import { CalendarDays, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BranchShell } from '../_components/BranchShell';
import { formatApiError, formatDateTime } from '../_components/shared';

const MAX_OFF_DAYS = 4;

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function OffDaysPage() {
  const [guards, setGuards] = useState<Guard[]>([]);
  const [guardId, setGuardId] = useState('');
  const [month, setMonth] = useState(currentMonth());
  const [selected, setSelected] = useState<number[]>([]);
  const [rows, setRows] = useState<OffDay[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const daysInMonth = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    return y && m ? new Date(Date.UTC(y, m, 0)).getUTCDate() : 31;
  }, [month]);

  useEffect(() => {
    void listGuards()
      .then((g) => {
        setGuards(g);
        setGuardId((prev) => prev || g[0]?.id || '');
      })
      .catch((e) => setError(formatApiError(e)));
  }, []);

  const load = useCallback(async () => {
    if (!guardId) return;
    setLoading(true);
    setError(null);
    try {
      const list = await listOffDays({ month, guardId });
      setRows(list);
      setSelected(list.map((r) => Number(r.date.slice(8, 10))));
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setLoading(false);
    }
  }, [guardId, month]);

  useEffect(() => {
    void load();
  }, [load]);

  function toggle(day: number) {
    setSelected((prev) => {
      if (prev.includes(day)) return prev.filter((d) => d !== day);
      if (prev.length >= MAX_OFF_DAYS) return prev;
      return [...prev, day].sort((a, b) => a - b);
    });
  }

  async function save() {
    if (!guardId) return;
    setSaving(true);
    setError(null);
    setInfo(null);
    try {
      await setOffDays({ guardId, month, days: selected });
      setInfo(
        `Saved ${selected.length} off day${selected.length === 1 ? '' : 's'} for ${month}.`,
      );
      await load();
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <BranchShell
      title="Off days"
      description="Dated rest days per guard. At most 4 per calendar month; the roster refuses to place a guard on a shift that overlaps one."
      actions={
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#e1dfdd] bg-white px-3 py-1.5 text-xs font-medium text-[#323130] shadow-sm hover:bg-[#f3f9fd] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      }
    >
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-[#605e5c]">
          Guard
          <select
            className="mt-1 block rounded-lg border border-[#e1dfdd] bg-white px-2 py-1.5 text-xs text-[#323130] shadow-sm"
            value={guardId}
            onChange={(e) => setGuardId(e.target.value)}
          >
            <option value="">Select guard…</option>
            {guards.map((g) => (
              <option key={g.id} value={g.id}>
                {g.employeeNumber}
                {g.fullName ? ` — ${g.fullName}` : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-[#605e5c]">
          Month
          <input
            type="month"
            className="mt-1 block rounded-lg border border-[#e1dfdd] bg-white px-2 py-1.5 text-xs text-[#323130] shadow-sm"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </label>
        <span className="rounded-full bg-[#eff6fc] px-2 py-0.5 text-[11px] font-semibold text-[#0067b8] ring-1 ring-[#c7e0f4]">
          {selected.length}/{MAX_OFF_DAYS} used
        </span>
      </div>

      {error ? (
        <p className="mb-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {error}
        </p>
      ) : null}
      {info ? (
        <p className="mb-3 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          {info}
        </p>
      ) : null}

      <div className="rounded-xl border border-[#e1dfdd] bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-[#0078d4]" />
          <p className="text-[13px] font-semibold text-[#1b1a19]">
            Pick up to {MAX_OFF_DAYS} days in {month}
          </p>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const active = selected.includes(day);
            return (
              <button
                key={day}
                type="button"
                onClick={() => toggle(day)}
                className={`rounded-md py-2 text-[12px] font-medium transition ${
                  active
                    ? 'bg-[#0078d4] text-white'
                    : 'bg-[#faf9f8] text-[#323130] hover:bg-[#eff6fc]'
                }`}
              >
                {day}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || !guardId}
            className="rounded-lg bg-[#0078d4] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#0067b8] disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save off days'}
          </button>
        </div>
      </div>

      {rows.length > 0 ? (
        <p className="mt-3 text-[11px] text-[#605e5c]">
          Saved: {rows.map((r) => r.date.slice(8, 10)).join(', ')} ·{' '}
          {rows[0] ? formatDateTime(rows[0].date) : ''}
        </p>
      ) : null}
    </BranchShell>
  );
}
