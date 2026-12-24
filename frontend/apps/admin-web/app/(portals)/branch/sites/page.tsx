'use client';

import {
  createSite,
  deleteSite,
  listBranches,
  listCustomers,
  listSites,
  updateSite,
  type Branch,
  type Customer,
  type Site,
} from '@pssms/api-client';
import {
  Modal,
  StatCard,
  btnPrimary,
  btnSecondary,
  inputCls,
} from '@pssms/ui';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  LocateFixed,
  MapPin,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  FormEvent,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSearchParams } from 'next/navigation';
import { BranchShell } from '../_components/BranchShell';
import { SiteRoster, SitesEmpty } from '../_components/SiteRoster';
import { formatApiError, shortId } from '../_components/shared';
import { getSessionUser } from '@pssms/auth';
import { can, hasBranchScope } from '@pssms/permissions';

type StatusFilter = 'all' | 'active' | 'inactive';

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'inactive', label: 'Inactive' },
];

export default function BranchSitesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[#605e5c]">Loading sites…</div>
      }
    >
      <BranchSitesContent />
    </Suspense>
  );
}

function BranchSitesContent() {
  const searchParams = useSearchParams();
  const presetCustomerId = searchParams.get('customerId') ?? '';
  const autoOpenedCreate = useRef(false);

  const [rows, setRows] = useState<Site[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Site | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [branchFilter, setBranchFilter] = useState<string>('all');

  const sessionUser = useMemo(() => getSessionUser(), []);
  /**
   * Site creation needs a branch in the caller's ACL — `SitesService.create`
   * asserts `assertBranchAccess`, so a site-only Field Officer / Supervisor gets
   * BRANCH_SCOPE_DENIED. Don't render a button that can only fail.
   */
  const canCreateSite = useMemo(
    () => hasBranchScope(sessionUser),
    [sessionUser],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sites, br] = await Promise.all([listSites(), listBranches()]);
      setRows(sites);
      setBranches(br);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Linking a site to a customer needs CRM read access; hide the picker otherwise. */
  const canPickCustomer = useMemo(
    () => can(sessionUser, 'customers.manage'),
    [sessionUser],
  );

  useEffect(() => {
    if (!canPickCustomer) return;
    let cancelled = false;
    void listCustomers()
      .then((list) => {
        if (!cancelled) setCustomers(list);
      })
      .catch(() => {
        if (!cancelled) setCustomers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [canPickCustomer]);

  /** "Add first site" from the customer wizard lands here with ?customerId=…&create=1. */
  useEffect(() => {
    if (autoOpenedCreate.current) return;
    if (presetCustomerId && searchParams.get('create') === '1') {
      autoOpenedCreate.current = true;
      setCreateOpen(true);
    }
  }, [presetCustomerId, searchParams]);

  const branchMap = useMemo(() => {
    const map = new Map<string, Branch>();
    for (const b of branches) map.set(b.id, b);
    return map;
  }, [branches]);

  /** Create-site picker — inactive org branches must not appear (same as CRM). */
  const activeBranches = useMemo(
    () => branches.filter((b) => b.isActive !== false),
    [branches],
  );

  const branchLabel = useCallback(
    (branchId: string) => {
      const b = branchMap.get(branchId);
      if (!b) return shortId(branchId);
      return b.isActive === false
        ? `${b.code} — ${b.name} (inactive)`
        : `${b.code} — ${b.name}`;
    },
    [branchMap],
  );

  /** Customer name for linked sites — name first, code in parens. */
  const customerLabel = useCallback(
    (customerId: string) => {
      const c = customers.find((x) => x.id === customerId);
      return c ? `${c.name} (${c.code})` : null;
    },
    [customers],
  );

  const counts = useMemo(() => {
    const c = {
      all: rows.length,
      active: 0,
      inactive: 0,
      branches: new Set(rows.map((r) => r.branchId)).size,
    };
    for (const r of rows) {
      if (r.isActive) c.active += 1;
      else c.inactive += 1;
    }
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter === 'active' && !r.isActive) return false;
      if (statusFilter === 'inactive' && r.isActive) return false;
      if (branchFilter !== 'all' && r.branchId !== branchFilter) return false;
      if (!q) return true;
      const branch = branchLabel(r.branchId).toLowerCase();
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        branch.includes(q)
      );
    });
  }, [rows, query, statusFilter, branchFilter, branchLabel]);

  return (
    <BranchShell
      title="Sites"
      description="Customer / facility sites under your branch scope. Site creation is a Branch Manager / BD / Administration action."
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
          {canCreateSite ? (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className={btnPrimary}
            >
              <Plus className="h-3.5 w-3.5" />
              New site
            </button>
          ) : (
            <span className="self-center rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600">
              Read-only sites — ask your Branch Manager to add one
            </span>
          )}
        </>
      }
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total sites"
          value={counts.all}
          hint="Org facility register"
          accent="blue"
          icon={<MapPin className="h-5 w-5" />}
        />
        <StatCard
          label="Active"
          value={counts.active}
          hint="Ready for deployments"
          accent="emerald"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          label="Inactive"
          value={counts.inactive}
          hint="Not currently used"
          accent="slate"
          icon={<MapPin className="h-5 w-5" />}
        />
        <StatCard
          label="Branches covered"
          value={counts.branches}
          hint={`${branches.length} branch${branches.length === 1 ? '' : 'es'} in org`}
          accent="sky"
          icon={<Building2 className="h-5 w-5" />}
        />
      </div>

      {error ? (
        <p className="mb-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {error}
        </p>
      ) : null}

      <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#0078d4]" />
            <h2 className="text-[15px] font-semibold text-[#1b1a19]">Sites</h2>
            <span className="inline-flex min-w-[1.5rem] items-center justify-center rounded-full bg-[#eff6fc] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#0067b8] ring-1 ring-[#c7e0f4]">
              {filtered.length}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#605e5c]">
            Facility / customer sites · used by deployments, shifts, patrols
          </p>
        </div>
      </div>

      <SiteRoster
        rows={filtered}
        loading={loading}
        branchLabel={branchLabel}
        customerLabel={customerLabel}
        onEdit={canCreateSite ? (site) => setEditing(site) : undefined}
        onDelete={
          canCreateSite
            ? (site) => {
                if (
                  !window.confirm(
                    `Delete site ${site.code} — ${site.name}? This only works when it has no deployments, shifts, attendance, incidents or contract links.`,
                  )
                ) {
                  return;
                }
                setError(null);
                void deleteSite(site.id)
                  .then(() => refresh())
                  .catch((err) => setError(formatApiError(err)));
              }
            : undefined
        }
        toolbar={
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-[#e1dfdd] bg-white px-3 py-2 shadow-sm focus-within:border-[#0078d4] focus-within:ring-1 focus-within:ring-[#0078d4]">
                <Search className="h-4 w-4 shrink-0 text-[#8a8886]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search code, name, branch…"
                  className="w-full min-w-0 bg-transparent text-[13px] outline-none placeholder:text-[#a19f9d]"
                />
              </label>
              <div className="flex flex-wrap gap-1">
                {STATUS_FILTERS.map((f) => {
                  const active = statusFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStatusFilter(f.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        active
                          ? 'bg-[#0078d4] text-white shadow-sm'
                          : 'bg-white text-[#605e5c] ring-1 ring-[#e1dfdd] hover:bg-[#f3f9fd]'
                      }`}
                    >
                      {f.label}
                      <span
                        className={`tabular-nums ${
                          active ? 'text-white/80' : 'text-[#a19f9d]'
                        }`}
                      >
                        {counts[f.id]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            {branches.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setBranchFilter('all')}
                  className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    branchFilter === 'all'
                      ? 'bg-[#0f172a] text-white shadow-sm'
                      : 'bg-white text-[#605e5c] ring-1 ring-[#e1dfdd] hover:bg-[#f3f9fd]'
                  }`}
                >
                  All branches
                </button>
                {branches.map((b) => {
                  const active = branchFilter === b.id;
                  const n = rows.filter((r) => r.branchId === b.id).length;
                  const inactive = b.isActive === false;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBranchFilter(b.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        active
                          ? 'bg-[#0f172a] text-white shadow-sm'
                          : inactive
                            ? 'bg-slate-50 text-[#a19f9d] ring-1 ring-[#e1dfdd]'
                            : 'bg-white text-[#605e5c] ring-1 ring-[#e1dfdd] hover:bg-[#f3f9fd]'
                      }`}
                      title={
                        inactive
                          ? `${b.name} (inactive — still filterable)`
                          : b.name
                      }
                    >
                      {b.code}
                      {inactive ? (
                        <span className="text-[9px] uppercase opacity-80">
                          off
                        </span>
                      ) : null}
                      <span
                        className={`tabular-nums ${
                          active ? 'text-white/70' : 'text-[#a19f9d]'
                        }`}
                      >
                        {n}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        }
        empty={
          <SitesEmpty
            title={rows.length === 0 ? 'No sites yet' : 'No matches'}
            description={
              rows.length === 0
                ? 'Create a facility site under a branch (needs enterprise.manage or operations.manage).'
                : 'Try another search, status, or branch filter.'
            }
          />
        }
      />
      {!loading && filtered.length > 0 ? (
        <p className="mt-2 text-[11px] text-[#605e5c]">
          Showing {filtered.length} of {rows.length} sites
        </p>
      ) : null}

      {createOpen ? (
        <CreateSiteModal
          branches={activeBranches}
          customers={canPickCustomer ? customers : []}
          defaultCustomerId={presetCustomerId || undefined}
          onClose={() => setCreateOpen(false)}
          onCreated={async () => {
            setCreateOpen(false);
            await refresh();
          }}
        />
      ) : null}

      {editing ? (
        <EditSiteModal
          site={editing}
          customers={customers}
          onClose={() => setEditing(null)}
          onUpdated={async () => {
            setEditing(null);
            await refresh();
          }}
        />
      ) : null}
    </BranchShell>
  );
}

function CreateSiteModal({
  branches,
  customers,
  defaultCustomerId,
  onClose,
  onCreated,
}: {
  branches: Branch[];
  customers: Customer[];
  defaultCustomerId?: string;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const [branchId, setBranchId] = useState(branches[0]?.id ?? '');
  const [customerId, setCustomerId] = useState(defaultCustomerId ?? '');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  // LINDO — site pin + radius of the protected area.
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radius, setRadius] = useState('100');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!branchId) {
      setError(
        'No active branches — reactivate one under Super Admin → Organization.',
      );
      return;
    }
    const lat = latitude.trim() ? Number(latitude) : undefined;
    const lon = longitude.trim() ? Number(longitude) : undefined;
    if ((lat === undefined) !== (lon === undefined)) {
      setError('Provide both latitude and longitude, or leave both empty.');
      return;
    }
    if (lat !== undefined && (Number.isNaN(lat) || lat < -90 || lat > 90)) {
      setError('Latitude must be between -90 and 90.');
      return;
    }
    if (lon !== undefined && (Number.isNaN(lon) || lon < -180 || lon > 180)) {
      setError('Longitude must be between -180 and 180.');
      return;
    }
    const radiusNum = radius.trim() ? Number(radius) : 100;
    if (
      !Number.isInteger(radiusNum) ||
      radiusNum < 30 ||
      radiusNum > 5000
    ) {
      setError('Geofence radius must be a whole number between 30 and 5000 m.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await createSite({
        branchId,
        code: code.trim(),
        name: name.trim(),
        address: address.trim() || undefined,
        ...(customerId ? { customerId } : {}),
        ...(lat !== undefined && lon !== undefined
          ? { latitude: lat, longitude: lon }
          : {}),
        geofenceRadiusM: radiusNum,
      });
      await onCreated();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Create site" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        {error ? (
          <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {error}
          </p>
        ) : null}
        {branches.length === 0 ? (
          <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            No active branches. Reactivate under Super Admin → Organization
            before creating a site.
          </p>
        ) : null}
        <label className="block text-xs font-medium text-[#605e5c]">
          Branch
          <select
            className={`${inputCls} mt-1`}
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            required
            disabled={branches.length === 0}
          >
            {branches.length === 0 ? (
              <option value="">No active branches</option>
            ) : null}
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-[11px] font-normal text-[#a19f9d]">
            Active branches only. Manage under Super Admin → Organization.
          </span>
        </label>
        {customers.length > 0 ? (
          <label className="block text-xs font-medium text-[#605e5c]">
            Customer (optional)
            <select
              className={`${inputCls} mt-1`}
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              <option value="">No customer — internal facility</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-[11px] font-normal text-[#a19f9d]">
              Linked sites appear on the customer drawer, portal and customer
              reports. You can also attach it later from the customer drawer.
            </span>
          </label>
        ) : defaultCustomerId ? (
          <p className="rounded border border-[#c7e0f4] bg-[#eff6fc] px-3 py-2 text-xs text-[#004578]">
            This site will be linked to the customer you came from.
          </p>
        ) : null}
        <label className="block text-xs font-medium text-[#605e5c]">
          Code
          <input
            className={`${inputCls} mt-1`}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="SITE-..."
            required
          />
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
        <label className="block text-xs font-medium text-[#605e5c]">
          Address (optional)
          <input
            className={`${inputCls} mt-1`}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-[#605e5c]">
            Latitude (LINDO)
            <input
              className={`${inputCls} mt-1`}
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              inputMode="decimal"
              placeholder="-6.792400"
            />
          </label>
          <label className="block text-xs font-medium text-[#605e5c]">
            Longitude (LINDO)
            <input
              className={`${inputCls} mt-1`}
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              inputMode="decimal"
              placeholder="39.208300"
            />
          </label>
        </div>
        <label className="block text-xs font-medium text-[#605e5c]">
          Geofence radius (metres)
          <input
            className={`${inputCls} mt-1`}
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
            inputMode="numeric"
            placeholder="100"
          />
          <span className="mt-1 block text-[11px] font-normal text-[#a19f9d]">
            Guards outside this radius are recorded as OUTSIDE (they are never
            blocked). Default 100 m; 30–5000 m.
          </span>
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className={btnPrimary}
            disabled={saving || branches.length === 0 || !branchId}
          >
            {saving ? 'Saving…' : 'Create'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditSiteModal({
  site,
  customers,
  onClose,
  onUpdated,
}: {
  site: Site;
  customers: Customer[];
  onClose: () => void;
  onUpdated: () => Promise<void>;
}) {
  const [code, setCode] = useState(site.code);
  const [customerId, setCustomerId] = useState(site.customerId ?? '');
  const [name, setName] = useState(site.name);
  const [address, setAddress] = useState(site.address ?? '');
  const [isActive, setIsActive] = useState(site.isActive);
  const [latitude, setLatitude] = useState(
    site.latitude != null ? String(site.latitude) : '',
  );
  const [longitude, setLongitude] = useState(
    site.longitude != null ? String(site.longitude) : '',
  );
  const [radius, setRadius] = useState(String(site.geofenceRadiusM ?? 100));
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const hasOriginalPin = site.latitude != null && site.longitude != null;
  const latNum = latitude.trim() ? Number(latitude) : null;
  const lonNum = longitude.trim() ? Number(longitude) : null;
  const validPin =
    latNum !== null &&
    lonNum !== null &&
    Number.isFinite(latNum) &&
    Number.isFinite(lonNum);
  const mapHref = validPin
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${latNum},${lonNum}`,
      )}`
    : null;

  async function useCurrentLocation() {
    setError(null);
    setInfo(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Geolocation is not available in this browser.');
      return;
    }
    setLocating(true);
    try {
      const position = await new Promise<GeolocationPosition>(
        (resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 15000,
          }),
      );
      setLatitude(position.coords.latitude.toFixed(6));
      setLongitude(position.coords.longitude.toFixed(6));
      const accuracy = Math.round(position.coords.accuracy);
      const radiusNum = Number(radius);
      setInfo(
        Number.isFinite(radiusNum) && accuracy > radiusNum
          ? `Pin set from this device (±${accuracy} m), but the accuracy is wider than the ${radiusNum} m radius. Check the pin or increase the radius.`
          : `Pin set from this device (±${accuracy} m).`,
      );
    } catch {
      setError(
        'Could not read your location. Allow location access, or paste the coordinates from Google Maps.',
      );
    } finally {
      setLocating(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Site name is required.');
      return;
    }
    if ((latNum === null) !== (lonNum === null)) {
      setError('Provide both latitude and longitude, or clear both.');
      return;
    }
    if (
      latNum !== null &&
      (Number.isNaN(latNum) || latNum < -90 || latNum > 90)
    ) {
      setError('Latitude must be between -90 and 90.');
      return;
    }
    if (
      lonNum !== null &&
      (Number.isNaN(lonNum) || lonNum < -180 || lonNum > 180)
    ) {
      setError('Longitude must be between -180 and 180.');
      return;
    }
    const radiusNum = radius.trim() ? Number(radius) : 100;
    if (!Number.isInteger(radiusNum) || radiusNum < 30 || radiusNum > 5000) {
      setError('Geofence radius must be a whole number between 30 and 5000 m.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateSite(site.id, {
        code: code.trim(),
        name: name.trim(),
        customerId: customerId || null,
        address: address.trim() || null,
        isActive,
        geofenceRadiusM: radiusNum,
        ...(latNum !== null && lonNum !== null
          ? { latitude: latNum, longitude: lonNum }
          : {}),
        ...(latNum === null && lonNum === null && hasOriginalPin
          ? { latitude: null, longitude: null }
          : {}),
      });
      await onUpdated();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`Edit site — ${site.code}`} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        {error ? (
          <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {error}
          </p>
        ) : null}
        {info ? (
          <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            {info}
          </p>
        ) : null}
        <label className="block text-xs font-medium text-[#605e5c]">
          Code
          <input
            className={`${inputCls} mt-1`}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
        </label>
        <label className="block text-xs font-medium text-[#605e5c]">
          Customer (optional)
          <select
            className={`${inputCls} mt-1`}
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
          >
            <option value="">No customer (internal / facility site)</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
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
        <label className="block text-xs font-medium text-[#605e5c]">
          Address (optional)
          <input
            className={`${inputCls} mt-1`}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2 text-xs font-medium text-[#605e5c]">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          Active site
        </label>

        <fieldset className="rounded-lg border border-[#e1dfdd] p-3">
          <legend className="px-1 text-xs font-semibold text-[#323130]">
            LINDO geofence
          </legend>
          <p className="text-[11px] text-[#605e5c]">
            Guards outside this radius are recorded as OUTSIDE and their
            supervisor is alerted — they are never blocked.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-[#605e5c]">
              Latitude
              <input
                className={`${inputCls} mt-1`}
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                inputMode="decimal"
                placeholder="-6.792400"
              />
            </label>
            <label className="block text-xs font-medium text-[#605e5c]">
              Longitude
              <input
                className={`${inputCls} mt-1`}
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                inputMode="decimal"
                placeholder="39.208300"
              />
            </label>
          </div>
          <label className="mt-2 block text-xs font-medium text-[#605e5c]">
            Geofence radius (metres)
            <input
              className={`${inputCls} mt-1`}
              value={radius}
              onChange={(e) => setRadius(e.target.value)}
              inputMode="numeric"
              placeholder="100"
            />
          </label>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void useCurrentLocation()}
              disabled={locating}
              className={btnSecondary}
            >
              <LocateFixed className="h-3.5 w-3.5" />
              {locating ? 'Locating…' : 'Use my current location'}
            </button>
            {mapHref ? (
              <a
                href={mapHref}
                target="_blank"
                rel="noopener noreferrer"
                className={btnSecondary}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open in Google Maps
              </a>
            ) : null}
            {hasOriginalPin || latitude.trim() || longitude.trim() ? (
              <button
                type="button"
                onClick={() => {
                  setLatitude('');
                  setLongitude('');
                  setInfo(null);
                }}
                className="text-[11px] font-medium text-amber-800 underline"
              >
                Clear pin
              </button>
            ) : null}
          </div>
          <p className="mt-2 text-[11px] text-[#a19f9d]">
            Tip: on Google Maps, right-click the site and choose “Copy
            coordinates”, then paste them above. The pin is what the guard app
            compares against at clock-in, alertness and clock-out.
          </p>
        </fieldset>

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
