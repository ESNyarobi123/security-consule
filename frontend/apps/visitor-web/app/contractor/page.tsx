'use client';

import {
  getContractorMe,
  listContractorEntries,
  type ContractorVisitProfile,
  type VisitorEntry,
} from '@pssms/api-client';
import {
  clearContractorSession,
  getContractorSessionUser,
  getContractorToken,
} from '@pssms/auth';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { BookVisitForm } from '../_components/BookVisitForm';

function fmtDate(value?: string | null) {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString();
  } catch {
    return value;
  }
}

export default function ContractorSelfViewPage() {
  const router = useRouter();
  const [me, setMe] = useState<ContractorVisitProfile | null>(null);
  const [entries, setEntries] = useState<VisitorEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [bookedRef, setBookedRef] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!getContractorToken()) {
      router.replace('/contractor/login');
      return;
    }
    if (getContractorSessionUser()?.mustChangePassword) {
      router.replace('/contractor/change-password');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [profile, entryRows] = await Promise.all([
        getContractorMe(),
        listContractorEntries(),
      ]);
      setMe(profile);
      setEntries(entryRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  function signOut() {
    clearContractorSession();
    router.replace('/contractor/login');
  }

  const session = getContractorSessionUser();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
            Site contractor
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">
            My visits
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {me
              ? `${me.fullName} · ${me.email}`
              : session?.email ?? 'Contractor portal'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Request a visit, then wait for host approval. The gate code is sent
            to your email/phone — not shown here.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
          <a
            href="/contractor/change-password"
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            Password
          </a>
          <button
            type="button"
            onClick={signOut}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            Sign out
          </button>
        </div>
      </header>

      {error ? (
        <p className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}

      {bookedRef ? (
        <p className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Appointment {bookedRef} submitted. Keep the reference — the gate code
          comes after host approval.
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <div className="space-y-8">
          <section>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Request appointment
            </h2>
            <BookVisitForm
              mode="self"
              token={getContractorToken() ?? undefined}
              defaultVisitKind="CONTRACTOR"
              defaultName={me?.fullName ?? ''}
              defaultEmail={me?.email ?? session?.email ?? ''}
              defaultCompany="Vendor Logistics Ltd"
              onSuccess={(a) => {
                setBookedRef(a.referenceNumber);
                void refresh();
              }}
            />
          </section>
          <section>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Appointments ({me?.appointmentCount ?? 0})
            </h2>
            {me?.appointments?.length ? (
              <ul className="mt-3 space-y-2">
                {me.appointments.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-slate-900">
                        {a.referenceNumber}
                      </p>
                      <span className="text-xs font-medium uppercase text-blue-700">
                        {a.status}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600">
                      {a.purpose}
                    </p>
                    <p className="text-xs text-slate-500">
                      {a.siteName ?? a.siteCode ?? 'Site'} · Host{' '}
                      {a.hostName ?? '—'} · {fmtDate(a.validFrom)} →{' '}
                      {fmtDate(a.validUntil)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Gate code is sent after host approval — not shown here.
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500">
                No appointments linked to this account yet.
              </p>
            )}
          </section>

          <section>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Gate entries
            </h2>
            {entries.length ? (
              <ul className="mt-3 space-y-2">
                {entries.map((e) => (
                  <li
                    key={e.id}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-slate-900">
                        {e.visitorName}
                      </p>
                      <span className="text-xs font-medium uppercase text-slate-600">
                        {e.result}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600">
                      {fmtDate(e.recordedAt)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500">
                No gate verification entries yet.
              </p>
            )}
          </section>

          <p className="text-xs text-slate-400">
            Host approve and gate verify stay with the customer host / gate
            staff. Gate codes are never shown in this login.
          </p>
        </div>
      )}
    </div>
  );
}
