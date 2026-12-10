import { timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import {
  SITE_REVALIDATE_SECRET_HEADER,
  SUBDOMAIN_PATTERN,
  siteCacheTag,
} from '@/lib/website/site-cache';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Constant-time compare, so the secret can't be guessed byte by byte from response timing. */
function secretMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Called by the API after a business changes its website, so the public site
 * shows the change on the next visit instead of after the cache timer.
 * Body: `{ "subdomain": "acme" }`, authenticated by the shared secret header
 * (NEXT_SITE_REVALIDATE_SECRET, the same value as the API's SITE_REVALIDATE_SECRET).
 */
export async function POST(req: Request) {
  const secret = process.env.NEXT_SITE_REVALIDATE_SECRET;
  // Not configured: behave as if the route doesn't exist.
  if (!secret) return NextResponse.json({ ok: false }, { status: 404 });

  const given = req.headers.get(SITE_REVALIDATE_SECRET_HEADER) ?? '';
  if (!secretMatches(given, secret)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let subdomain: unknown;
  try {
    ({ subdomain } = (await req.json()) as { subdomain?: unknown });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (typeof subdomain !== 'string' || !SUBDOMAIN_PATTERN.test(subdomain)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  revalidateTag(siteCacheTag(subdomain));
  return NextResponse.json({ ok: true });
}
