'use client';

import {
  clearConsultantSession,
  getConsultantSessionUser,
  getConsultantToken,
  setConsultantSession,
} from '@pssms/auth';
import { PortalChangePassword } from '../../_components/portal-password';

export default function ConsultantChangePasswordPage() {
  return (
    <PortalChangePassword
      homePath="/consultant"
      loginPath="/consultant/login"
      accent="#4338ca"
      getToken={getConsultantToken}
      getUser={getConsultantSessionUser}
      setSession={setConsultantSession}
      clearSession={clearConsultantSession}
    />
  );
}
