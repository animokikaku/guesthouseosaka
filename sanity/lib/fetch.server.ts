import { SANITY_CACHE_TAG, sanityTypeTag } from '@/lib/cache-control'
import { env as serverEnv } from '@/env'
import type { QueryParams } from '@sanity/client'
import { cache } from 'cloudflare:workers'
import { client } from './client'
import { getDraftPerspective, isDraftModeEnabled } from './draft-mode.server'

// The dataset is public, so published content needs no token. It comes from
// the live API rather than the API CDN: Workers Cache already keeps renders
// rare, and a render that `/api/revalidate` triggers must read what was just
// published, which the API CDN may not have caught up with yet.
const publishedClient = client.withConfig({ useCdn: false, perspective: 'published' })

/**
 * Runs a GROQ query for the current request: published content normally, the
 * selected drafts or releases with stega encoding in draft mode.
 */
export async function sanityFetch<const QueryString extends string>(
  query: QueryString,
  params: QueryParams
) {
  if (!isDraftModeEnabled()) return publishedClient.fetch(query, params)
  // Configured on use: `env` can only be read while handling a request.
  return client
    .withConfig({ useCdn: false, token: serverEnv.SANITY_API_READ_TOKEN })
    .fetch(query, params, {
      perspective: getDraftPerspective(),
      stega: { enabled: true, studioUrl: '/studio' }
    })
}

/**
 * Drops the cached responses that read documents of `types`, everywhere, or
 * every published one. Async so that a runtime without Workers Cache rejects
 * rather than throwing.
 */
export async function purgePublishedResponses(types: readonly string[] | 'all') {
  return cache.purge({ tags: types === 'all' ? [SANITY_CACHE_TAG] : types.map(sanityTypeTag) })
}
