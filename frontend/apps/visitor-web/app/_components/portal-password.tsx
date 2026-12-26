'use client';

import { changePassword, redeemPasswordResetOtp } from '@pssms/api-client';
import type { SessionUser } from '@pssms/auth';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';

export function PortalChangePassword({
  homePath,
  loginPath,
  accent,
  getToken,
  getUser,
  setSession,
  clearSession,
}: {
  homePath: string;
  loginPath: string;
  accent: string;
  getToken: () => string | null;
  getUser: () => SessionUser | null;
  setSession: (
    token: string,
    user: SessionUser,
    refreshToken?: string,
  ) => void;
  clearSession: () => void;
}) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [email, setEmail] = useState('');
  const [forced, setForced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const user = getUser();
    if (!user || !getToken()) {
      router.replace(loginPath);
      return;
    }
    setEmail(user.email);
    setForced(user.mustChangePassword === true);
  }, [getToken, getUser, loginPath, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirm) {
      setError('New password and confirmation do not match');
      return;
    }
    const token = getToken();
    if (!token) {
      router.replace(loginPath);
      return;
    }
    setLoading(true);
    try {
      const result = await changePassword(
        { currentPassword, newPassword },
        token,
      );
      setSession(
        result.tokens.accessToken,
        result.user,
        result.tokens.refreshToken,
      );
      router.replace(homePath);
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
          className="mt-6 w-full rounded-md px-4 py-2.5 font-semibold text-white disabled:opacity-60"
          style={{ backgroundColor: accent }}
        >
          {loading ? 'Saving…' : 'Save password'}
        </button>
        {!forced ? (
          <button
            type="button"
            onClick={() => router.replace(homePath)}
            className="mt-3 w-full text-sm font-semibold text-slate-600"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            clearSession();
            router.replace(loginPath);
          }}
          className="mt-3 w-full text-sm font-semibold text-slate-600"
        >
          Sign out
        </button>
      </form>
    </main>
  );
}

export function PortalResetPassword({
  loginPath,
  accent,
}: {
  loginPath: string;
  accent: string;
}) {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirm) {
      setError('New password and confirmation do not match');
      return;
    }
    setLoading(true);
    try {
      await redeemPasswordResetOtp({
        email: email.trim(),
        otp: otp.trim(),
        newPassword,
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed');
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
          Reset password with OTP
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Ask HIGHLINK super admin or admin to email a one-time code, then choose a
          new password.
        </p>
        {done ? (
          <p className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            Password updated. Sign in with the new password.
          </p>
        ) : (
          <>
            <label className="mt-6 block text-sm text-slate-600">
              Email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="mt-4 block text-sm text-slate-600">
              OTP from email
              <input
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono"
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
              className="mt-6 w-full rounded-md px-4 py-2.5 font-semibold text-white disabled:opacity-60"
              style={{ backgroundColor: accent }}
            >
              {loading ? 'Saving…' : 'Save new password'}
            </button>
          </>
        )}
        <Link
          href={loginPath}
          className="mt-4 block text-center text-sm font-semibold"
          style={{ color: accent }}
        >
          Back to sign in
        </Link>
      </form>
    </main>
  );
}
