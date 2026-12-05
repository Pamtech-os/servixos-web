import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  PREVIEW_COOKIE,
  PREVIEW_HEADER,
  PREVIEW_MAX_AGE_SECONDS,
  PREVIEW_PARAM,
  PREVIEW_TOKEN_MAX_LENGTH,
} from '@/lib/website/site-preview';

const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? 'servixos.com';
const RESERVED = new Set(['www', 'app', 'app-dev']);

/** Rewrites (or passes through) a site request, keeping any `?preview=` token for later requests. */
function siteResponse(req: NextRequest, rewriteTo?: URL): NextResponse {
  const token = req.nextUrl.searchParams.get(PREVIEW_PARAM);
  if (!token || token.length > PREVIEW_TOKEN_MAX_LENGTH) {
    return rewriteTo ? NextResponse.rewrite(rewriteTo) : NextResponse.next();
  }

  const headers = new Headers(req.headers);
  headers.set(PREVIEW_HEADER, token);
  const res = rewriteTo
    ? NextResponse.rewrite(rewriteTo, { request: { headers } })
    : NextResponse.next({ request: { headers } });
  // Host-only cookie: it stays on this site's subdomain.
  res.cookies.set(PREVIEW_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: PREVIEW_MAX_AGE_SECONDS,
  });
  return res;
}

export function middleware(req: NextRequest) {
  const hostname = req.headers.get('host') ?? '';
  const host = hostname.replace(/:.*$/, ''); // strip port for local dev

  if (host.endsWith(`.${ROOT_DOMAIN}`)) {
    const subdomain = host.slice(0, -(ROOT_DOMAIN.length + 1));

    if (subdomain && !RESERVED.has(subdomain) && !req.nextUrl.pathname.startsWith('/sites/')) {
      const url = req.nextUrl.clone();
      url.pathname = `/sites/${subdomain}${url.pathname}`;
      return siteResponse(req, url);
    }
  }

  // Local dev reaches sites at /sites/<subdomain> directly.
  if (req.nextUrl.pathname.startsWith('/sites/')) return siteResponse(req);

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
