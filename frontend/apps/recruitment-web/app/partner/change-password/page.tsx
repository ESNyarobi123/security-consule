'use client';

import { changePassword } from '@pssms/api-client';
import {
  clearPartnerSession,
  getPartnerSessionUser,
  getPartnerToken,
  setPartnerSession,
} from '@pssms/auth';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';

export default function PartnerChangePasswordPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [email, setEmail] = useState('');
  const [forced, setForced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const user = getPartnerSessionUser();
    if (!user || !getPartnerToken()) {
      router.replace('/partner/login');
      return;
    }
    setEmail(user.email);
    setForced(user.mustChangePassword === true);
  }, [router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirm) {
      setError('New password and confirmation do not match');
      return;
    }
    const token = getPartnerToken();
    if (!token) {
      router.replace('/partner/login');
      return;
    }
    setLoading(true);
    try {
      const result = await changePassword(
        { currentPassword, newPassword },
        token,
      );
      setPartnerSession(
        result.tokens.accessToken,
        result.user,
        result.tokens.refreshToken,
      );
      router.replace('/partner/requests');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password change failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"
      >
        <h1 className="text-2xl font-semibold text-slate-900">
          {forced ? 'Set a new password' : 'Change password'}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Update the password for {email || 'this account'}.
        </p>
        <label className="mt-6 block text-sm text-slate-600">
          Current password
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="mt-4 block text-sm text-slate-600">
          New password
          <input
            type="password"
            required
            minLength={10}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="mt-4 block text-sm text-slate-600">
          Confirm new password
          <input
            type="password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
          />
        </label>
        {error ? (
          <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={loading}
          className="mt-6 w-full rounded-md bg-indigo-700 px-4 py-2.5 font-semibold text-white disabled:opacity-60"
        >
          {loading ? 'Saving…' : 'Save password'}
        </button>
        {!forced ? (
          <button
            type="button"
            onClick={() => router.replace('/partner/requests')}
            className="mt-3 w-full text-sm font-semibold text-slate-600"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            clearPartnerSession();
            router.replace('/partner/login');
          }}
          className="mt-3 w-full text-sm font-semibold text-slate-600"
        >
          Sign out
        </button>
      </form>
    </main>
  );
}
