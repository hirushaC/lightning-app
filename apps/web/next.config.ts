import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * Two hosting modes:
 * - Embedded (default): the API runs inside this app's route handlers (src/app/api/v1).
 * - Proxy: set API_URL to a separately hosted API; requests are forwarded before routes match.
 */
const apiUrl = process.env.API_URL;

const isDev = process.env.NODE_ENV !== 'production';

/**
 * Content Security Policy. Next.js emits small inline bootstrap scripts, so script-src needs
 * 'unsafe-inline' (a per-request nonce would force every page to render dynamically). Everything
 * else is locked to this origin plus Google's sign-in button.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://accounts.google.com/gsi/client`,
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob: https://*.googleusercontent.com",
  "font-src 'self' data:",
  "connect-src 'self' https://accounts.google.com/gsi/",
  'frame-src https://accounts.google.com/gsi/',
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "worker-src 'self'",
  "manifest-src 'self'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(self), microphone=(), payment=(), usb=(), interest-cohort=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
];

const config: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ['@lightning/shared', '@lightning/api'],
  // Keep Node server libraries out of the bundle; they are traced and loaded at runtime.
  serverExternalPackages: ['pg', 'fastify', '@fastify/cookie', '@googleapis/sheets', 'nodemailer', 'drizzle-orm'],
  outputFileTracingRoot: path.join(__dirname, '../..'),
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // The worker script must never be served stale, or installed apps could not pick up a new one.
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
  async rewrites() {
    if (!apiUrl) return [];
    return { beforeFiles: [{ source: '/api/v1/:path*', destination: `${apiUrl}/api/v1/:path*` }], afterFiles: [], fallback: [] };
  },
  poweredByHeader: false,
};

export default config;
