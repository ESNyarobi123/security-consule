'use client';

import {
  ALERTNESS_FREQUENCY_CHOICES,
  SHIFT_DURATION_PRESETS_H,
  createShift,
  listGuards,
  listShiftableStaff,
  listShifts,
  listSites,
  type Guard,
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
import { Plus, RefreshCw, Timer } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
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
                  <span className="text-xs text-[#605e5c]">
                    {(r.assignments ?? []).length} assigned
                  </span>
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
      await createShift({
        siteId,
        name: name.trim(),
        startAt: new Date(startAt).toISOString(),
        endAt: new Date(endAt).toISOString(),
        guardIds,
        ...(employeeIds.length ? { employeeIds } : {}),
        alertnessFrequencyMinutes: frequencyMinutes,
        instructions: instructions.trim() || undefined,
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
                <span className="font-mono">{g.employeeNumber}</span>
                <span className="text-[#a19f9d]">({g.status})</span>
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
                <span className="font-mono">{m.employeeNumber}</span>
                <span>{m.fullName}</span>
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
