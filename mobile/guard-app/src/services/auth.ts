import { apiRequest, logoutRemote } from '@/services/api';
import {
  clearSession,
  setSession,
  type GuardUser,
} from '@/services/auth-store';
import { clearGuardFieldCaches, getMyDuty } from '@/services/duty';

type LoginResponse = {
  tokens: {
    accessToken: string;
    refreshToken: string;
    tokenType: string;
    expiresIn: number;
  };
  user: GuardUser & {
    permissions: string[];
    allowedBranchIds: string[];
    allowedSiteIds: string[];
    mustChangePassword?: boolean;
  };
};

export async function login(
  email: string,
  password: string,
  mfaCode?: string,
): Promise<GuardUser> {
  const data = await apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: { email, password, mfaCode },
    auth: false,
  });

  const user: GuardUser = {
    id: data.user.id,
    email: data.user.email,
    fullName: data.user.fullName,
    organizationId: data.user.organizationId,
    roles: data.user.roles,
    mustChangePassword: data.user.mustChangePassword === true,
  };

  await setSession({
    accessToken: data.tokens.accessToken,
    refreshToken: data.tokens.refreshToken,
    user,
  });

  // A previous install may still hold the deleted Warehouse A duty and
  // patrol copies. Clear them, then load this guard's live assignment.
  await clearGuardFieldCaches();
  await getMyDuty().catch(() => null);

  return user;
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<GuardUser> {
  const data = await apiRequest<LoginResponse>('/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
  });
  const user: GuardUser = {
    id: data.user.id,
    email: data.user.email,
    fullName: data.user.fullName,
    organizationId: data.user.organizationId,
    roles: data.user.roles,
    mustChangePassword: false,
  };
  await setSession({
    accessToken: data.tokens.accessToken,
    refreshToken: data.tokens.refreshToken,
    user,
  });
  return user;
}

export async function redeemPasswordResetOtp(body: {
  email: string;
  otp: string;
  newPassword: string;
}): Promise<void> {
  await apiRequest('/auth/password-reset/otp', {
    method: 'POST',
    body,
    auth: false,
  });
}

export async function logout(): Promise<void> {
  // Review 2026-11-25 (HIGH): revoke the refresh token server-side
  // (best-effort) so a copied token dies with the sign-out.
  await logoutRemote();
  await clearGuardFieldCaches();
  await clearSession();
}
