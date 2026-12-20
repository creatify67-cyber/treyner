import { defineConfig } from '@playwright/test'

const port = 3100

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: `http://localhost:${port}`,
    locale: 'uz-UZ',
    viewport: { width: 360, height: 740 },
    actionTimeout: 5_000,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run build && npm run start -- -p ${port}`,
    port,
    timeout: 120_000,
  },
})
