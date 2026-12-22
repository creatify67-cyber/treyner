import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

// Names this build, so a new release replaces the service worker. Next.js reads this file several times.
process.env.NEXT_PUBLIC_BUILD ??= Date.now().toString(36)

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD: process.env.NEXT_PUBLIC_BUILD },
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
