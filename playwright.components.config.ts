import { defineConfig, devices } from '@playwright/test'
import { CI, sharedConfig, sharedUse } from './playwright.config'

const PORT = process.env.COMPONENT_TEST_PORT ?? 3100
const galleryURL = `http://127.0.0.1:${PORT}/playwright/gallery/index.html`

export default defineConfig({
  ...sharedConfig,
  testDir: './playwright/components',
  testMatch: '*.spec.ts',
  // Kept apart from the E2E output, which runs at the same time in CI.
  outputDir: 'test-results/components',
  // Browser coverage for Codecov when COVERAGE=1 (see playwright/coverage.ts).
  globalSetup: './playwright/coverage.ts',
  webServer: {
    command: `bunx vite --config playwright/gallery/vite.config.mts --host 127.0.0.1 --port ${PORT}`,
    url: galleryURL,
    reuseExistingServer: !CI
  },
  use: {
    ...devices['Desktop Chrome'],
    ...sharedUse,
    baseURL: galleryURL,
    reuseContext: true,
    serviceWorkers: 'block'
  }
})
