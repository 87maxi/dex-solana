/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production',
  },
  // Temporary workaround for Next.js 16 + Turbopack + next/font/google issue
  experimental: {
    optimizePackageImports: ['@/components'],
  },
};

module.exports = nextConfig;
