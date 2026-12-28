/**
 * Security headers for every response: the business app, the API proxy, and the business
 * websites served on subdomains.
 *
 * script-src keeps 'unsafe-inline' because Next.js inlines its hydration scripts and the theme
 * script; removing it needs per-request nonces, which would make every page render dynamically.
 * Scripts still can't load from any host outside this list.
 */

const STRIPE_JS = ['https://js.stripe.com', 'https://*.js.stripe.com'];
const CLOUDINARY = 'https://res.cloudinary.com';

/** https and wss origins of the API; tolerates a base URL written without a scheme. */
function apiOrigins(base: string): string[] {
  try {
    const { origin } = new URL(/^https?:\/\//.test(base) ? base : `https://${base}`);
    return [origin, origin.replace(/^http/, 'ws')];
  } catch {
    return [];
  }
}

export function securityHeaders(apiBase: string) {
  const isDev = process.env.NODE_ENV !== 'production';
  // Vercel's comment toolbar is injected on preview deployments only.
  const vercelLive = process.env.VERCEL_ENV === 'preview' ? ['https://vercel.live'] : [];

  const csp: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : []), ...STRIPE_JS, ...vercelLive],
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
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
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'self'"],
    ...(isDev ? {} : { 'upgrade-insecure-requests': [] }),
  };

  const policy = Object.entries(csp)
    .map(([directive, sources]) => [directive, ...sources].join(' '))
    .join('; ');

  return [
    { key: 'Content-Security-Policy', value: policy },
    { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
      key: 'Permissions-Policy',
      // Team calls use the camera, microphone and screen sharing; Stripe may use the Payment API.
      value: [
        'camera=(self)',
        'microphone=(self)',
        'display-capture=(self)',
        'payment=(self "https://js.stripe.com")',
        'geolocation=()',
        'usb=()',
        'serial=()',
        'bluetooth=()',
        'magnetometer=()',
        'gyroscope=()',
        'accelerometer=()',
      ].join(', '),
    },
  ];
}
