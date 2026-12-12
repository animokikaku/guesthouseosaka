# Architecture & Project Structure

## Directory Layout

```
app/                   # TanStack Start source directory
├── routes/            # File routes (routeTree.gen.ts is generated from them)
│   ├── __root.tsx     # Document shell
│   ├── $locale/       # Locale-prefixed pages (en, ja, fr, zh-cn, zh-tw)
│   ├── api/           # Draft mode, Sanity's publish webhook, the room sync
│   └── *[.]*.ts       # robots.txt, sitemap.xml, the web app manifest
├── router.tsx         # Router options (preloading, stale times)
├── start.ts           # Request middleware: security headers, CSRF, redirects, locale detection
└── actions/           # Contact form server function

components/
├── ui/                # BaseUI shadcn primitives, plus the skinned Ramka lightbox
├── home/              # Home page components
├── house/             # House page components
├── gallery/           # House gallery page and modal, and the lightbox viewer
├── contact/           # Contact page components
├── faq/               # FAQ page components
├── forms/             # Forms with @tanstack/react-form + Zod
└── map/               # Map components

sanity/lib/            # GROQ queries (defineQuery()), loaders, draft mode

studio/                # The Studio, a Bun workspace with its own dependencies
├── schemaTypes/       # Document and block type definitions
├── sanity.config.ts   # Structure, Presentation, plugins
└── sanity.cli.ts      # `dev`, `deploy` and `typegen` (types the site's queries)

db/                    # Rooms database schema (Drizzle) and D1 migrations
aws/                   # CloudFormation: the room sync's schedule, the cache warm
messages/              # Translation JSON files (en, ja, fr, zh-CN, zh-TW)
lib/                   # Shared utilities and config; rooms-sync/ reads shares.house
hooks/                 # Custom React hooks
public/                # Static assets only
```

## Key Patterns

### Routing

- All pages under `app/routes/$locale/`; the `$locale` route parses the URL prefix
  (`/zh-cn`) into its locale code (`zh-CN`) and stringifies it back for links
- Links are typed TanStack Router `Link`s: `to="/$locale/$house" params={{ locale, house }}`
- Unknown houses and contact types throw `notFound()`, rendered inside the locale layout
- The house gallery opens as a modal through route masking (`galleryLink` in `components/house/gallery-preview.tsx`):
  the address bar shows `/gallery`, and a reload or shared link opens the full page
- Legacy redirects and locale detection for unprefixed paths live in `lib/redirects.ts`,
  applied by the request middleware in `app/start.ts`
- Each gallery photo has its own URL (`?photo=<key>`, see `components/gallery/use-lightbox-url-state.ts`):
  opening one pushes a history entry, swiping replaces it, and Back closes the lightbox. A photo
  link renders the lightbox open on the server, with that photo as its social card
- Navigations crossfade with view transitions (`defaultViewTransition`), except search-only ones
  like a photo URL in browsers with view transition types (others crossfade those too); the
  gallery modal opts out, since its dialog and lightbox animate themselves
- Route folders use kebab-case

### Data

- Each route's `loader` calls one GET server function in `sanity/lib/loaders.functions.ts`,
  which runs a fixed set of queries server-side; never accept a GROQ query from the client.
  Data the locale layout already loads (the houses' titles) is read from its loader data,
  not fetched again
- Published content comes from Sanity's live API rather than its API CDN, so a render right
  after a publish reads the new content; Workers Cache (below) keeps those renders rare
- Draft mode is a signed cookie set by `/api/draft-mode/enable`; it switches queries to the
  token client with stega and loads Visual Editing on demand. The cookie expires after a day:
  Presentation sets a new one whenever it opens the site, and a page load renews one past half
  its lifetime
- Array fields that Presentation edits optimistically render through `OptimisticArray`, which
  loads Visual Editing's mutator only in draft mode

### Components

- Named exports for reusable components
- UI primitives in `components/ui/`, feature components grouped by domain

### Forms

- Built with `@tanstack/react-form` v2 and Zod validation
- `forms/app-form.tsx` registers the field components with `createFormHook`, so
  `form.Field` render props expose them typed against the field's value
- Schemas run as form-level validators (`validators: [{ run: schema, triggers: [] }]`),
  which validate on submit and route errors to the matching fields
- Sections reused across forms are field groups created with `defineAppFieldGroup`,
  bound to concrete paths by the caller

### Hosting

- Cloudflare Workers, through `@cloudflare/vite-plugin` (in `vite.config.ts`), configured by
  `cloudflare.config.ts`: `bun dev` and `bun run start` (a preview of the build) both run the
  server in workerd
- `bun run deploy` builds with `DEPLOY_ENV=production`, applies the D1 migrations and deploys the
  `guesthouseosaka` Worker on the animokikaku account with the `cf` CLI, then warms the cache;
  `bun run deploy:preview` builds with `DEPLOY_ENV=preview` and creates a Worker Preview named
  after the branch, which Workers Builds runs for every other branch. `cloudflare.config.ts`
  leaves the production-only secrets out of Previews (theirs are the dashboard's Previews Base
  settings) and is otherwise the same for every deployment, so
  `vite.config.ts` reads `DEPLOY_ENV` from the shell (unset is `development`) and builds it in as
  `__DEPLOY_ENV__`. Only
  `DEPLOY_ENV=production` lets the contact form email the houses' inboxes; `preview` sends to
  Resend's test inbox
- Both deploy scripts run `vite build` and then deploy its output with `cf … --prebuilt`:
  `cf build`, and `cf deploy` without `--prebuilt`, refuse to run at the root of a workspace (the
  repository's `package.json` lists `studio`). `CLOUDFLARE_PREVIEW_BUILD=true` is what `cf
  previews deploy` would set to make it a Preview build. `cf` doesn't reuse Wrangler's login:
  run `bunx cf auth login` once before `bun run deploy`
- `guesthouseosaka.com` is the Worker's custom domain. Cloudflare attaches it only while no other
  DNS record uses the hostname; production has no workers.dev address, Worker Previews keep theirs
- Secrets are set with `bunx cf workers secrets update <NAME>` (the Worker comes from
  `cloudflare.config.ts`); locally they come from `.env` (`env.example`
  is the template). A production build refuses `VITE_*` values from `.env`, so a deploy only gets
  them from the shell (Workers Builds' build variables)
- Workers Cache (`cache` in `cloudflare.config.ts`) serves pages and server-function GETs
  from Cloudflare's cache by their `Cache-Control`, without rendering them; check
  `Cf-Cache-Status`. Zone Cache Rules don't apply to it, so the Worker's entry
  (`app/worker.ts`) is an uncached gateway in front of the cached `Site` entrypoint that renders
  the app. The gateway drops tracking parameters (`utm_*`, `fbclid`, `gclid`…, see
  `lib/cache-key.ts`) before rendering, so campaign links share the cached page, and adds them
  back to the site's own redirects. It also skips the cache for requests with the draft mode
  cookie, so published responses don't need `Vary: Cookie`. Each deploy starts with an empty
  cache, and a cached response is shared only by nearby Cloudflare data centers: `bun run deploy`
  warms the ones visitors in Japan reach afterwards (see [Cache warming](#cache-warming))
- Responses built from published content are tagged with the Sanity document types they read
  (`sanity-<type>`, listed per loader in `sanity/lib/content-types.ts`), plus `sanity` on all of
  them. A page adds up its loaders' tags. Sanity's publish webhook purges the published type's
  tag through `/api/revalidate` (see [Sanity Workflow](sanity-workflow.md#publishing)). Only the
  Worker can purge Workers Cache: zone-level purges don't reach it, and local dev and preview
  have no Workers Cache at all
- The app's responses (pages, server functions, API routes, redirects) get
  `X-Content-Type-Options: nosniff` and a `frame-ancestors` policy that lets only the site and
  the Studios' Presentation tool frame them (`lib/security-headers.ts`, applied in `app/start.ts`).
  An error that escapes a server route gets Start's own response without them. HSTS comes from
  the zone
- Static assets are served without the Worker, so their headers come from a Response Header
  Transform Rule on the zone: `Cache-Control: public, max-age=31536000, immutable` for a 200 under
  `/assets/` (file names carry a content hash) and `nosniff` on every response
- `bun run test:e2e:preview` builds the `preview` environment locally and sends one real
  contact email to Resend's test inbox: workerd runs the bundle `cf deploy` uploads, so
  this checks the Resend key and sending domain without deploying. It runs locally with
  Turnstile's test keys; a deployed Preview runs the real challenge, which stops the automated
  browser, so check one by submitting its contact form by hand
- Logos and Open Graph images are served from the public R2 bucket `guesthouseosaka-assets`
  through its custom domain (`ASSETS_URL` in `lib/config.ts`). Uploads set
  `Cache-Control: public, max-age=31536000`, so replace a file under a new name rather than
  overwriting it
- `generated/cn-tables.ts` (class-merge tables) is written on `bun install` and kept current by
  the Vite plugin

### Cache warming

Workers Cache keeps a response in the data center that asked for it and in an upper tier shared
by nearby data centers. Osaka (KIX) and Tokyo (NRT), the two that visitors in Japan reach, share
one (measured in December 2026: a page cached through one is a HIT at the other), and the United
States has another, which is why warming from Workers Builds (outside Japan) left every page a
miss in Osaka. The zone's Tiered Cache settings (Smart Shield) don't apply to Workers Cache. So
`bun run cache:warm`, the last step of `bun run deploy`, calls a Lambda function in AWS Osaka
(`ap-northeast-3`). It reads the sitemap and requests every page in every locale (the `hreflang`
alternates) once, like a first-time visitor: a plain GET, no cookies, no query string. It then
checks the pages with HEAD requests and answers with how many are cached, and how many checks
came through each data center:

```json
{
  "pages": 60,
  "stored": 60,
  "centres": { "KIX": 60 },
  "notStored": [],
  "failed": []
}
```

A page that isn't cached is only slower for its first visitor, so a failed warm doesn't fail the
deploy: the function answers 200 with the failures listed, and when the call fails (a wrong
token, an unreachable function) the build log shows the error, then a line saying the warm
failed. Run `bun run cache:warm` by hand after editors publish a lot.

`aws/cache-warm.yaml` is deployed as the CloudFormation stack `guesthouseosaka-cache-warm` in
`ap-northeast-3`, in the same AWS account as the room sync's schedule (see
[Room Availability](rooms.md#schedule)). It holds a Node.js function with its code inline, a
public function URL, and its logs (kept 30 days). The function checks
`Authorization: Bearer <CACHE_WARM_TOKEN>` itself, since Workers Builds has no AWS credentials.
The token is in `.env` and is a build secret of the `guesthouseosaka` Workers Builds trigger
(Workers → guesthouseosaka → Settings → Build → Variables and secrets). After changing the
template or the token, sign in with `aws login`, then:

```bash
bun run cache:warm:deploy
```

The stack's output `Url` is what `cache:warm:request` in `package.json` calls. To check a page by
hand, `curl -I` it and read `cf-cache-status` and the data center at the end of `cf-ray`.

### Environment

- The `bindings.secret()` entries in `cloudflare.config.ts` list the Worker's secrets: `cf deploy`
  refuses to ship while one is missing, and local runs pass only those from `.env`, so add a new one
  there too. Previews declare only the ones in the dashboard's Previews Base settings
- The Worker's types (`Env`, `ctx.exports` and the Workers runtime) are generated from
  `cloudflare.config.ts` into `.cloudflare/types/` (gitignored) by `bun run types`, which
  `bun install`, `bun dev` and the build also run. A secret only production declares is optional
  in `Env`
- Server code reads secrets through `env` from `@/env`, which re-exports `cloudflare:workers`
- Public settings (`VITE_*`) are checked by `validatePublicEnv` in `vite.config.ts` when building,
  inlined by Vite and read from `lib/env.ts`, through `import.meta.env`, so the Studio and the
  component gallery, which build without the Worker, share them and no validator ships to the
  browser
- Deploy only: `CACHE_WARM_TOKEN`, sent to the cache warm (see [Cache warming](#cache-warming)),
  not a Worker secret
- Server: `SANITY_API_READ_TOKEN`, `RESEND_API_KEY`, `TURNSTILE_SECRET_KEY`, `SANITY_WEBHOOK_SECRET`
  and `SYNC_TOKEN`. The last two can stay empty locally: the webhook and the sync are then refused
- Client: `VITE_GOOGLE_MAPS_API_KEY`, `VITE_TURNSTILE_SITE_KEY`, and optionally `VITE_APP_URL`,
  which defaults to `SITE_URL`. The Sanity project, API version and assets host are constants in
  `lib/config.ts`
- `VITE_SANITY_DATASET` isn't set in `.env`: `vite.config.ts` derives it from the deployment
  being built (`DEPLOY_ENV`), so `bun run deploy` reads `production` and local and preview builds
  read `development`

### Turnstile

The contact forms carry Cloudflare Turnstile's bot check (`components/forms/turnstile.tsx`), which
`app/actions/turnstile.server.ts` verifies before an email goes out. The check runs when the visitor
submits, not when the page loads, so the submit button never waits for it and no token expires
while a form is being filled in.

- Deployed builds use the real widget, for `guesthouseosaka.com` and `animokikaku.workers.dev`:
  Workers Builds passes `VITE_TURNSTILE_SITE_KEY` to production and preview builds as a build
  variable, and the Worker and its Previews read the `TURNSTILE_SECRET_KEY` secret. A Preview runs
  the real check while emailing only Resend's test inbox
- Local and CI builds use Cloudflare's always-passing test keys, from `.env` (see
  `env.example`) and `ci.yml`
- A submission without a token Cloudflare vouches for is rejected, and the Worker logs Cloudflare's
  error codes (`Turnstile rejected…`). Turnstile's dashboard analytics show how many visitors
  pass the challenge
