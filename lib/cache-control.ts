/** For generated files (robots.txt, the sitemap): shared for a day, never by browsers. */
export const STATIC_FILE_CACHE_CONTROL = 'public, max-age=0, s-maxage=86400'

/**
 * For the redirect from an unprefixed path (`/`) to the visitor's language:
 * kept a day by the browser, by no shared cache (the language comes from
 * headers the cache key leaves out, and `private` makes Workers Cache bypass
 * it). `Vary` sends a changed language back to the server.
 * @see https://developers.cloudflare.com/workers/cache/configuration/#automatic-bypass-conditions
 */
export const NEGOTIATED_REDIRECT_HEADERS = {
  'Cache-Control': 'private, max-age=86400',
  Vary: 'Accept-Language, Cookie'
} as const

/** Tags every published response built from Sanity content, so one purge can drop them all. */
export const SANITY_CACHE_TAG = 'sanity'

/** Tags the responses that show room availability, which a room sync purges (see docs/rooms.md). */
export const ROOMS_CACHE_TAG = 'rooms'

/** Tags the responses that read documents of a Sanity type, which publishing one purges. */
export const sanityTypeTag = (type: string) => `sanity-${type}`

/** The tags of a published response that reads `types`, plus `extraTags`. */
export function cacheTags(types: readonly string[], extraTags: readonly string[] = []) {
  return [SANITY_CACHE_TAG, ...types.map(sanityTypeTag), ...extraTags]
}

/** `Cache-Tag` values merged into one, without repeats. */
export function mergeCacheTags(...values: (string | undefined)[]) {
  const tags = values.flatMap((value) => (value ?? '').split(',')).map((tag) => tag.trim())
  return [...new Set(tags.filter((tag) => tag !== ''))].join(',')
}

/**
 * Lets Workers Cache serve published responses for a day; publishing purges
 * the ones that read the published type right away (`/api/revalidate`), and a
 * deploy starts an empty cache. Draft responses are never shared.
 *
 * No `stale-while-revalidate`: Workers Cache ignores it next to `s-maxage`,
 * which keeps this lifetime away from browsers a purge can't reach.
 * @see https://developers.cloudflare.com/workers/cache/debugging/
 *
 * Published responses don't vary on `Cookie`, which would split the cache per
 * visitor; the gateway skips the cache for draft-mode requests instead
 * (app/worker.ts). Without `tags`, there's no `Cache-Tag`: a page's tags come
 * from its loaders.
 */
export function cacheHeaders(
  isDraftMode: boolean,
  tags: readonly string[] = []
): Record<string, string> {
  if (isDraftMode) return { 'Cache-Control': 'private, no-store', Vary: 'Cookie' }
  const tag = mergeCacheTags(...tags)
  return {
    'Cache-Control': 'public, max-age=0, s-maxage=86400',
    // Cloudflare strips it before the response reaches the browser.
    ...(tag === '' ? {} : { 'Cache-Tag': tag })
  }
}
