import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

// Names this build, so a new release replaces the service worker. Next.js reads this file several times.
process.env.NEXT_PUBLIC_BUILD ??= Date.now().toString(36)

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD: process.env.NEXT_PUBLIC_BUILD },
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        // Nobody may show the app inside their own page, to trick people into tapping something.
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
  ],
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: import.meta.dirname,
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
}

export default createNextIntlPlugin()(nextConfig)
