import type { NextConfig } from 'next';
import { appSecurityHeaders, siteSecurityHeaders } from './src/lib/security-headers';
import { SITE_HOST_PATTERN } from './src/lib/website/site-host';

// NEXT_PUBLIC_API_BASE_URL must be a full URL (e.g. https://api-dev.servixos.com/api)
const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'https://api-dev.servixos.com/api';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  images: {
    // Logos and website photos are served from the storage CDN.
    remotePatterns: [{ protocol: 'https', hostname: 'res.cloudinary.com' }],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts', 'framer-motion'],
  },
  async headers() {
    const siteHeaders = siteSecurityHeaders(API_BASE);
    // Later rules override earlier ones key by key: business sites (on their subdomain, or at
    // /sites/* in local dev) swap the app's headers for the stricter site set.
    return [
      { source: '/:path*', headers: appSecurityHeaders(API_BASE) },
      { source: '/sites/:path*', headers: siteHeaders },
      { source: '/:path*', has: [{ type: 'host', value: SITE_HOST_PATTERN }], headers: siteHeaders },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api-proxy/:path*',
        destination: `${API_BASE}/:path*`,
      },
    ];
  },
};

export default nextConfig;
