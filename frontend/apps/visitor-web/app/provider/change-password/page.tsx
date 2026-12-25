'use client';

import {
  clearProviderSession,
  getProviderSessionUser,
  getProviderToken,
  setProviderSession,
} from '@pssms/auth';
import { PortalChangePassword } from '../../_components/portal-password';

export default function ProviderChangePasswordPage() {
  return (
    <PortalChangePassword
      homePath="/provider"
      loginPath="/provider/login"
      accent="#0f766e"
      getToken={getProviderToken}
      getUser={getProviderSessionUser}
      setSession={setProviderSession}
      clearSession={clearProviderSession}
    />
  );
}
