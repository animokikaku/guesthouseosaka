import type { ImageProps } from '@/components/image'
import {
  flattenGalleryItems,
  type FeaturedImage,
  type GalleryCategories,
  type GalleryItem
} from '@/lib/gallery'
import { urlFor } from '@/sanity/lib/image'
import { getImageDimensions } from '@sanity/asset-utils'
import { stegaClean } from '@sanity/client/stega'

/** Lightbox strip tabs are `--lb-thumb-size` (56px); the Sanity loader adds the 2x candidate. */
export const LIGHTBOX_THUMBNAIL_SIZE = 56

export type GalleryImageProps = Omit<ImageProps, 'fill' | 'className' | 'loader'>

/** A `LightboxGallery` slide, at the photo's real pixel size. */
export type LightboxItem = {
  /** The gallery item's `_key`, which the `photo` search param carries. */
  id: string
  src: string
  thumb: string
  /** The strip thumbnail's placeholder: on the slide it would paint over ramka's open-morph bridge. */
  thumbBlurHash: string | null
  alt: string
  width: number
  height: number
}

/**
 * Props for `SanityImage`, whose loader derives every `srcset` candidate from
 * the source URL: `width`/`height` only pin the crop aspect ratio. `null` for
 * an image without an asset yet.
 */
export function toGalleryImageProps(
  // Typed required, but a draft's item has no image until one is uploaded.
  image: GalleryItem['image'] | NonNullable<FeaturedImage> | null,
  { width, height, fit = 'crop' }: { width?: number; height?: number; fit?: 'crop' | 'max' } = {}
): GalleryImageProps | null {
  if (image?.asset == null) return null
  let builder = urlFor(image).fit(fit)
  if (width !== undefined) builder = builder.width(width)
  if (height !== undefined) builder = builder.height(height)
  return {
    src: builder.url(),
    alt: stegaClean(image.alt) ?? '',
    width,
    height,
    blurHash: image.blurHash
  }
}

/**
 * The lightbox morphs from the grid tile, so the slide is the uncropped photo
 * (tiles are square through CSS only) and carries no placeholder of its own.
 */
export function toGalleryLightboxItem({
  _key,
  image
}: Omit<GalleryItem, 'image'> & { image: GalleryItem['image'] | null }): LightboxItem | null {
  if (image?.asset == null) return null
  const { width, height } = getImageDimensions(image.asset)
  const size = LIGHTBOX_THUMBNAIL_SIZE
  return {
    id: _key,
    src: urlFor(image).fit('max').url(),
    thumb: urlFor(image).width(size).height(size).fit('crop').url(),
    thumbBlurHash: image.blurHash,
    alt: stegaClean(image.alt) ?? '',
    width,
    height
  }
}

/** The social card for a gallery photo URL (`?photo=<key>`), or `undefined` when no photo has that key. */
export function galleryPhotoOpenGraphImage(
  categories: GalleryCategories | undefined,
  photo: string | undefined
): string | undefined {
  const image = flattenGalleryItems(categories ?? null).find((item) => item._key === photo)?.image
  if (!image?.asset) return undefined
  return urlFor(image).width(1200).height(630).fit('crop').url()
}
