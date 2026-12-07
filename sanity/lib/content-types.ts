import type { documentTypes } from '@/studio/schemaTypes'

/**
 * The document types each loader in `loaders.functions.ts` reads, references
 * included. Its responses are tagged with them, so publishing a document only
 * purges what shows it (see `app/routes/api/revalidate.ts`). A query that
 * starts reading another type, directly or through `->`, must list it here,
 * or its responses miss that type's publishes until their cache expires.
 */
export const LOADER_CONTENT_TYPES = {
  // Every page renders the layout: its settings, and the houses in the header.
  localeLayout: ['settings', 'house'],
  homePage: ['homePage', 'house'],
  faqPage: ['faqPage', 'faqQuestion', 'house', 'pricingCategory'],
  contactLayout: ['contactPage', 'contactType'],
  legalNotice: ['legalNotice'],
  contactType: ['contactType'],
  housePage: ['house', 'galleryCategory', 'amenityCategory', 'amenity'],
  houseGallery: ['house', 'galleryCategory'],
  // The web app manifest's name.
  manifest: ['settings']
} as const satisfies Record<string, readonly (typeof documentTypes)[number]['name'][]>

const contentTypes = new Set<string>(Object.values(LOADER_CONTENT_TYPES).flat())

/**
 * What to purge for a publish webhook's `{_id, _type}` body: its type when a
 * loader reads it, nothing for Sanity's own documents (assets show once a
 * document using them is published), and everything for any other type or a
 * body that doesn't say.
 */
export function typesToPurge(body: string): [string] | 'all' | null {
  let json: unknown
  try {
    json = JSON.parse(body)
  } catch {
    return 'all'
  }
  // A plain check: zod here would ship to every page, which reads this
  // module's `LOADER_CONTENT_TYPES`.
  const type = typeof json === 'object' && json !== null && '_type' in json ? json._type : null
  if (typeof type !== 'string') return 'all'
  if (type.startsWith('sanity.') || type.startsWith('system.')) return null
  return contentTypes.has(type) ? [type] : 'all'
}
