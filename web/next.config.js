/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  // Enable strict TypeScript checking during build
  // Set to false only if you have specific compatibility issues
  typescript: {
    ignoreBuildErrors: false,
  },
  // Enable strict mode for better type safety
  compiler: {
    // Remove console calls in production
    removeConsole: process.env.NODE_ENV === 'production',
  },
};

module.exports = nextConfig;
