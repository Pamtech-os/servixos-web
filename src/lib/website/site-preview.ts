// Shared by the middleware (edge) and the site renderer, so keep this free of server-only imports.

/** Query param on the signed link from `POST /website/preview`. */
export const PREVIEW_PARAM = 'preview';
/** Keeps the token across in-site navigation, which drops the query string. */
export const PREVIEW_COOKIE = 'site_preview';
/** Carries the token on the first request, before the cookie set in its response exists. */
export const PREVIEW_HEADER = 'x-site-preview';
/** Matches the token's 1-hour lifetime. */
export const PREVIEW_MAX_AGE_SECONDS = 3600;
/** Anything longer is not a token we issued; don't forward it. */
export const PREVIEW_TOKEN_MAX_LENGTH = 2048;
