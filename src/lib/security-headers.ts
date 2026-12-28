/**
 * Security headers for the business app (`appSecurityHeaders`, set in next.config) and for the
 * public business websites on subdomains (`siteSecurityHeaders`, set by the middleware, which
 * is the only place that knows a request is for a site).
 *
 * script-src keeps 'unsafe-inline' because Next.js inlines its hydration scripts and the theme
 * script; removing it needs per-request nonces, which would make every page render dynamically.
 * Scripts still can't load from any host outside these lists.
 */

export interface SecurityHeader {
  key: string;
  value: string;
}

const STRIPE_JS = ['https://js.stripe.com', 'https://*.js.stripe.com'];
const CLOUDINARY = 'https://res.cloudinary.com';
const GOOGLE_FONTS_CSS = 'https://fonts.googleapis.com';
const GOOGLE_FONTS_FILES = 'https://fonts.gstatic.com';

const isDev = process.env.NODE_ENV !== 'production';
// Vercel's comment toolbar is injected on preview deployments only.
const vercelLive = process.env.VERCEL_ENV === 'preview' ? ['https://vercel.live'] : [];

const DISABLED_FEATURES = [
  'geolocation',
  'usb',
  'serial',
  'bluetooth',
  'magnetometer',
  'gyroscope',
  'accelerometer',
];

/** https and wss origins of the API; tolerates a base URL written without a scheme. */
function apiOrigins(base: string): string[] {
  try {
    const { origin } = new URL(/^https?:\/\//.test(base) ? base : `https://${base}`);
    return [origin, origin.replace(/^http/, 'ws')];
  } catch {
    return [];
  }
}

function buildHeaders(
  csp: Record<string, string[]>,
  frameOptions: 'SAMEORIGIN' | 'DENY',
  permissions: string[]
): SecurityHeader[] {
  const policy = Object.entries({
    ...csp,
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': [frameOptions === 'DENY' ? "'none'" : "'self'"],
    ...(isDev ? {} : { 'upgrade-insecure-requests': [] }),
  })
    .map(([directive, sources]) => [directive, ...sources].join(' '))
    .join('; ');

  return [
    { key: 'Content-Security-Policy', value: policy },
    { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
    { key: 'X-Frame-Options', value: frameOptions },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: permissions.join(', ') },
  ];
}

export function appSecurityHeaders(apiBase: string): SecurityHeader[] {
  return buildHeaders(
    {
      'default-src': ["'self'"],
      'script-src': ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : []), ...STRIPE_JS, ...vercelLive],
      'style-src': ["'self'", "'unsafe-inline'", GOOGLE_FONTS_CSS],
      'font-src': ["'self'", 'data:', GOOGLE_FONTS_FILES],
      // Website photos can come from imported sites, so any https image is allowed.
      'img-src': ["'self'", 'data:', 'blob:', 'https:'],
      'media-src': ["'self'", 'data:', 'blob:', CLOUDINARY],
      'connect-src': [
        "'self'",
        ...apiOrigins(apiBase),
        'https://api.stripe.com',
        CLOUDINARY,
        ...(isDev ? ['ws://localhost:*'] : []),
        ...vercelLive,
      ],
      'frame-src': ["'self'", 'blob:', ...STRIPE_JS, 'https://hooks.stripe.com', ...vercelLive],
      'worker-src': ["'self'", 'blob:'],
    },
    'SAMEORIGIN',
    [
      // Team calls use the camera, microphone and screen sharing; Stripe may use the Payment API.
      'camera=(self)',
      'microphone=(self)',
      'display-capture=(self)',
      'payment=(self "https://js.stripe.com")',
      ...DISABLED_FEATURES.map((f) => `${f}=()`),
    ]
  );
}

/**
 * A public site only renders the business's content and posts its booking form to the API:
 * no payments, calls or embeds, and nothing may frame it.
 */
export function siteSecurityHeaders(apiBase: string): SecurityHeader[] {
  return buildHeaders(
    {
      'default-src': ["'self'"],
      'script-src': ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : []), ...vercelLive],
      'style-src': ["'self'", "'unsafe-inline'", GOOGLE_FONTS_CSS],
      'font-src': ["'self'", 'data:', GOOGLE_FONTS_FILES],
      // Site photos can be imported from the business's old website, so any https image is allowed.
      'img-src': ["'self'", 'data:', 'blob:', 'https:'],
      'media-src': ["'self'", CLOUDINARY],
      'connect-src': ["'self'", ...apiOrigins(apiBase), ...(isDev ? ['ws://localhost:*'] : []), ...vercelLive],
      'frame-src': vercelLive.length ? vercelLive : ["'none'"],
      'worker-src': ["'self'"],
    },
    'DENY',
    ['camera=()', 'microphone=()', 'display-capture=()', 'payment=()', ...DISABLED_FEATURES.map((f) => `${f}=()`)]
  );
}
