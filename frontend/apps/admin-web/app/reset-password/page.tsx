'use client';

import { redeemPasswordResetOtp } from '@pssms/api-client';
import { KeyRound, Shield } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useState } from 'react';

export default function ResetPasswordPage() {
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
    <div className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden px-4 py-12">
      <div className="absolute inset-0 bg-gradient-to-br from-[#071526] via-[#0b1f3a] to-[#0d9488]" />
      <form
        onSubmit={onSubmit}
        className="relative z-10 w-full max-w-md rounded-3xl border border-white/20 bg-white/95 p-8 shadow-2xl backdrop-blur"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-[#0078d4]/20 bg-[#eff6fc] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0078d4]">
          <Shield className="h-3.5 w-3.5" />
          Security
        </div>
        <h1 className="mt-4 flex items-center gap-2 text-2xl font-bold text-[#1b1a19]">
          <KeyRound className="h-6 w-6 text-[#0078d4]" />
          Reset password with OTP
        </h1>
        <p className="mt-2 text-sm text-[#605e5c]">
          Ask super admin or admin to email a one-time code, then choose a new
          password. The code expires after 30 minutes.
        </p>

        {done ? (
          <p className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            Password updated. Sign in with the new password.
          </p>
        ) : (
          <>
            <label className="mt-6 block text-sm font-medium text-[#323130]">
              Email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#c8c6c4] px-3.5 py-2.5 outline-none focus:border-[#0078d4]"
              />
            </label>
            <label className="mt-4 block text-sm font-medium text-[#323130]">
              OTP from email
              <input
                inputMode="numeric"
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#c8c6c4] px-3.5 py-2.5 font-mono outline-none focus:border-[#0078d4]"
              />
            </label>
            <label className="mt-4 block text-sm font-medium text-[#323130]">
              New password
              <input
                type="password"
                required
                minLength={10}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#c8c6c4] px-3.5 py-2.5 outline-none focus:border-[#0078d4]"
              />
            </label>
            <label className="mt-4 block text-sm font-medium text-[#323130]">
              Confirm new password
              <input
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#c8c6c4] px-3.5 py-2.5 outline-none focus:border-[#0078d4]"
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
              className="mt-6 w-full rounded-xl bg-gradient-to-r from-[#0078d4] to-teal-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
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
    </div>
  );
}
