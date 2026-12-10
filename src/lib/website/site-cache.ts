// Shared by the site renderer and the revalidate route, so both name the same cache entry.

/** Cache tag on a site's public data; clearing it shows the owner's latest changes. */
export const siteCacheTag = (subdomain: string): string => `site:${subdomain.toLowerCase()}`;

/** Fallback refresh if an on-demand revalidation from the API is ever missed. */
export const SITE_REVALIDATE_SECONDS = 300;

/** Header carrying the secret shared with the API. */
export const SITE_REVALIDATE_SECRET_HEADER = 'x-revalidate-secret';

/** DNS label rules: what the API can have stored as a subdomain. */
export const SUBDOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
