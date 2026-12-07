import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test'
import { RESEND_MOCK_BASE_URL } from './e2e/mocks/resend'

export const CI = Boolean(process.env.CI)
// An empty variable counts as unset.
const BASE_URL = process.env.BASE_URL === '' ? undefined : process.env.BASE_URL
const PORT = process.env.PORT === '' ? undefined : process.env.PORT
const baseURL = BASE_URL ?? `http://localhost:${PORT ?? 3000}`
const realEmail = process.env.E2E_REAL_EMAIL === '1'

/** What the E2E and component suites share. */
export const sharedConfig = {
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  // Every vCPU of CI's single job.
  workers: CI ? 4 : undefined,
  reporter: CI ? 'github' : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 }
} satisfies PlaywrightTestConfig

/**
 * Collects a trace when a failed test is retried: tracing every CI test slows
 * each one down. No video: it has to record every test to keep the failures,
 * which cost a fifth of the run, and the trace's screencast already shows it.
 */
export const sharedUse = {
  trace: CI ? 'on-first-retry' : 'retain-on-failure',
  screenshot: 'only-on-failure'
} satisfies PlaywrightTestConfig['use']

const buildAndStart = (command: string) => ({
  command: `${command} && bun run start`,
  url: baseURL,
  timeout: 5 * 60 * 1000,
  reuseExistingServer: false
})

/**
 * Runs the tests against a production build whose emails go to a local Resend
 * stand-in (e2e/mocks/resend.ts): `RESEND_BASE_URL` is built in, so a
 * submission can't reach the real API with the key from `.env`. None when
 * testing an external deployment via BASE_URL.
 *
 * Never reuses an existing server: a `bun dev` already on this port wasn't
 * built with the stand-in's URL, so its submissions reach the real Resend API.
 *
 * `bun run test:e2e:preview` (E2E_REAL_EMAIL) builds the preview environment
 * instead, without the stand-in: workerd runs the same bundle `wrangler deploy`
 * uploads, and `DEPLOY_ENV=preview` sends its one email to Resend's test
 * inbox with the key from `.env`.
 */
function webServer(): PlaywrightTestConfig['webServer'] {
  if (BASE_URL !== undefined) return undefined
  if (realEmail) return buildAndStart('DEPLOY_ENV=preview bun run build')
  return [
    {
      command: 'bun e2e/mocks/resend-server.ts',
      url: `${RESEND_MOCK_BASE_URL}/emails`,
      reuseExistingServer: false
    },
    {
      ...buildAndStart('bun run build'),
      env: {
        RESEND_BASE_URL: RESEND_MOCK_BASE_URL,
        // The server runs in workerd, which only sees the shell's variables
        // (CI's secrets) when asked to.
        CLOUDFLARE_INCLUDE_PROCESS_ENV: 'true'
      }
    }
  ]
}

export default defineConfig({
  ...sharedConfig,
  testDir: './e2e',
  testMatch: '*.@(spec|e2e).ts',
  // Each config owns a subfolder, since CI runs this suite alongside the
  // component tests and Playwright empties its output folder on start.
  outputDir: 'test-results/e2e',
  webServer: webServer(),
  use: { ...sharedUse, baseURL },
  // A real-email server only runs the preview project, so the form tests can't
  // reach Resend unmocked.
  projects: [
    { name: 'local', testIgnore: 'preview/**', use: devices['Desktop Chrome'] },
    { name: 'preview', testMatch: '**/preview/**/*.spec.ts', use: devices['Desktop Chrome'] }
  ].filter((project) => !realEmail || project.name === 'preview')
})
