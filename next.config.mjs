/** @type {import('next').NextConfig} */
const nextConfig = {
  // Disable telemetry in production
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  // Nothing uses next/image. Turning the optimizer off closes /_next/image,
  // which has unfixed advisories in Next.js 14
  images: { unoptimized: true },
  // Local mode has no login, so no other page may frame the dashboard
  async headers() {
    if (process.env.NEXUS_MODE !== 'local') return [];
    return [{
      source: '/:path*',
      headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }],
    }];
  },
};

export default nextConfig;
