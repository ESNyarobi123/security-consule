'use client';

import {
  createSitePost,
  deleteSitePost,
  listSitePosts,
  listSites,
  updateSitePost,
  type Site,
  type SitePost,
} from '@pssms/api-client';
import {
  Modal,
  StatCard,
  btnPrimary,
  btnSecondary,
  inputCls,
} from '@pssms/ui';
import {
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldOff,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { BranchShell } from '../_components/BranchShell';
import { formatApiError, formatDate } from '../_components/shared';

type StatusFilter = 'all' | 'active' | 'inactive';

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'inactive', label: 'Inactive' },
];

export default function BranchSitePostsPage() {
  const [rows, setRows] = useState<SitePost[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<SitePost | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [siteFilter, setSiteFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [posts, siteRows] = await Promise.all([
        listSitePosts(),
        listSites(),
      ]);
      setRows(posts);
      setSites(siteRows.filter((s) => s.isActive));
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const counts = useMemo(() => {
    let active = 0;
    for (const r of rows) if (r.isActive) active += 1;
    return { all: rows.length, active, inactive: rows.length - active };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter === 'active' && !r.isActive) return false;
      if (statusFilter === 'inactive' && r.isActive) return false;
      if (siteFilter !== 'all' && r.siteId !== siteFilter) return false;
      if (!q) return true;
      const site = `${r.siteCode ?? ''} ${r.siteName ?? ''}`.toLowerCase();
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        (r.description ?? '').toLowerCase().includes(q) ||
        site.includes(q)
      );
    });
  }, [rows, query, statusFilter, siteFilter]);

  async function toggleActive(post: SitePost) {
    setBusyId(post.id);
    setError(null);
    try {
      await updateSitePost(post.id, { isActive: !post.isActive });
      await refresh();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(post: SitePost) {
    if (
      !window.confirm(
        `Delete site post ${post.code} — ${post.name}? Any guard deployment at this post will be detached.`,
      )
    ) {
      return;
    }
    setBusyId(post.id);
    setError(null);
    try {
      await deleteSitePost(post.id);
      await refresh();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <BranchShell
      title="Site posts"
      description="Guard duty posts inside a geofenced site. A site post is where a guard stands (e.g. Post 1, Control Room); it is not an access-point gate."
      actions={
        <>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => void refresh()}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            className={btnPrimary}
            onClick={() => setCreateOpen(true)}
            disabled={sites.length === 0}
          >
            <Plus className="h-3.5 w-3.5" />
            Add site post
          </button>
        </>
      }
    >
      {error ? (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-rose-300/60 bg-rose-50 px-3 py-2.5 text-sm text-rose-900"
        >
          {error}
        </div>
      ) : null}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard label="Site posts" value={counts.all} hint="All guard duty posts" />
        <StatCard label="Active" value={counts.active} hint="Available for assignment" />
        <StatCard label="Inactive" value={counts.inactive} hint="Deactivated" />
      </div>

      <div className="overflow-hidden rounded-xl border border-[#e1dfdd] bg-white shadow-sm">
        <div className="border-b border-[#edebe9] bg-gradient-to-r from-[#f8fafc] via-[#faf9f8] to-[#eff6fc]/40 px-4 py-3">
          <div className="flex flex-col gap-3">
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#a19f9d]" />
              <input
                className={`${inputCls} !pl-8`}
                placeholder="Search code, post name, site…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {STATUS_FILTERS.map((f) => {
                const active = statusFilter === f.id;
                const n = counts[f.id];
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'bg-[#0f172a] text-white shadow-sm'
                        : 'bg-white text-[#605e5c] ring-1 ring-[#e1dfdd] hover:bg-[#f3f9fd]'
                    }`}
                  >
                    {f.label}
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
            {sites.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setSiteFilter('all')}
                  className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    siteFilter === 'all'
                      ? 'bg-[#0f172a] text-white shadow-sm'
                      : 'bg-white text-[#605e5c] ring-1 ring-[#e1dfdd] hover:bg-[#f3f9fd]'
                  }`}
                >
                  All sites
                </button>
                {sites.map((s) => {
                  const active = siteFilter === s.id;
                  const n = rows.filter((r) => r.siteId === s.id).length;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSiteFilter(s.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        active
                          ? 'bg-[#0f172a] text-white shadow-sm'
                          : 'bg-white text-[#605e5c] ring-1 ring-[#e1dfdd] hover:bg-[#f3f9fd]'
                      }`}
                    >
                      {s.code}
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
        </div>

        <div className="hidden border-b border-[#edebe9] bg-[#faf9f8]/90 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8a8886] md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_auto_auto_auto] md:items-center md:gap-3">
          <span>Post</span>
          <span>Site</span>
          <span>Status</span>
          <span>Created</span>
          <span className="text-right">Actions</span>
        </div>

        {loading && rows.length === 0 ? (
          <ul className="divide-y divide-[#f3f2f1]">
            {Array.from({ length: 4 }).map((_, i) => (
              <li key={i} className="animate-pulse px-4 py-3.5">
                <div className="h-10 w-full rounded-lg bg-[#edebe9]" />
              </li>
            ))}
          </ul>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
            <MapPin className="h-8 w-8 text-[#a19f9d]" />
            <p className="text-sm font-semibold text-[#323130]">
              {rows.length === 0 ? 'No site posts yet' : 'No matches'}
            </p>
            <p className="max-w-md text-xs text-[#605e5c]">
              {rows.length === 0
                ? 'Create duty posts for each geofenced site (e.g. POST-01 Main Gate Post, POST-02 Control Room). Then assign guards to a post on Deployments.'
                : 'Try another search, status or site filter.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#f3f2f1]">
            {filtered.map((p) => (
              <li
                key={p.id}
                className="grid gap-2 px-4 py-3.5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_auto_auto_auto] md:items-center md:gap-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#1b1a19]">{p.name}</p>
                  <p className="font-mono text-[11px] text-[#605e5c]">{p.code}</p>
                  {p.description ? (
                    <p className="mt-0.5 truncate text-[11px] text-[#8a8886]">
                      {p.description}
                    </p>
                  ) : null}
                </div>
                <div className="min-w-0 text-sm text-[#323130]">
                  <p className="truncate font-medium">{p.siteCode ?? '—'}</p>
                  <p className="truncate text-[11px] text-[#605e5c]">
                    {p.siteName ?? p.siteId.slice(0, 8)}
                  </p>
                </div>
                <span
                  className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${
                    p.isActive
                      ? 'bg-emerald-50 text-emerald-800 ring-emerald-200/80'
                      : 'bg-slate-50 text-slate-600 ring-slate-200/80'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      p.isActive ? 'bg-emerald-500' : 'bg-slate-400'
                    }`}
                  />
                  {p.isActive ? 'Active' : 'Inactive'}
                </span>
                <span className="text-[11px] text-[#605e5c]">
                  {formatDate(p.createdAt)}
                </span>
                <div className="flex flex-wrap justify-end gap-1">
                  <button
                    type="button"
                    className={`${btnSecondary} !px-2 !py-1 text-[11px]`}
                    onClick={() => setEditTarget(p)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className={`${btnSecondary} !px-2 !py-1 text-[11px]`}
                    disabled={busyId === p.id}
                    onClick={() => void toggleActive(p)}
                  >
                    <ShieldOff className="h-3 w-3" />
                    {p.isActive ? 'Deactivate' : 'Reactivate'}
                  </button>
                  <button
                    type="button"
                    className={`${btnSecondary} !px-2 !py-1 text-[11px] !text-rose-700`}
                    disabled={busyId === p.id}
                    onClick={() => void onDelete(p)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {!loading && filtered.length > 0 ? (
        <p className="mt-2 text-[11px] text-[#605e5c]">
          Showing {filtered.length} of {rows.length} site posts
        </p>
      ) : null}

      {createOpen ? (
        <CreateSitePostModal
          sites={sites}
          onClose={() => setCreateOpen(false)}
          onCreated={async () => {
            setCreateOpen(false);
            await refresh();
          }}
        />
      ) : null}

      {editTarget ? (
        <EditSitePostModal
          post={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={async () => {
            setEditTarget(null);
            await refresh();
          }}
        />
      ) : null}
    </BranchShell>
  );
}

function CreateSitePostModal({
  sites,
  onClose,
  onCreated,
}: {
  sites: Site[];
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const [siteId, setSiteId] = useState(sites[0]?.id ?? '');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await createSitePost({
        siteId,
        code: code.trim(),
        name: name.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
      });
      await onCreated();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Add site post"
      description="A guard duty point inside a geofenced site — separate from access-point gates."
      onClose={onClose}
    >
      <form className="space-y-3" onSubmit={onSubmit}>
        {error ? (
          <p className="rounded-md bg-rose-50 px-2.5 py-2 text-xs text-rose-800">
            {error}
          </p>
        ) : null}
        <label className="block text-xs font-medium text-[#323130]">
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
        <label className="block text-xs font-medium text-[#323130]">
          Code
          <input
            className={`${inputCls} mt-1`}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="POST-01"
            required
            minLength={2}
          />
        </label>
        <label className="block text-xs font-medium text-[#323130]">
          Post name
          <input
            className={`${inputCls} mt-1`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Main Gate Post"
            required
            minLength={2}
          />
        </label>
        <label className="block text-xs font-medium text-[#323130]">
          Description (optional)
          <input
            className={`${inputCls} mt-1`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Static guard post beside the main entrance"
          />
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={saving}>
            {saving ? 'Saving…' : 'Create post'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditSitePostModal({
  post,
  onClose,
  onSaved,
}: {
  post: SitePost;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [code, setCode] = useState(post.code);
  const [name, setName] = useState(post.name);
  const [description, setDescription] = useState(post.description ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await updateSitePost(post.id, {
        code: code.trim(),
        name: name.trim(),
        description: description.trim() ? description.trim() : null,
      });
      await onSaved();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Edit site post"
      description={`${post.code} · ${post.siteCode ?? 'site'}`}
      onClose={onClose}
    >
      <form className="space-y-3" onSubmit={onSubmit}>
        {error ? (
          <p className="rounded-md bg-rose-50 px-2.5 py-2 text-xs text-rose-800">
            {error}
          </p>
        ) : null}
        <label className="block text-xs font-medium text-[#323130]">
          Code
          <input
            className={`${inputCls} mt-1`}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
        </label>
        <label className="block text-xs font-medium text-[#323130]">
          Post name
          <input
            className={`${inputCls} mt-1`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <label className="block text-xs font-medium text-[#323130]">
          Description (optional)
          <input
            className={`${inputCls} mt-1`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
