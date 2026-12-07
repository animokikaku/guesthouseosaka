/**
 * Keeps the `rooms` table in step with the houses' shares.house listings, then
 * purges the cached responses that show availability when they're out of date.
 * An EventBridge rule in AWS Tokyo calls it every hour, with
 * `Authorization: Bearer <SYNC_TOKEN>`, and the Studio's Site Settings on demand,
 * with a preview secret its user just created. See docs/rooms.md.
 */
import { db } from '@/db'
import { ROOMS_CACHE_TAG } from '@/lib/cache-control'
import { SANITY_STUDIO_HOSTS } from '@/lib/config'
import type { HouseStatus, SyncResponse, SyncResult } from '@/lib/rooms-sync/api'
import { listingStatuses, needsPurge, recordPurge, syncListing } from '@/lib/rooms-sync/sync.server'
import { PROPERTY_IDS } from '@/lib/rooms.server'
import { type HouseIdentifier, HouseIdentifierValues } from '@/lib/types'
import { client } from '@/sanity/lib/client'
import { roomAvailabilityQuery } from '@/sanity/lib/queries'
import { urlSearchParamPreviewSecret, validatePreviewUrl } from '@sanity/preview-url-secret'
import { createFileRoute } from '@tanstack/react-router'
import { cache, env, waitUntil } from 'cloudflare:workers'

// The dev server has no Workers Cache, whatever the types say: nothing to purge.
const devSafeCache: Partial<typeof cache> | undefined = cache

// The hosted Studios, and `sanity dev`'s, may read the response.
const STUDIO_ORIGINS = new Set([
  ...Object.values(SANITY_STUDIO_HOSTS).map((host) => `https://${host}.sanity.studio`),
  'http://localhost:3333'
])

// Preview secrets are base64url, 43 characters today; the bound leaves room.
const MAX_SECRET_LENGTH = 128
const PREVIEW_SECRET = /^[\w-]+$/

// One JSON object per line, which Workers Logs indexes by field.
function log(level: 'info' | 'error', event: string, fields: Record<string, unknown>) {
  console[level](JSON.stringify({ event, ...fields }))
}

function describe(error: unknown): string {
  if (!(error instanceof Error)) return String(error)
  return error.cause === undefined ? error.message : `${error.message}: ${describe(error.cause)}`
}

/** Syncs one house's listing; a failure leaves the other houses, and its own stored rooms, untouched. */
async function syncHouse(house: HouseIdentifier, force: boolean): Promise<SyncResult> {
  // The Japanese page: its dates are numeric, the English page's typed by hand.
  const url = `https://shares.house/a_detail/q_${PROPERTY_IDS[house]}/`
  const startedAt = Date.now()
  try {
    const result = await syncListing(db, url, { force })
    log('info', 'listing_synced', { url, ...result, durationMs: Date.now() - startedAt })
    return { house, url, ok: true, ...result }
  } catch (error) {
    const fields = { url, error: describe(error), durationMs: Date.now() - startedAt }
    log('error', 'listing_sync_failed', fields)
    return { house, url, ok: false, error: fields.error }
  }
}

/**
 * Purges the responses that show availability when they're out of date (see
 * `needsPurge`): on most days once or twice, though the sync runs hourly. A
 * page rendered while D1 failed waits for the next purge or its cache expiry.
 */
async function purgeIfNeeded(): Promise<SyncResponse['purge']> {
  const now = new Date().toISOString()
  // Purges when it can't tell.
  const needed = await needsPurge(db, now).catch((error: unknown) => {
    log('error', 'purge_check_failed', { error: describe(error) })
    return true
  })
  if (!needed) return 'skipped'

  if (typeof devSafeCache?.purge === 'function') {
    const { success, errors } = await cache
      .purge({ tags: [ROOMS_CACHE_TAG] })
      .catch((error: unknown) => ({ success: false, errors: [error] }))
    if (!success) {
      log('error', 'site_purge_failed', { error: describe(errors) })
      return 'failed'
    }
  }
  // Unrecorded, the purge is only tried again.
  await recordPurge(db, now).catch((error: unknown) =>
    log('error', 'purge_record_failed', { error: describe(error) })
  )
  log('info', 'site_purged', {})
  return 'purged'
}

/** Site Settings' Room Availability switch, as published; on when it can't be read. */
function isRoomAvailabilityOn() {
  return client
    .fetch(roomAvailabilityQuery, {}, { perspective: 'published' })
    .catch((error: unknown) => {
      log('error', 'settings_check_failed', { error: describe(error) })
      return true
    })
}

/** Syncs every house in turn, then purges if needed. */
async function run(force: boolean): Promise<SyncResponse> {
  const results: SyncResult[] = []
  for (const house of HouseIdentifierValues) results.push(await syncHouse(house, force))
  return { results, purge: await purgeIfNeeded() }
}

/**
 * Whether the request carries `Authorization: Bearer <SYNC_TOKEN>`; always
 * false without a token. Compares digests, so the time taken doesn't reveal
 * how much of the token matched.
 */
async function hasBearerToken(request: Request) {
  const token = env.SYNC_TOKEN
  if (token === undefined || token === '') return false
  const digest = async (value: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))
  const [given, expected] = await Promise.all([
    digest(request.headers.get('Authorization') ?? ''),
    digest(`Bearer ${token}`)
  ])
  return given.every((byte, index) => byte === expected[index])
}

/**
 * Who's asking: the schedule, with its bearer token, or the Studio, with a
 * preview secret as the body: one a signed-in Studio user created in the
 * dataset, which only the read token can see, valid for an hour. In the body
 * rather than the URL, it stays out of logs. Null for anyone else.
 */
async function caller(request: Request): Promise<'schedule' | 'studio' | null> {
  if (await hasBearerToken(request)) {
    // EventBridge sends its event as the body. Left unread, the gateway would
    // forward it to `Site` after the response, which throws ("Can't read from
    // request stream after response has been sent").
    await request.arrayBuffer()
    return 'schedule'
  }
  // Checked before reading the body or asking Sanity, so a stranger's request
  // costs neither. A browser always sends a string body's length.
  const length = Number(request.headers.get('Content-Length'))
  if (!(length > 0 && length <= MAX_SECRET_LENGTH)) return null
  const secret = (await request.text()).trim()
  if (!PREVIEW_SECRET.test(secret)) return null
  const url = new URL(request.url)
  url.searchParams.set(urlSearchParamPreviewSecret, secret)
  const { isValid } = await validatePreviewUrl(
    client.withConfig({ token: env.SANITY_API_READ_TOKEN }),
    url.toString()
  )
  return isValid ? 'studio' : null
}

/** The Studio's origin may read the response, when it's one of the Studios. */
function corsHeaders(request: Request) {
  const origin = request.headers.get('Origin')
  return {
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    ...(origin !== null && STUDIO_ORIGINS.has(origin) && { 'Access-Control-Allow-Origin': origin })
  }
}

export const Route = createFileRoute('/api/sync-rooms')({
  server: {
    handlers: {
      // Each house's last sync and listed rooms, which Site Settings list; they
      // tell the sync's age themselves, as it changes. Public: the house pages
      // show as much, and it costs one small D1 read.
      GET: async ({ request }) => {
        const headers = corsHeaders(request)
        try {
          const statuses = await listingStatuses(db, Object.values(PROPERTY_IDS))
          const houses = HouseIdentifierValues.map((house): HouseStatus => {
            const status = statuses.get(PROPERTY_IDS[house])
            return { house, syncedAt: status?.checkedAt ?? null, rooms: status?.rooms ?? 0 }
          })
          return Response.json({ houses }, { headers })
        } catch (error) {
          log('error', 'last_sync_read_failed', { error: describe(error) })
          return Response.json({ error: 'D1 failed' }, { status: 502, headers })
        }
      },
      // A text body and no custom header make the Studio's request simple: no preflight.
      POST: async ({ request }) => {
        const headers = corsHeaders(request)
        const from = await caller(request)
        if (from === null) return new Response('Unauthorized', { status: 401, headers })
        // The schedule skips while the published Site Settings turn room
        // availability off (it syncs when it can't tell, which does no harm). The
        // Studio's "Sync now" always runs: it keeps Site Settings' list current,
        // and a draft that turns it on previews fresh rooms.
        if (from === 'schedule' && !(await isRoomAvailabilityOn())) {
          log('info', 'sync_skipped', { reason: 'room_availability_off' })
          return Response.json({ skipped: true }, { headers })
        }

        // `?force=1` writes a listing that shrank by more than half (see `writeRooms`).
        const force = new URL(request.url).searchParams.get('force') === '1'
        // EventBridge gives up on a response after 5 s; the run finishes anyway.
        const running = run(force)
        waitUntil(running)
        const body = await running
        // EventBridge retries a 5xx.
        const ok = body.results.every((result) => result.ok) && body.purge !== 'failed'
        return Response.json(body, { status: ok ? 200 : 502, headers })
      }
    }
  }
})
