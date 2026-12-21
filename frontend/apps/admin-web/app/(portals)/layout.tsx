'use client';

import { clearSession, getSessionUser, getToken, setSession } from '@pssms/auth';
import {
  defaultPortal,
  navForUser,
  pathAllows,
} from '@pssms/permissions';
import { currentAdminProfile } from '@pssms/api-client';
import { AdminShell } from '@pssms/ui';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function PortalsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userRole, setUserRole] = useState('');
  const [denied, setDenied] = useState(false);
  const [nav, setNav] = useState<ReturnType<typeof navForUser>>([]);

  const [ready, setReady] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let disposed = false;
    let pending = false;
    async function sync() {
      const previous = getSessionUser();
      if (!previous || pending || document.hidden) return;
      pending = true;
      try {
        const profile = await currentAdminProfile();
        const token = getToken();
        if (disposed || !token || getSessionUser()?.id !== profile.id) return;
        if (JSON.stringify(previous) !== JSON.stringify(profile)) {
          setSession(token, profile);
          setVersion(v => v + 1);
        }
      } catch {
        if (!disposed && !getSessionUser()) router.replace('/login');
      } finally {
        pending = false;
      }
    }
    void sync();
    const timer = window.setInterval(sync, 30000);
    window.addEventListener('focus', sync);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', sync);
    };
  }, [router]);

  useEffect(() => {
    const user = getSessionUser();
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.mustChangePassword) {
      router.replace('/change-password');
      return;
    }
    setReady(true);
    setUserName(user.fullName);
    setUserEmail(user.email);
    setUserRole(
      (user.roles[0] ?? 'USER').replace(/_/g, ' ').toLowerCase(),
    );
    setNav(navForUser(user));
    setDenied(!pathAllows(user, pathname));
  }, [pathname, router, version]);

  function logout() {
    clearSession();
    router.push('/login');
  }

  // The nested portal menus read the browser session at mount.
  if (!ready) return <main role="status" className="p-6 text-sm">Loading portal…</main>;

  if (denied) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7FB] p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-semibold text-slate-900">Access denied</h1>
          <p className="mt-2 text-sm text-slate-500">
            Your role does not have permission for this portal.
          </p>
          <button
            type="button"
            onClick={() => router.push(defaultPortal(getSessionUser()))}
            className="mt-4 rounded-md bg-[#0078d4] px-4 py-2 text-sm font-medium text-white hover:bg-[#106ebe]"
          >
            Go to home
          </button>
        </div>
      </div>
    );
  }

  return (
    <AdminShell
      key={version}
      userName={userName}
      userEmail={userEmail}
      userRole={userRole}
      nav={nav}
      pathname={pathname}
      onLogout={logout}
    >
      {children}
    </AdminShell>
  );
}
