import type { NextConfig } from 'next';
import path from 'path';
import { APP_BASE_PATH } from './src/lib/config';

const nextConfig: NextConfig = {
  basePath: APP_BASE_PATH,
  transpilePackages: ['@resume/core', '@resume/pdf', '@resume/api'],
  async redirects() {
    return [
      {
        source: '/',
        destination: APP_BASE_PATH,
        permanent: false,
        basePath: false,
      },
      {
        source: '/login',
        destination: `${APP_BASE_PATH}/login`,
        permanent: false,
        basePath: false,
      },
    ];
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  serverExternalPackages: ['mongoose', 'openai', 'pdfkit'],
  outputFileTracingRoot: path.join(__dirname),
  outputFileTracingIncludes: {
    '/api/pdf': ['./packages/pdf/fonts/**/*'],
  },
};

export default nextConfig;
