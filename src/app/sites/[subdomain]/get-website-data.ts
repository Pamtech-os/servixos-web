import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import type { WebsitePublicData } from './types';
import { PREVIEW_COOKIE, PREVIEW_HEADER } from '@/lib/website/site-preview';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'https://api-dev.servixos.com/api';

export interface SiteData {
  data: WebsitePublicData;
  /** True only for a draft, shown through a signed preview link; a published site never is. */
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

  // no-store: an owner's change must show on the very next visit, with no cache to clear.
  const publicData = fetchSiteData(`${API_BASE}/website/public/${encodeURIComponent(subdomain)}`, {
    cache: 'no-store',
  });
  // Both endpoints serve the same saved config; the public one only 404s until it's published. So a
  // token doesn't make this a draft: the owner's "Preview" link, or its hour-long cookie, opens a
  // published site too. Fetched in parallel so a draft costs no extra round trip.
  // The API rejects a token issued for a different subdomain, so one site's draft can't be shown
  // under another's address.
  const previewData = token
    ? fetchSiteData(
        `${API_BASE}/website/preview/${encodeURIComponent(subdomain)}?token=${encodeURIComponent(token)}`,
        { cache: 'no-store' }
      )
    : Promise.resolve(null);

  const [published, draft] = await Promise.all([publicData, previewData]);
  if (published) return { data: published, isPreview: false };
  return draft ? { data: draft, isPreview: true } : null;
});
