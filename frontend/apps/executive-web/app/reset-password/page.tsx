'use client';

import { redeemPasswordResetOtp } from '@pssms/api-client';
import Link from 'next/link';
import { FormEvent, useState } from 'react';

export default function ExecutiveResetPasswordPage() {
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
    <main className="flex min-h-screen items-center justify-center bg-[#f4f7fb] px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm"
      >
        <h1 className="text-2xl font-semibold text-slate-900">
          Reset password with OTP
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Ask HIGHLINK super admin or admin to email a one-time code, then choose a
          new password.
        </p>
        {done ? (
          <p className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            Password updated. Sign in with the new password.
          </p>
        ) : (
          <>
            <label className="mt-6 block text-sm font-medium text-slate-700">
              Email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5"
              />
            </label>
            <label className="mt-4 block text-sm font-medium text-slate-700">
              OTP from email
              <input
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono"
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
              {loading ? 'Saving…' : 'Save new password'}
            </button>
          </>
        )}
        <Link
          href="/login"
          className="mt-4 block text-center text-sm font-semibold text-[#0078d4]"
        >
          Back to sign in
        </Link>
      </form>
    </main>
  );
}
