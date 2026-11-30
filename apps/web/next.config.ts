import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@cloudnest/ui', '@cloudnest/shared'],
};

export default nextConfig;
