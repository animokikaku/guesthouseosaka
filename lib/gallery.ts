import type { HouseGalleryQueryResult, HouseQueryResult } from '@/sanity.types'

export type GalleryCategories = NonNullable<HouseGalleryQueryResult>['galleryCategories']
export type GalleryCategoryData = NonNullable<GalleryCategories>[number]
export type GalleryItem = GalleryCategoryData['items'][number]
export type FeaturedImage = NonNullable<HouseQueryResult>['featuredImage']

/** A hero carousel slide: a gallery item, or the featured image under the `featured` key. */
export type GallerySlide = Pick<GalleryItem, '_key' | 'image'>

/** The featured image, which the house query gives only once it has an asset, followed by the gallery images. */
export function buildGallerySlides({
  featuredImage,
  galleryImages
}: {
  featuredImage?: FeaturedImage
  galleryImages: GalleryItem[] | null
}): GallerySlide[] {
  const gallery = galleryImages ?? []
  return featuredImage ? [{ _key: 'featured', image: featuredImage }, ...gallery] : gallery
}

export function flattenGalleryItems(categories: GalleryCategories): GalleryItem[] {
  return (categories ?? []).flatMap((category) => category.items)
}
