'use client';

import {
  clearContractorSession,
  getContractorSessionUser,
  getContractorToken,
  setContractorSession,
} from '@pssms/auth';
import { PortalChangePassword } from '../../_components/portal-password';

export default function ContractorChangePasswordPage() {
  return (
    <PortalChangePassword
      homePath="/contractor"
      loginPath="/contractor/login"
      accent="#1d4ed8"
      getToken={getContractorToken}
      getUser={getContractorSessionUser}
      setSession={setContractorSession}
      clearSession={clearContractorSession}
    />
  );
}
