'use client';

import {
  ALERTNESS_FREQUENCY_CHOICES,
  SHIFT_DURATION_PRESETS_H,
  siteRelief, transferGuard,
  createShift,
  deleteShift,
  generateMonthRoster,
  listGuards,
  listShiftableStaff,
  listShifts,
  listSites,
  updateShift,
  type Guard,
  type MonthRosterResult,
  type MonthRosterWindow,
  type Shift,
  type ShiftableStaff,
  type Site,
} from '@pssms/api-client';
import {
  DataTable,
  GlassCard,
  Modal,
  StatusBadge,
  btnPrimary,
  btnSecondary,
  inputCls,
} from '@pssms/ui';
import { CalendarRange, Plus, RefreshCw, Timer } from 'lucide-react';
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { BranchShell } from '../_components/BranchShell';
import {
  formatApiError,
  formatDateTime,
  shortId,
} from '../_components/shared';

export default function BranchShiftsPage() {
  const [rows, setRows] = useState<Shift[]>([]);
  const [guards, setGuards] = useState<Guard[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Shift | null>(null);
  const [coverage, setCoverage] = useState<{shift?: Shift; assignmentId?: string} | null>(null);
  const [monthOpen, setMonthOpen] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sh, g, s] = await Promise.all([
        listShifts(),
        listGuards(),
        listSites(),
      ]);
      setRows(sh);
      setGuards(g);
      setSites(s);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const siteLabel = (id: string) => {
    const s = sites.find((x) => x.id === id);
    return s ? s.code : shortId(id);
  };

  async function onDelete(row: Shift) {
    if (!window.confirm(`Delete shift “${row.name}”?`)) return;
    setError(null);
    try {
      await deleteShift(row.id);
      await refresh();
    } catch (err) {
      setError(formatApiError(err));
    }
  }

  return (
    <BranchShell
      title="Shifts"
      description="Schedule shifts with guard assignments for a site."
      actions={
        <>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className={btnSecondary}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            Refresh
          </button>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => setCoverage({})}
          >Off guards</button>
          <a className={btnSecondary} href="/branch/off-days">Off days</a>
          <button type="button"
            onClick={() => setMonthOpen(true)}
            className={btnSecondary}
          >
            <CalendarRange className="h-3.5 w-3.5" />
            Generate month
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className={btnPrimary}
          >
            <Plus className="h-3.5 w-3.5" />
            New shift
          </button>
        </>
      }
    >
      {error ? (
        <p className="mb-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {error}
        </p>
      ) : null}

      <GlassCard className="!p-0 overflow-hidden">
        {rows.length === 0 && !loading ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-[#605e5c]">
            <Timer className="h-5 w-5 text-[#a19f9d]" />
            <p>No shifts</p>
          </div>
        ) : (
          <DataTable<Shift>
            loading={loading}
            keyField="id"
            rows={rows}
            emptyMessage="No shifts"
            columns={[
              { key: 'name', label: 'Name' },
              {
                key: 'siteId',
                label: 'Site',
                render: (r) => siteLabel(r.siteId),
              },
              {
                key: 'status',
                label: 'Status',
                render: (r) => <StatusBadge status={r.status} />,
              },
              {
                key: 'startAt',
                label: 'Start',
                render: (r) => formatDateTime(r.startAt),
              },
              {
                key: 'endAt',
                label: 'End',
                render: (r) => formatDateTime(r.endAt),
              },
              {
                key: 'durationHours',
                label: 'Length',
                render: (r) =>
                  r.durationHours != null ? `${r.durationHours}h` : '—',
              },
              {
                key: 'alertnessFrequencyMinutes',
                label: 'Alertness',
                render: (r) =>
                  r.alertnessFrequencyMinutes
                    ? `every ${r.alertnessFrequencyMinutes}m`
                    : '—',
              },
              {
                key: 'assignments',
                label: 'Team',
                render: (r) => (
                  <div className="min-w-44 space-y-1 text-xs">
                    {(r.assignments ?? []).filter(a => a.status !== 'REPLACED').map(a =>
                      <div key={a.id} className="flex items-center justify-between gap-3">
                        <span>{a.fullName || guards.find(g => g.id === a.guardId)?.fullName || a.employeeNumber || 'Staff'}</span>
                        {a.guardId && ['ASSIGNED','CONFIRMED'].includes(a.status) && ['SCHEDULED','ACTIVE'].includes(r.status) &&
                          <button className="rounded bg-blue-50 px-2 py-1 font-medium text-blue-700 hover:bg-blue-100"
                            onClick={() => setCoverage({shift:r, assignmentId:a.id})}>Transfer</button>}
                      </div>)}
                  </div>
                ),
              },
              {
                key: 'id',
                label: 'Actions',
                render: (r) => (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="text-xs font-medium text-[#0067b8] hover:underline"
                      onClick={() => setEditTarget(r)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="text-xs font-medium text-rose-600 hover:underline"
                      onClick={() => void onDelete(r)}
                    >
                      Delete
                    </button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </GlassCard>

      {createOpen ? (
        <CreateShiftModal
          guards={guards}
          sites={sites}
          onClose={() => setCreateOpen(false)}
          onCreated={async () => {
            setCreateOpen(false);
            await refresh();
          }}
        />
      ) : null}

      {editTarget ? (
        <EditShiftModal
          shift={editTarget}
          siteLabel={siteLabel(editTarget.siteId)}
          onClose={() => setEditTarget(null)}
          onSaved={async () => {
            setEditTarget(null);
            await refresh();
          }}
        />
      ) : null}

      {coverage && <CoverageModal {...coverage} sites={sites} guards={guards}
        close={() => setCoverage(null)} refresh={refresh} />}
      {monthOpen ? (
        <GenerateMonthModal
          guards={guards}
          sites={sites}
          onClose={() => setMonthOpen(false)}
          onGenerated={async () => {
            await refresh();
          }}
        />
      ) : null}
    </BranchShell>
  );
}

function CreateShiftModal({
  guards,
  sites,
  onClose,
  onCreated,
}: {
  guards: Guard[];
  sites: Site[];
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const now = new Date();
  const later = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const toLocal = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const [siteId, setSiteId] = useState(sites[0]?.id ?? '');
  const [name, setName] = useState('Day Shift');
  const [startAt, setStartAt] = useState(toLocal(now));
  const [endAt, setEndAt] = useState(toLocal(later));
  const [guardIds, setGuardIds] = useState<string[]>(
    guards[0]?.id ? [guards[0].id] : [],
  );
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const [staff, setStaff] = useState<ShiftableStaff[]>([]);
  const [frequencyMinutes, setFrequencyMinutes] = useState<number>(120);
  const [instructions, setInstructions] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void listShiftableStaff()
      .then(setStaff)
      .catch(() => setStaff([]));
  }, []);

  function toggleGuard(id: string) {
    setGuardIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleStaff(id: string) {
    setEmployeeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  /** Marekebisho #4 — presets rewrite the end time from the current start. */
  function applyPreset(hours: number) {
    const start = new Date(startAt);
    if (Number.isNaN(start.getTime())) return;
    setEndAt(toLocal(new Date(start.getTime() + hours * 60 * 60 * 1000)));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!guardIds.length && !employeeIds.length) {
      setError('Select at least one guard or staff member');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const parsedStart = new Date(startAt);
      await createShift({
        siteId,
        name: name.trim(),
        startAt: parsedStart.toISOString(),
        endAt: new Date(endAt).toISOString(),
        guardIds,
        ...(employeeIds.length ? { employeeIds } : {}),
        alertnessFrequencyMinutes: frequencyMinutes,
        instructions: instructions.trim() || undefined,
        utcOffsetMinutes: parsedStart.getTimezoneOffset(),
      });
      await onCreated();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Create shift" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        {error ? (
          <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {error}
          </p>
        ) : null}
        <label className="block text-xs font-medium text-[#605e5c]">
          Site
          <select
            className={`${inputCls} mt-1`}
            value={siteId}
            onChange={(e) => setSiteId(e.target.value)}
            required
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-[#605e5c]">
          Name
          <input
            className={`${inputCls} mt-1`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[#605e5c]">
            Start
            <input
              type="datetime-local"
              className={`${inputCls} mt-1`}
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
              required
            />
          </label>
          <label className="block text-xs font-medium text-[#605e5c]">
            End
            <input
              type="datetime-local"
              className={`${inputCls} mt-1`}
              value={endAt}
              onChange={(e) => setEndAt(e.target.value)}
              required
            />
          </label>
        </div>
        <div>
          <p className="text-xs font-medium text-[#605e5c]">Duration preset</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {SHIFT_DURATION_PRESETS_H.map((h) => {
              const active =
                Math.round(
                  (new Date(endAt).getTime() - new Date(startAt).getTime()) /
                    3_600_000,
                ) === h;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => applyPreset(h)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-[#0078d4] text-white'
                      : 'bg-white text-[#605e5c] ring-1 ring-[#e1dfdd] hover:bg-[#f3f9fd]'
                  }`}
                >
                  {h}h
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[11px] text-[#8a8886]">
            Shifts run continuously; the server rejects anything over 48 hours.
          </p>
        </div>
        <label className="block text-xs font-medium text-[#605e5c]">
          Alertness cadence
          <select
            className={`${inputCls} mt-1`}
            value={frequencyMinutes}
            onChange={(e) => setFrequencyMinutes(Number(e.target.value))}
          >
            {ALERTNESS_FREQUENCY_CHOICES.map((m) => (
              <option key={m} value={m}>
                Every {m < 60 ? `${m} minutes` : `${m / 60} hour${m === 60 ? '' : 's'}`}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend className="text-xs font-medium text-[#605e5c]">Guards</legend>
          <div className="mt-1 max-h-40 space-y-1 overflow-y-auto rounded border border-[#e1dfdd] p-2">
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
                  <span className="font-mono text-[10px] text-[#a19f9d]">
                    {g.employeeNumber} · {g.status}
                  </span>
                </span>
              </label>
            ))}
            {guards.length === 0 ? (
              <p className="text-xs text-[#a19f9d]">No guards available</p>
            ) : null}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-xs font-medium text-[#605e5c]">
            Staff (non-guards)
          </legend>
          <div className="mt-1 max-h-40 space-y-1 overflow-y-auto rounded border border-[#e1dfdd] p-2">
            {staff.map((m) => (
              <label
                key={m.id}
                className="flex cursor-pointer items-center gap-2 text-xs text-[#323130]"
              >
                <input
                  type="checkbox"
                  checked={employeeIds.includes(m.id)}
                  onChange={() => toggleStaff(m.id)}
                />
                <span className="flex min-w-0 flex-col">
                  <span>{m.fullName}</span>
                  <span className="font-mono text-[10px] text-[#a19f9d]">
                    {m.employeeNumber}
                  </span>
                </span>
              </label>
            ))}
            {staff.length === 0 ? (
              <p className="text-xs text-[#a19f9d]">
                No shiftable staff (excluded roles are hidden)
              </p>
            ) : null}
          </div>
        </fieldset>
        <label className="block text-xs font-medium text-[#605e5c]">
          Instructions (optional)
          <textarea
            className={`${inputCls} mt-1 min-h-[64px]`}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={saving}>
            {saving ? 'Saving…' : 'Create'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function EditShiftModal({
  shift,
  siteLabel,
  onClose,
  onSaved,
}: {
  shift: Shift;
  siteLabel: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState(shift.name);
  const [startAt, setStartAt] = useState(toLocalInput(shift.startAt));
  const [endAt, setEndAt] = useState(toLocalInput(shift.endAt));
  const [status, setStatus] = useState(shift.status);
  const [frequencyMinutes, setFrequencyMinutes] = useState<number>(
    shift.alertnessFrequencyMinutes ?? 120,
  );
  const [instructions, setInstructions] = useState(shift.instructions ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await updateShift(shift.id, {
        name: name.trim(),
        startAt: new Date(startAt).toISOString(),
        endAt: new Date(endAt).toISOString(),
        status,
        alertnessFrequencyMinutes: frequencyMinutes,
        instructions,
      });
      await onSaved();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Edit shift" description={`Site ${siteLabel}`} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        {error ? (
          <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {error}
          </p>
        ) : null}
        <label className="block text-xs font-medium text-[#605e5c]">
          Name
          <input
            className={`${inputCls} mt-1`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[#605e5c]">
            Start
            <input
              type="datetime-local"
              className={`${inputCls} mt-1`}
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
              required
            />
          </label>
          <label className="block text-xs font-medium text-[#605e5c]">
            End
            <input
              type="datetime-local"
              className={`${inputCls} mt-1`}
              value={endAt}
              onChange={(e) => setEndAt(e.target.value)}
              required
            />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[#605e5c]">
            Status
            <select
              className={`${inputCls} mt-1`}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="SCHEDULED">SCHEDULED</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-[#605e5c]">
            Alertness cadence
            <select
              className={`${inputCls} mt-1`}
              value={frequencyMinutes}
              onChange={(e) => setFrequencyMinutes(Number(e.target.value))}
            >
              {ALERTNESS_FREQUENCY_CHOICES.map((m) => (
                <option key={m} value={m}>
                  Every {m < 60 ? `${m} minutes` : `${m / 60} hour${m === 60 ? '' : 's'}`}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block text-xs font-medium text-[#605e5c]">
          Instructions (optional)
          <textarea
            className={`${inputCls} mt-1 min-h-[64px]`}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const WEEKDAYS: { value: number; label: string }[] = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function GenerateMonthModal({
  guards,
  sites,
  onClose,
  onGenerated,
}: {
  guards: Guard[];
  sites: Site[];
  onClose: () => void;
  onGenerated: () => Promise<void>;
}) {
  const [siteId, setSiteId] = useState(sites[0]?.id ?? '');
  const [name, setName] = useState('Day Shift');
  const [byDate, setByDate] = useState<Record<string, string>>({});
  const [month, setMonth] = useState(currentMonth());
  const [startTime, setStartTime] = useState('08:00');
  const [durationHours, setDurationHours] = useState(12);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([
    0, 1, 2, 3, 4, 5, 6,
  ]);
  const [guardIds, setGuardIds] = useState<string[]>([]);
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const [staff, setStaff] = useState<ShiftableStaff[]>([]);
  const [frequencyMinutes, setFrequencyMinutes] = useState(120);
  const [instructions, setInstructions] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MonthRosterResult | null>(null);

  useEffect(() => {
    void listShiftableStaff()
      .then(setStaff)
      .catch(() => setStaff([]));
  }, []);

  useEffect(() => {
    if (!siteId && sites[0]?.id) setSiteId(sites[0].id);
  }, [sites, siteId]);

  const dates = useMemo(() => {
    const [year, monthNo] = month.split('-').map(Number);
    if (!year || !monthNo) return [];
    const daysInMonth = new Date(Date.UTC(year, monthNo, 0)).getUTCDate();
    const out: { day: number; key: string }[] = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const weekday = new Date(Date.UTC(year, monthNo - 1, day)).getUTCDay();
      if (!daysOfWeek.includes(weekday)) continue;
      out.push({
        day,
        key: `${month}-${String(day).padStart(2, '0')}`,
      });
    }
    return out;
  }, [month, daysOfWeek]);

  function toggleWeekday(value: number) {
    setDaysOfWeek((prev) =>
      prev.includes(value)
        ? prev.filter((d) => d !== value)
        : [...prev, value].sort((a, b) => a - b),
    );
  }

  function toggleGuard(id: string) {
    setGuardIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleStaff(id: string) {
    setEmployeeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!siteId) {
      setError('Select a site.');
      return;
    }
    if (dates.length === 0) {
      setError('Select at least one day of the week.');
      return;
    }
    if (!guardIds.length && !employeeIds.length) {
      setError('Select at least one guard or staff member.');
      return;
    }
    const [year, monthNo] = month.split('-').map(Number);
    const [hours, minutes] = startTime.split(':').map(Number);
    if (!year || !monthNo || !Number.isInteger(hours) || !Number.isInteger(minutes)) {
      setError('Select a month and a valid start time.');
      return;
    }
    const windows: MonthRosterWindow[] = dates.map(({ day, key }) => {
      const startLocal = new Date(year, monthNo - 1, day, hours, minutes);
      const endLocal = new Date(
        startLocal.getTime() + durationHours * 3_600_000,
      );
      return {
        date: key,
        primaryGuardId: guardIds.includes(byDate[key] ?? '') ? byDate[key] : undefined,
        startAt: startLocal.toISOString(),
        endAt: endLocal.toISOString(),
        utcOffsetMinutes: startLocal.getTimezoneOffset(),
      };
    });

    setSaving(true);
    setError(null);
    setResult(null);
    try {
      const generated = await generateMonthRoster({
        siteId,
        name: name.trim() || 'Shift',
        month,
        windows,
        guardIds,
        ...(employeeIds.length ? { employeeIds } : {}),
        alertnessFrequencyMinutes: frequencyMinutes,
        instructions: instructions.trim() || undefined,
      });
      setResult(generated);
      await onGenerated();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSaving(false);
    }
  }

  const skipped = result?.days.filter((d) => d.status === 'SKIPPED') ?? [];

  return (
    <Modal title="Generate month roster" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        {error ? (
          <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {error}
          </p>
        ) : null}
        {result ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
            <p className="text-xs font-semibold text-emerald-900">
              Created {result.created} shift{result.created === 1 ? '' : 's'};
              skipped {result.skipped} day
              {result.skipped === 1 ? '' : 's'}.
            </p>
            <details className="mt-2 text-xs">
              <summary className="cursor-pointer font-medium">Review assigned guards by date</summary>
              <ul className="mt-2 max-h-44 divide-y overflow-auto">
                {result.days.filter(day => day.status === 'CREATED').map(day =>
                  <li key={day.date} className="flex justify-between gap-2 py-1">
                    <span>{day.date}</span>
                    <span>{day.guardIds?.map(id => {
                      const guard = guards.find(g => g.id === id);
                      return guard?.fullName || guard?.employeeNumber || shortId(id);
                    }).join(', ') || 'Staff only'}</span>
                  </li>)}
              </ul>
            </details>
            {skipped.length > 0 ? (
              <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto text-[11px] text-emerald-900/80">
                {skipped.slice(0, 12).map((d) => (
                  <li key={d.date}>
                    <span className="font-mono">{d.date}</span> —{' '}
                    {d.reason ?? 'Skipped'}
                  </li>
                ))}
                {skipped.length > 12 ? (
                  <li>…and {skipped.length - 12} more</li>
                ) : null}
              </ul>
            ) : null}
          </div>
        ) : null}

        <label className="block text-xs font-medium text-[#605e5c]">
          Site
          <select
            className={`${inputCls} mt-1`}
            value={siteId}
            onChange={(e) => { setSiteId(e.target.value); setByDate({}); }}
            required
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-[#605e5c]">
          Shift name
          <input
            className={`${inputCls} mt-1`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Day Shift"
            required
          />
          <span className="mt-1 block text-[11px] font-normal text-[#a19f9d]">
            Each day is saved as “{name.trim() || 'Shift'} — YYYY-MM-DD”.
          </span>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[#605e5c]">
            Month
            <input
              type="month"
              className={`${inputCls} mt-1`}
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              required
            />
          </label>
          <label className="block text-xs font-medium text-[#605e5c]">
            Start time
            <input
              type="time"
              className={`${inputCls} mt-1`}
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
          </label>
        </div>
        <div>
          <p className="text-xs font-medium text-[#605e5c]">
            Shift length (12h or 24h are the usual month-roster blocks)
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {SHIFT_DURATION_PRESETS_H.filter((h) => h <= 24).map((h) => {
              const active = durationHours === h;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => setDurationHours(h)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-[#0078d4] text-white'
                      : 'bg-white text-[#605e5c] ring-1 ring-[#e1dfdd] hover:bg-[#f3f9fd]'
                  }`}
                >
                  {h}h
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[11px] text-[#8a8886]">
            Month rosters support 8h, 12h and 24h. For 36/48h blocks create a
            single shift instead.
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#605e5c]">Days of the week</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {WEEKDAYS.map((d) => {
              const active = daysOfWeek.includes(d.value);
              return (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => toggleWeekday(d.value)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-[#0f172a] text-white'
                      : 'bg-white text-[#605e5c] ring-1 ring-[#e1dfdd] hover:bg-[#f3f9fd]'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[11px] text-[#8a8886]">
            {dates.length} day{dates.length === 1 ? '' : 's'} selected in{' '}
            {month}. Guards on an off day (or already rostered) are omitted. Available off guards registered at this site cover rest days automatically.
          </p>
        </div>
        <label className="block text-xs font-medium text-[#605e5c]">
          Alertness cadence
          <select
            className={`${inputCls} mt-1`}
            value={frequencyMinutes}
            onChange={(e) => setFrequencyMinutes(Number(e.target.value))}
          >
            {ALERTNESS_FREQUENCY_CHOICES.map((m) => (
              <option key={m} value={m}>
                Every {m < 60 ? `${m} minutes` : `${m / 60} hour${m === 60 ? '' : 's'}`}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend className="text-xs font-medium text-[#605e5c]">Guards</legend>
          <div className="mt-1 max-h-36 space-y-1 overflow-y-auto rounded border border-[#e1dfdd] p-2">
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
                  <span className="font-mono text-[10px] text-[#a19f9d]">
                    {g.employeeNumber} · {g.status}
                  </span>
                </span>
              </label>
            ))}
            {guards.length === 0 ? (
              <p className="text-xs text-[#a19f9d]">No guards available</p>
            ) : null}
          </div>
        </fieldset>
        {guardIds.length > 1 && <details className="rounded border p-3 text-xs">
          <summary className="cursor-pointer font-semibold text-blue-700">Assign different guards by date</summary>
          <p className="my-2">Each date uses all selected guards unless you choose one here. Staff assignments stay the same.</p>
          <div className="max-h-56 space-y-2 overflow-auto">
            {dates.map(({key}) =>
              <label key={key} className="flex items-center gap-3">
                {key}
                <select className={inputCls} value={guardIds.includes(byDate[key] ?? '') ? byDate[key] : ''}
                  onChange={e => setByDate({...byDate, [key]: e.target.value})}>
                  <option value="">All selected guards</option>
                  {guards.filter(g => guardIds.includes(g.id)).map(g =>
                    <option key={g.id} value={g.id}>{g.fullName || g.employeeNumber} ({g.employeeNumber})</option>)}
                </select>
              </label>)}
          </div>
        </details>}
        <fieldset>
          <legend className="text-xs font-medium text-[#605e5c]">
            Staff (non-guards)
          </legend>
          <div className="mt-1 max-h-36 space-y-1 overflow-y-auto rounded border border-[#e1dfdd] p-2">
            {staff.map((m) => (
              <label
                key={m.id}
                className="flex cursor-pointer items-center gap-2 text-xs text-[#323130]"
              >
                <input
                  type="checkbox"
                  checked={employeeIds.includes(m.id)}
                  onChange={() => toggleStaff(m.id)}
                />
                <span className="flex min-w-0 flex-col">
                  <span>{m.fullName}</span>
                  <span className="font-mono text-[10px] text-[#a19f9d]">
                    {m.employeeNumber}
                  </span>
                </span>
              </label>
            ))}
            {staff.length === 0 ? (
              <p className="text-xs text-[#a19f9d]">
                No shiftable staff (excluded roles are hidden)
              </p>
            ) : null}
          </div>
        </fieldset>
        <label className="block text-xs font-medium text-[#605e5c]">
          Instructions (optional)
          <textarea
            className={`${inputCls} mt-1 min-h-[64px]`}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Close
          </button>
          <button
            type="submit"
            className={btnPrimary}
            disabled={saving || dates.length === 0}
          >
            {saving
              ? 'Generating…'
              : `Generate ${dates.length} shift${dates.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CoverageModal({shift, assignmentId, sites, guards, close, refresh}: {
  shift?: Shift; assignmentId?: string; sites: Site[]; guards: Guard[];
  close: () => void; refresh: () => Promise<void>;
}) {
  const [site, setSite] = useState(shift?.siteId ?? sites[0]?.id ?? '');
  const [pool, setPool] = useState<string[] | null>(null);
  const [replacement, setReplacement] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    if (site) siteRelief(site).then(ids => {
      if (active) setPool(ids);
    }).catch(err => { if (active) setError(formatApiError(err)); });
    return () => { active = false; };
  }, [site]);
  async function save() {
    if (!pool || !site || busy) return;
    setBusy(true);
    setError('');
    try {
      if (shift && assignmentId) {
        await transferGuard(shift, assignmentId, replacement);
        await refresh();
      } else {
        await siteRelief(site, pool);
      }
      close();
    } catch (err) {
      setError(formatApiError(err));
      setBusy(false);
    }
  }
  const outgoing = shift?.assignments?.find(a => a.id === assignmentId);
  return <Modal title={shift ? 'Transfer guard' : 'Register off guards'} onClose={busy ? () => {} : close}>
    <div className="space-y-4 text-sm">
      {shift ? <div className="rounded bg-blue-50 p-3">
        <strong>{shift.name} · {sites.find(s => s.id === site)?.name}</strong>
        <p>{formatDateTime(shift.startAt)} – {formatDateTime(shift.endAt)}</p>
        <p>
          Replacing {outgoing?.fullName || outgoing?.employeeNumber || outgoing?.guardId}
          {outgoing?.fullName && outgoing?.employeeNumber ? (
            <span className="font-mono text-xs text-[#605e5c]"> · {outgoing.employeeNumber}</span>
          ) : null}{' '}
          for this shift only. Choose a deployed guard or a registered off guard.
        </p>
      </div> : <label className="block">Site
        <select className={inputCls} value={site} disabled={busy} onChange={e => {
          setPool(null); setError(''); setSite(e.target.value);
        }}>{sites.map(s => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}</select>
      </label>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {!shift && <p>Selected guards cover off days when generating new monthly rosters for this site. Existing shifts stay unchanged.</p>}
      {pool ? <div className="max-h-64 divide-y overflow-auto rounded border">
        {guards.filter(g => !shift || !shift.assignments?.some(a => a.guardId === g.id && a.status !== 'REPLACED')).map(g =>
          <label key={g.id} className="flex items-center gap-2 p-2 hover:bg-blue-50">
            <input type={shift ? 'radio' : 'checkbox'} name="coverage" disabled={busy}
              checked={shift ? replacement === g.id : pool.includes(g.id)}
              onChange={() => shift ? setReplacement(g.id) : setPool(pool.includes(g.id) ? pool.filter(id => id !== g.id) : [...pool,g.id])}/>
            <span className="flex min-w-0 flex-col">
              <span>{g.fullName || g.employeeNumber}</span>
              <span className="font-mono text-[11px] text-[#a19f9d]">
                {g.employeeNumber} · {g.status}
              </span>
            </span>
            {shift && pool.includes(g.id) && <span className="text-blue-700">Off guard</span>}
          </label>)}
      </div> : !error && <p>{site ? 'Loading guards…' : 'No site available'}</p>}
      <button className={btnPrimary} disabled={busy || !pool || (!!shift && !replacement)} onClick={save}>
        {busy ? 'Saving…' : shift ? 'Confirm transfer' : `Save off guards (${pool?.length ?? 0})`}
      </button>
    </div>
  </Modal>;
}
