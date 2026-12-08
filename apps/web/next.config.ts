import path from 'node:path';
import type { NextConfig } from 'next';

const apiUrl =
  process.env.API_URL ??
  (process.env.NETLIFY ? process.env.URL : undefined) ??
  'http://127.0.0.1:4000';

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname, '../..'),
  transpilePackages: ['@stylish-world/shared'],
  images: {
    unoptimized: true,
  },
  async rewrites() {
    if (process.env.NETLIFY) {
      return [];
    }
    return [
      {
        source: '/api/v1/:path*',
        destination: `${apiUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
