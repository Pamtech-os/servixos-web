export const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? 'servixos.com';

/** Subdomains of ROOT_DOMAIN that are the platform itself, never a business site. */
export const RESERVED_SUBDOMAINS = ['www', 'app', 'app-dev'];

/** Hosts that serve a business site, as a regex for next.config `has` (matched whole). */
export const SITE_HOST_PATTERN = `(?!(?:${RESERVED_SUBDOMAINS.join('|')})\\.)[a-z0-9-]+\\.${ROOT_DOMAIN.replace(/\./g, '\\.')}`;
