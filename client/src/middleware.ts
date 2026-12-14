import { NextResponse, type NextRequest } from 'next/server';

/**
 * First gate for /admin pages: no session cookie → login. It can't verify the JWT
 * (the secret stays on the API); every admin request is re-checked by the API guard.
 */
export function middleware(req: NextRequest) {
  if (req.cookies.has('mb_access') || req.cookies.has('mb_refresh')) return NextResponse.next();
  const login = new URL('/admin/login', req.url);
  login.searchParams.set('next', req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/admin', '/admin/((?!login).*)'],
};
