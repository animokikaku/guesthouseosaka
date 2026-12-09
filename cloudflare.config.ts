import { bindings, defineConfig, exports } from 'cf/config'

// Rooms synced from shares.house (see docs/rooms.md and db/index.ts). Its
// migrations are in db/migrations, passed to `cf d1 migrations apply` by the
// `db:migrate` and `deploy` scripts.
const ROOMS_DB = bindings.d1({
  name: 'guesthouseosaka-rooms',
  id: '0924c651-cb96-42e8-9789-692c06b7baef'
})

export default defineConfig(({ isPreview }) => ({
  accountId: '5f8fd45c341a983aff5d6b8b01f88ee1',
  worker: {
    name: 'guesthouseosaka',
    // A gateway that shapes the cache key, in front of the app (see app/worker.ts).
    entrypoint: './app/worker.ts',
    compatibilityDate: '2026-10-25',
    // `node:async_hooks` and `node:crypto`.
    compatibilityFlags: ['nodejs_compat'],
    // Production answers only on guesthouseosaka.com; Worker Previews keep their
    // workers.dev URLs. Attaching the custom domain fails while another DNS record
    // uses the hostname. `www` redirects here through a Cloudflare Redirect Rule.
    domains: ['guesthouseosaka.com'],
    workersDev: false,
    previewUrls: true,
    // Workers Cache: Cloudflare serves the app's responses from its cache,
    // following their Cache-Control (see lib/cache-control.ts), so a cached page
    // never starts the app. The gateway runs on every request, so it has no cache
    // of its own; the app (`Site`) does. Each deployed version starts empty. A
    // response is kept in the data center that asked for it and in an upper tier
    // shared by nearby ones (Osaka and Tokyo share one), so `bun run deploy` warms
    // it from AWS Osaka (aws/cache-warm.yaml, see docs/architecture.md#cache-warming).
    cache: { enabled: true },
    exports: {
      default: exports.worker({ cache: { enabled: false } }),
      Site: exports.worker({ cache: { enabled: true } })
    },
    observability: {
      enabled: true,
      traces: { enabled: true }
    },
    env: isPreview
      ? // Worker Previews (`bun run deploy:preview`) get their secrets from the
        // Previews Base settings in the dashboard (Settings → Variables and
        // secrets → Previews Base), so they declare only the database.
        { ROOMS_DB }
      : {
          // Locally they come from `.env` or the shell; deployed ones are set
          // with `cf workers secrets update <NAME> --worker guesthouseosaka`.
          SANITY_API_READ_TOKEN: bindings.secret(),
          RESEND_API_KEY: bindings.secret(),
          TURNSTILE_SECRET_KEY: bindings.secret(),
          SANITY_WEBHOOK_SECRET: bindings.secret(),
          SYNC_TOKEN: bindings.secret(),
          ROOMS_DB
        }
  }
}))
