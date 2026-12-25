'use client';

import { changePassword } from '@pssms/api-client';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import {
  REFRESH_KEY,
  TOKEN_KEY,
  USER_KEY,
  clearExecutiveSession,
} from '@/lib/auth';

export default function ExecutiveChangePasswordPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [email, setEmail] = useState('');
  const [forced, setForced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem(TOKEN_KEY);
    const raw = sessionStorage.getItem(USER_KEY);
    if (!token || !raw) {
      router.replace('/login?reason=required');
      return;
    }
    try {
      const user = JSON.parse(raw) as {
        email?: string;
        mustChangePassword?: boolean;
      };
      setEmail(user.email ?? '');
      setForced(user.mustChangePassword === true);
    } catch {
      router.replace('/login?reason=required');
    }
  }, [router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirm) {
      setError('New password and confirmation do not match');
      return;
    }
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) {
      router.replace('/login?reason=required');
      return;
    }
    setLoading(true);
    try {
      const result = await changePassword(
        { currentPassword, newPassword },
        token,
      );
      sessionStorage.setItem(TOKEN_KEY, result.tokens.accessToken);
      sessionStorage.setItem(REFRESH_KEY, result.tokens.refreshToken);
      sessionStorage.setItem(USER_KEY, JSON.stringify(result.user));
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password change failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f7fb] px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm"
      >
        <h1 className="text-2xl font-semibold text-slate-900">
          {forced ? 'Set a new password' : 'Change password'}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Update the password for {email || 'this account'}.
        </p>
        <label className="mt-6 block text-sm font-medium text-slate-700">
          Current password
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5"
          />
        </label>
        <label className="mt-4 block text-sm font-medium text-slate-700">
          New password
          <input
            type="password"
            required
            minLength={10}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5"
          />
        </label>
        <label className="mt-4 block text-sm font-medium text-slate-700">
          Confirm new password
          <input
            type="password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5"
          />
        </label>
        {error ? (
          <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={loading}
          className="mt-6 w-full rounded-xl bg-[#0078d4] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          {loading ? 'Saving…' : 'Save password'}
        </button>
        {!forced ? (
          <button
            type="button"
            onClick={() => router.replace('/dashboard')}
            className="mt-3 w-full text-sm font-semibold text-slate-600"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            clearExecutiveSession();
            router.replace('/login');
          }}
          className="mt-3 w-full text-sm font-semibold text-slate-600"
        >
          Sign out
        </button>
      </form>
    </main>
  );
}
