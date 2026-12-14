import type { NextConfig } from 'next';

const API = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
const isDev = process.env.NODE_ENV !== 'production';
// HTTPS-only directives follow the real public scheme, so `next start` over plain http still loads its assets.
const httpsOnly = !isDev && (process.env.SITE_URL ?? '').startsWith('https://');

// Static CSP (rules: headers live here). 'unsafe-inline' scripts are required by Next's inline
// bootstrap; a nonce CSP would force every page to render dynamically per request.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? ' ws:' : ''}`,
  'frame-src https://www.youtube-nocookie.com https://archive.org https://drive.google.com https://mega.nz https://api.codespecters.com',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(httpsOnly ? ['upgrade-insecure-requests'] : []),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()' },
  ...(!httpsOnly
    ? []
    : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }]),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Next gzips streamed pages chunk by chunk with full flushes (~3.5x worse ratio). Behind a proxy/CDN,
  // set NEXT_COMPRESS=false and let the proxy compress the whole stream.
  compress: process.env.NEXT_COMPRESS !== 'false',
  // Metadata always in <head>: streamed metadata lands in <body>, which non-JS crawlers miss.
  htmlLimitedBots: /.*/,
  images: {
    // Next optimizer: same-origin WebP. TMDB paths are content-addressed, so cache for 30 days; one
    // quality value and few widths keep the cache (and the CPU an attacker could burn) bounded.
    minimumCacheTTL: 2_592_000,
    maximumDiskCacheSize: 1024 * 1024 * 1024,
    qualities: [75],
    imageSizes: [92, 154, 185, 342],
    deviceSizes: [500, 780, 1280],
    remotePatterns: [{ protocol: 'https', hostname: 'image.tmdb.org', pathname: '/t/p/**' }],
  },
  // The browser only ever talks to this origin; auth cookies stay first-party.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API}/:path*` }];
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
