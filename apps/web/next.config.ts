import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * Two hosting modes:
 * - Embedded (default): the API runs inside this app's route handlers (src/app/api/v1).
 * - Proxy: set API_URL to a separately hosted API; requests are forwarded before routes match.
 */
const apiUrl = process.env.API_URL;

const config: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ['@lightning/shared', '@lightning/api'],
  // Keep Node server libraries out of the bundle; they are traced and loaded at runtime.
  serverExternalPackages: ['pg', 'fastify', '@fastify/cookie', '@fastify/rate-limit', '@googleapis/sheets', 'nodemailer', 'drizzle-orm'],
  outputFileTracingRoot: path.join(__dirname, '../..'),
  async rewrites() {
    if (!apiUrl) return [];
    return { beforeFiles: [{ source: '/api/v1/:path*', destination: `${apiUrl}/api/v1/:path*` }], afterFiles: [], fallback: [] };
  },
  compress: false, // keeps Server-Sent Events from being buffered
  poweredByHeader: false,
};

export default config;
