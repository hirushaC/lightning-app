import type { NextConfig } from 'next';

const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

const config: NextConfig = {
  // The shared package ships TypeScript source.
  transpilePackages: ['@lightning/shared'],
  // Proxy the API so auth cookies are first-party and SameSite=Strict works.
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${apiUrl}/api/v1/:path*` }];
  },
  compress: false, // keeps Server-Sent Events from being buffered by the proxy
  poweredByHeader: false,
};

export default config;
