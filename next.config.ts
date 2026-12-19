import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    'ais-dev-yeellcjwimsvxtc7xz6q3z-761250935037.asia-east1.run.app',
    'ais-pre-yeellcjwimsvxtc7xz6q3z-761250935037.asia-east1.run.app',
    '*.asia-east1.run.app',
    '**.run.app',
  ],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
