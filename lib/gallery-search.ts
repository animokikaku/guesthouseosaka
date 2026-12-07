/** `photo` is the `_key` of the photo open in the lightbox, so every photo has its own URL. */
export type GallerySearch = { photo?: string }

export function validateGallerySearch({ photo }: Record<string, unknown>): GallerySearch {
  // A key that looks like a number (`123`, `1e5`) is parsed as one.
  if (typeof photo === 'number') return { photo: String(photo) }
  return typeof photo === 'string' && photo !== '' ? { photo } : {}
}
