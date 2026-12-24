'use client';

import {
  listGuards,
  listOffDays,
  setOffDays,
  setOffDaysBulk,
  type BulkOffDayResult,
  type Guard,
  type OffDay,
} from '@pssms/api-client';
import { CalendarDays, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BranchShell } from '../_components/BranchShell';
import { formatApiError, shortId } from '../_components/shared';

const MAX_OFF_DAYS = 4;

const WEEKDAYS: { value: number; label: string }[] = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function OffDaysPage() {
  const [guards, setGuards] = useState<Guard[]>([]);
  const [month, setMonth] = useState(currentMonth());
  const [guardIds, setGuardIds] = useState<string[]>([]);
  const [quota, setQuota] = useState<number | null>(null);
  const limit = quota ?? MAX_OFF_DAYS;
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [rows, setRows] = useState<OffDay[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [results, setResults] = useState<BulkOffDayResult[] | null>(null);

  const daysInMonth = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    return y && m ? new Date(Date.UTC(y, m, 0)).getUTCDate() : 31;
  }, [month]);

  const offByGuard = useMemo(() => {
    const map = new Map<string, Set<number>>();
    for (const row of rows) {
      const day = Number(row.date.slice(8, 10));
      const set = map.get(row.guardId) ?? new Set<number>();
      set.add(day);
      map.set(row.guardId, set);
    }
    return map;
  }, [rows]);

  useEffect(() => {
    void listGuards()
      .then(setGuards)
      .catch((e) => setError(formatApiError(e)));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await listOffDays({ month }));
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    void load();
  }, [load]);

  function toggleDay(day: number) {
    setSelectedDays((prev) => {
      if (prev.includes(day)) return prev.filter((d) => d !== day);
      if (prev.length >= limit) return prev;
      return [...prev, day].sort((a, b) => a - b);
    });
    setInfo(null);
    setResults(null);
  }

  function toggleGuard(id: string) {
    setInfo(null);
    const next = guardIds.includes(id)
      ? guardIds.filter((x) => x !== id)
      : [...guardIds, id];
    setGuardIds(next);
    if (next.length === 1 && quota === null) {
      setSelectedDays(
        [...(offByGuard.get(next[0]!) ?? new Set<number>())].sort(
          (a, b) => a - b,
        ),
      );
    }
  }

  function editGuard(guard: Guard) {
    setQuota(null);
    setGuardIds([guard.id]);
    setSelectedDays(
      [...(offByGuard.get(guard.id) ?? new Set<number>())].sort(
        (a, b) => a - b,
      ),
    );
    setInfo(
      `Loaded ${guard.fullName || guard.employeeNumber} (${guard.employeeNumber}) into the picker.`,
    );
    setResults(null);
  }

  function applyWeekday(weekday: number) {
    const [y, m] = month.split('-').map(Number);
    if (!y || !m) return;
    const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const days: number[] = [];
    for (let day = 1; day <= count; day += 1) {
      if (new Date(Date.UTC(y, m - 1, day)).getUTCDay() === weekday) {
        days.push(day);
      }
    }
    setSelectedDays(days.slice(0, limit));
    if (days.length > limit) {
      setInfo(
        `${days.length} ${WEEKDAYS.find((w) => w.value === weekday)?.label}s in ${month} — the first ${limit} are selected. Adjust manually if needed.`,
      );
    } else {
      setInfo(null);
    }
    setResults(null);
  }

  async function save() {
    if (quota !== null && selectedDays.length !== quota) {
      setError(`Select exactly ${quota} dates for this month.`);
      return;
    }
    if (!selectedDays.length && guardIds.length && !window.confirm(`Clear all off days for ${guardIds.length} guard(s) in ${month}?`)) return;
    if (guardIds.length === 0) {
      setError('Select at least one guard.');
      return;
    }
    setSaving(true);
    setError(null);
    setInfo(null);
    setResults(null);
    try {
      if (guardIds.length === 1) {
        await setOffDays({
          guardId: guardIds[0]!,
          month,
          days: selectedDays,
        });
        setInfo(
          `Saved ${selectedDays.length} off day${selectedDays.length === 1 ? '' : 's'} for ${month}.`,
        );
      } else {
        const bulk = await setOffDaysBulk({
          guardIds,
          month,
          days: selectedDays,
        });
        setResults(bulk);
        const failed = bulk.filter((r) => r.error).length;
        setInfo(
          `Applied to ${bulk.length - failed} of ${bulk.length} guards for ${month}.`,
        );
      }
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
      description="Dated rest days per guard, at most 4 per calendar month. The roster refuses to place a guard on a shift that overlaps one. Tick several guards to apply the same days in one save."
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
      {results ? (
        <div className="mb-3 rounded-lg border border-[#e1dfdd] bg-white p-3 text-[11px] text-[#323130]">
          {results.map((r) => {
            const guard = guards.find((g) => g.id === r.guardId);
            return (
              <p key={r.guardId} className="flex gap-2">
                <span>{guard?.fullName || r.employeeNumber || shortId(r.guardId)}</span>
                <span className={r.error ? 'text-red-700' : 'text-emerald-700'}>
                  {r.error ? `Failed: ${r.error}` : `Saved ${r.days.length} day(s)`}
                </span>
              </p>
            );
          })}
        </div>
      ) : null}

      <div className="mb-3 flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-[#605e5c]">
          Month
          <input
            type="month"
            className="mt-1 block rounded-lg border border-[#e1dfdd] bg-white px-2 py-1.5 text-xs text-[#323130] shadow-sm"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setSelectedDays([]); setQuota(null);
              setResults(null);
              setInfo(null);
            }}
          />
        </label>
        <label className="text-xs font-medium">Off days per month
          <select className="ml-2 rounded border p-2" value={quota ?? ''} onChange={e => {
            const count = e.target.value === '' ? null : Number(e.target.value);
            setQuota(count);
            setSelectedDays(days => days.slice(0, count ?? MAX_OFF_DAYS));
            setError(null);
            setInfo(null);
          }}>
            <option value="">Choose dates freely</option>
            {[0,1,2,3,4].map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <span className="rounded-full bg-[#eff6fc] px-2 py-0.5 text-[11px] font-semibold text-[#0067b8] ring-1 ring-[#c7e0f4]">
          {selectedDays.length}/{limit} days selected
        </span>
        <span className="rounded-full bg-[#f3f2f1] px-2 py-0.5 text-[11px] font-semibold text-[#605e5c]">
          {guardIds.length} guard{guardIds.length === 1 ? '' : 's'} selected
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="space-y-3">
          <div className="rounded-xl border border-[#e1dfdd] bg-white p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[13px] font-semibold text-[#1b1a19]">
                Guards
              </p>
              <div className="flex gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setGuardIds(guards.map((g) => g.id))}
                  className="font-medium text-[#0067b8] hover:underline"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setGuardIds([])}
                  className="font-medium text-[#605e5c] hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="max-h-64 space-y-1 overflow-y-auto rounded border border-[#e1dfdd] p-2">
              {guards.map((g) => (
                <label
                  key={g.id}
                  className="flex cursor-pointer items-center gap-2 text-xs text-[#323130]"
                >
                  <input
                    type="checkbox"
                    checked={guardIds.includes(g.id)}
                    onChange={() => toggleGuard(g.id)}
                  />
                  <span className="flex min-w-0 flex-col">
                    <span>{g.fullName || g.employeeNumber}</span>
                    <span className="font-mono text-[10px] text-[#a19f9d]">{g.employeeNumber}</span>
                  </span>
                  <span className="ml-auto text-[10px] text-[#a19f9d]">
                    {(offByGuard.get(g.id)?.size ?? 0)}/{MAX_OFF_DAYS}
                  </span>
                </label>
              ))}
              {guards.length === 0 ? (
                <p className="text-xs text-[#a19f9d]">No guards available</p>
              ) : null}
            </div>
          </div>

          <div className="rounded-xl border border-[#e1dfdd] bg-white p-3 shadow-sm">
            <div className="mb-2 flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[#0078d4]" />
              <p className="text-[13px] font-semibold text-[#1b1a19]">
                Pick up to {limit} days in {month}
              </p>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
                (day) => {
                  const active = selectedDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={!active && selectedDays.length >= limit}
                      aria-pressed={active}
                      onClick={() => toggleDay(day)}
                      className={`rounded-md py-1.5 text-[11px] font-medium transition ${
                        active
                          ? 'bg-[#0078d4] text-white'
                          : 'bg-[#faf9f8] text-[#323130] hover:bg-[#eff6fc]'
                      }`}
                    >
                      {day}
                    </button>
                  );
                },
              )}
            </div>
            <p className="mt-3 text-[11px] font-medium text-[#605e5c]">
              Quick pattern — every:
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {WEEKDAYS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => applyWeekday(d.value)}
                  className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#605e5c] ring-1 ring-[#e1dfdd] hover:bg-[#f3f9fd]"
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => void save()}
                disabled={saving || guardIds.length === 0}
                className="rounded-lg bg-[#0078d4] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#0067b8] disabled:opacity-60"
              >
                {saving
                  ? 'Saving…'
                  : guardIds.length > 1
                    ? `Apply to ${guardIds.length} guards`
                    : 'Save off days'}
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#e1dfdd] bg-white shadow-sm">
          <div className="border-b border-[#edebe9] px-3 py-2">
            <p className="text-[13px] font-semibold text-[#1b1a19]">
              {month} matrix
            </p>
            <p className="text-[11px] text-[#605e5c]">
              Blue cells are off days. Every row is capped at {MAX_OFF_DAYS}.
            </p>
          </div>
          <div className="max-h-[28rem] overflow-auto">
            <table className="min-w-full border-separate border-spacing-0 text-[11px]">
              <thead>
                <tr>
                  <th
                    scope="col"
                    className="sticky left-0 top-0 z-20 border-b border-r border-[#edebe9] bg-white px-2 py-1.5 text-left font-semibold text-[#605e5c]"
                  >
                    Guard
                  </th>
                  {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
                    (day) => (
                      <th
                        key={day}
                        scope="col"
                        className="sticky top-0 z-10 min-w-[1.5rem] border-b border-[#edebe9] bg-white px-0.5 py-1.5 text-center font-semibold text-[#8a8886]"
                      >
                        {day}
                      </th>
                    ),
                  )}
                  <th
                    scope="col"
                    className="sticky right-0 top-0 z-20 border-b border-l border-[#edebe9] bg-white px-2 py-1.5 text-center font-semibold text-[#605e5c]"
                  >
                    /{MAX_OFF_DAYS}
                  </th>
                </tr>
              </thead>
              <tbody>
                {guards.map((g) => {
                  const set = offByGuard.get(g.id) ?? new Set<number>();
                  return (
                    <tr key={g.id} className="hover:bg-[#f3f9fd]/50">
                      <th
                        scope="row"
                        className="sticky left-0 z-10 border-b border-r border-[#f3f2f1] bg-white px-2 py-1 text-left font-normal text-[#323130]"
                      >
                        <div className="flex items-center gap-2">
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate">{g.fullName || g.employeeNumber}</span>
                            <span className="font-mono text-[10px] text-[#a19f9d]">{g.employeeNumber}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => editGuard(g)}
                            className="rounded border border-[#e1dfdd] px-1.5 py-0.5 text-[10px] font-medium text-[#0067b8] hover:bg-[#eff6fc]"
                          >
                            Edit
                          </button>
                        </div>
                      </th>
                      {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
                        (day) => {
                          const off = set.has(day);
                          return (
                            <td
                              key={day}
                              aria-label={`${g.fullName || g.employeeNumber} (${g.employeeNumber}) day ${day}: ${off ? 'off' : 'on duty'}`}
                              className="border-b border-[#f3f2f1] px-0.5 py-1 text-center"
                            >
                              <span
                                className={`mx-auto block h-3.5 w-3.5 rounded-sm ${
                                  off ? 'bg-[#0078d4]' : 'bg-[#f3f2f1]'
                                }`}
                              />
                            </td>
                          );
                        },
                      )}
                      <td className="sticky right-0 z-10 border-b border-l border-[#f3f2f1] bg-white px-2 py-1 text-center font-semibold text-[#605e5c]">
                        {set.size}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </BranchShell>
  );
}
