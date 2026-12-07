import { SITE_URL, TURNSTILE_TEST_SITE_KEY } from './config'

/**
 * Public settings, inlined by Vite at build time once `validatePublicEnv` in
 * vite.config.ts has checked them. Read through `import.meta.env` so the Studio
 * and the component gallery, which build without the Worker, can share them.
 * Server secrets are read from `env.ts`.
 */
const appUrl: string | undefined = import.meta.env.VITE_APP_URL

export const env = {
  // Empty counts as unset (`.env` templates leave it so); production builds refuse it (vite.config.ts).
  VITE_APP_URL: appUrl === undefined || appUrl === '' ? SITE_URL : appUrl,
  VITE_GOOGLE_MAPS_API_KEY: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
  // Set by vite.config.ts; the component gallery builds without it.
  VITE_TURNSTILE_SITE_KEY: import.meta.env.VITE_TURNSTILE_SITE_KEY ?? TURNSTILE_TEST_SITE_KEY,
  // Set from `DEPLOY_ENV` by vite.config.ts; the Studio and the component
  // gallery build without it.
  VITE_SANITY_DATASET: import.meta.env.VITE_SANITY_DATASET ?? 'development'
}
