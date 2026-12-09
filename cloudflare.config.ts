import { bindings, defineConfig, exports } from 'cf/config'
// A gateway that shapes the cache key, in front of the app (see app/worker.ts).
// Imported as a Worker so the generated types know its exports (`ctx.exports`).
import * as entrypoint from './app/worker.ts' with { type: 'cf-worker' }

// The Worker's bindings, typed into `Env` by `bun run types` (and by `bun dev`
// and the build) in .cloudflare/types. Secrets come from `.env` or the shell
// locally; deployed ones are set with `cf workers secrets update <NAME>`, and
// Worker Previews (`bun run deploy:preview`) get theirs from the dashboard's
// Previews Base settings (Settings → Variables and secrets → Previews Base).
const env = {
  // Rooms synced from shares.house (see docs/rooms.md and db/index.ts). Its
  // migrations are in db/migrations, passed to `cf d1 migrations apply` by the
  // `db:migrate` and `deploy` scripts.
  ROOMS_DB: bindings.d1({
    name: 'guesthouseosaka-rooms',
    id: '0924c651-cb96-42e8-9789-692c06b7baef'
  }),
  SANITY_API_READ_TOKEN: bindings.secret(),
  RESEND_API_KEY: bindings.secret(),
  TURNSTILE_SECRET_KEY: bindings.secret()
}

export default defineConfig(({ isPreview }) => ({
  accountId: '5f8fd45c341a983aff5d6b8b01f88ee1',
  worker: {
    name: 'guesthouseosaka',
    entrypoint,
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
    // Production only, so `Env` types them as optional: Previews refuse
    // Sanity's publish webhook (app/routes/api/revalidate.ts, unset locally
    // too) and the room sync's schedule (app/routes/api/sync-rooms.ts).
    env: isPreview
      ? env
      : { ...env, SANITY_WEBHOOK_SECRET: bindings.secret(), SYNC_TOKEN: bindings.secret() }
  }
}))
