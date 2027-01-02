import { defineConfig } from '@playwright/test'

// E2E_PORT=3000 runs against a dev server that is already running there.
const port = Number(process.env.E2E_PORT ?? 3100)

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  // Signing in sometimes has to wait its turn.
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${port}`,
    locale: 'uz-UZ',
    viewport: { width: 360, height: 740 },
    actionTimeout: 5_000,
    trace: 'retain-on-failure',
    // Tests see the network as it is; offline.spec.ts and install.spec.ts switch the service worker on.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'app', testIgnore: 'shared/**' },
    // These change what every page shows, so they wait for the rest. Alone: --project=shared --no-deps
    { name: 'shared', testMatch: 'shared/**', dependencies: ['app'], workers: 1 },
  ],
  webServer: [
    {
      command: `npm run build && npm run start -- -p ${port}`,
      port,
      timeout: 120_000,
      // Locally a running server on this port is reused, for quick runs while working. CI always builds.
      reuseExistingServer: !process.env.CI,
    },
    // Takes the place of Telegram and Google.
    { command: 'node tests/e2e/stand-in.ts', port: 4455, reuseExistingServer: !process.env.CI },
  ],
})
