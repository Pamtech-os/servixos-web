import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import type { WebsitePublicData } from './types';
import { PREVIEW_COOKIE, PREVIEW_HEADER } from '@/lib/website/site-preview';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'https://api-dev.servixos.com/api';

export interface SiteData {
  data: WebsitePublicData;
  /** True when rendered from a signed preview link, which also works for drafts. */
  isPreview: boolean;
}

async function fetchSiteData(url: string, init: RequestInit): Promise<WebsitePublicData | null> {
  try {
    const res = await fetch(url, { ...init, headers: { 'x-channel': 'web' } });
    if (!res.ok) return null;
    const json = await res.json();
    return (json.data as WebsitePublicData) ?? null;
  } catch {
    return null;
  }
}

/**
 * Cached per request: the layout and the page both call this, and both fetches are
 * `no-store`, so without it the API would be hit twice per render.
 */
export const getWebsiteData = cache(async (subdomain: string): Promise<SiteData | null> => {
  const token =
    (await headers()).get(PREVIEW_HEADER) ?? (await cookies()).get(PREVIEW_COOKIE)?.value;

  if (token) {
    // The API rejects a token issued for a different subdomain, so one site's draft can't be shown
    // under another's address.
    const data = await fetchSiteData(
      `${API_BASE}/website/preview/${encodeURIComponent(subdomain)}?token=${encodeURIComponent(token)}`,
      { cache: 'no-store' }
    );
    if (data) return { data, isPreview: true };
  }

  // no-store: an owner's change must show on the very next visit, with no cache to clear.
  const data = await fetchSiteData(`${API_BASE}/website/public/${encodeURIComponent(subdomain)}`, {
    cache: 'no-store',
  });
  return data ? { data, isPreview: false } : null;
});
