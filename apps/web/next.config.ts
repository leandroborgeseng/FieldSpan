import type { NextConfig } from 'next';
import path from 'node:path';
const config: NextConfig = {
  poweredByHeader: false,
  ...(process.env.FIELDSPAN_STANDALONE === 'true' ? {
    output: 'standalone',
    outputFileTracingRoot: path.join(__dirname, '../..'),
  } : {}),
  transpilePackages: ['@fieldspan/domain'],
  async rewrites() {
    return [{ source: '/api/:path*', destination: (process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000') + '/api/:path*' }];
  },
};
export default config;
