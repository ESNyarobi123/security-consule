import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PUBLIC = ['/login', '/register', '/reset-password'];

export function middleware(request: NextRequest) {
  const token = request.cookies.get('pssms_customer_token');
  const { pathname } = request.nextUrl;

  if (PUBLIC.includes(pathname) && token) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }
  if (!PUBLIC.includes(pathname) && !token) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  if (token && pathname !== '/change-password') {
    const raw = request.cookies.get('pssms_customer_user')?.value;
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
