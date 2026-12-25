import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const OPS_PUBLIC = ['/login', '/reset-password'];
const OWNER_LOGIN = '/owner/login';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const parkingToken = request.cookies.get('pssms_parking_token');
  const ownerToken = request.cookies.get('pssms_owner_token');

  const isOwnerRoute =
    pathname === OWNER_LOGIN ||
    pathname === '/owner/reset-password' ||
    pathname === '/owner' ||
    pathname.startsWith('/owner/');

  if (isOwnerRoute) {
    if (
      (pathname === OWNER_LOGIN || pathname === '/owner/reset-password') &&
      ownerToken &&
      pathname === OWNER_LOGIN
    ) {
      return NextResponse.redirect(new URL('/owner', request.url));
    }
    if (
      pathname !== OWNER_LOGIN &&
      pathname !== '/owner/reset-password' &&
      !ownerToken
    ) {
      return NextResponse.redirect(new URL(OWNER_LOGIN, request.url));
    }
    if (
      ownerToken &&
      pathname !== '/owner/change-password' &&
      pathname !== OWNER_LOGIN &&
      pathname !== '/owner/reset-password'
    ) {
      const raw = request.cookies.get('pssms_owner_user')?.value;
      if (raw) {
        try {
          const user = JSON.parse(decodeURIComponent(raw)) as {
            mustChangePassword?: boolean;
          };
          if (user.mustChangePassword) {
            return NextResponse.redirect(
              new URL('/owner/change-password', request.url),
            );
          }
        } catch {
          /* ignore malformed session cookie */
        }
      }
    }
    return NextResponse.next();
  }

  if (OPS_PUBLIC.includes(pathname) && parkingToken) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }
  if (!OPS_PUBLIC.includes(pathname) && !parkingToken) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  if (parkingToken && pathname !== '/change-password') {
    const raw = request.cookies.get('pssms_parking_user')?.value;
    if (raw) {
      try {
        const user = JSON.parse(decodeURIComponent(raw)) as {
          mustChangePassword?: boolean;
        };
        if (user.mustChangePassword) {
          return NextResponse.redirect(new URL('/change-password', request.url));
        }
      } catch {
        /* ignore malformed session cookie */
      }
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
