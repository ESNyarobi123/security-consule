import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const CONTRACTOR_LOGIN = '/contractor/login';
const CONSULTANT_LOGIN = '/consultant/login';
const PROVIDER_LOGIN = '/provider/login';

function gateExternalLane(
  request: NextRequest,
  opts: {
    loginPath: string;
    homePath: string;
    resetPath: string;
    changePath: string;
    tokenCookie: string;
    userCookie: string;
    isRoute: (pathname: string) => boolean;
  },
) {
  const { pathname } = request.nextUrl;
  if (!opts.isRoute(pathname)) return null;

  const token = request.cookies.get(opts.tokenCookie);
  const isPublic =
    pathname === opts.loginPath || pathname === opts.resetPath;
  if (pathname === opts.loginPath && token) {
    return NextResponse.redirect(new URL(opts.homePath, request.url));
  }
  if (!isPublic && !token) {
    return NextResponse.redirect(new URL(opts.loginPath, request.url));
  }
  if (token && pathname !== opts.changePath && !isPublic) {
    const raw = request.cookies.get(opts.userCookie)?.value;
    if (raw) {
      try {
        const user = JSON.parse(decodeURIComponent(raw)) as {
          mustChangePassword?: boolean;
        };
        if (user.mustChangePassword) {
          return NextResponse.redirect(new URL(opts.changePath, request.url));
        }
      } catch {
        /* ignore malformed session cookie */
      }
    }
  }
  return NextResponse.next();
}

export function middleware(request: NextRequest) {
  const contractor = gateExternalLane(request, {
    loginPath: CONTRACTOR_LOGIN,
    homePath: '/contractor',
    resetPath: '/contractor/reset-password',
    changePath: '/contractor/change-password',
    tokenCookie: 'pssms_contractor_token',
    userCookie: 'pssms_contractor_user',
    isRoute: (pathname) =>
      pathname === CONTRACTOR_LOGIN ||
      pathname === '/contractor' ||
      pathname.startsWith('/contractor/'),
  });
  if (contractor) return contractor;

  const consultant = gateExternalLane(request, {
    loginPath: CONSULTANT_LOGIN,
    homePath: '/consultant',
    resetPath: '/consultant/reset-password',
    changePath: '/consultant/change-password',
    tokenCookie: 'pssms_consultant_token',
    userCookie: 'pssms_consultant_user',
    isRoute: (pathname) =>
      pathname === CONSULTANT_LOGIN ||
      pathname === '/consultant' ||
      pathname.startsWith('/consultant/'),
  });
  if (consultant) return consultant;

  const provider = gateExternalLane(request, {
    loginPath: PROVIDER_LOGIN,
    homePath: '/provider',
    resetPath: '/provider/reset-password',
    changePath: '/provider/change-password',
    tokenCookie: 'pssms_provider_token',
    userCookie: 'pssms_provider_user',
    isRoute: (pathname) =>
      pathname === PROVIDER_LOGIN ||
      pathname === '/provider' ||
      pathname.startsWith('/provider/'),
  });
  if (provider) return provider;

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/contractor',
    '/contractor/:path*',
    '/consultant',
    '/consultant/:path*',
    '/provider',
    '/provider/:path*',
  ],
};
