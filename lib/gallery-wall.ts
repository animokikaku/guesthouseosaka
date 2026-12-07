import type { HomePageQueryResult } from '@/sanity.types'
import { urlFor } from '@/sanity/lib/image'

/**
 * The homepage hero collage: six square tiles scattered across a 634×452
 * design bound, positioned in percent so the collage scales with its
 * container. Each tile's CDN crop is its share of that bound.
 */
const CONTENT_WIDTH = 634

export type GalleryWallSlot = {
  left: number
  top: number
  /** Tile width, in percent. Tiles are square. */
  size: number
  /** Tailwind gradient stops tinting this tile. */
  overlay: string
  /** The largest tile, eagerly loaded as the likely LCP element. */
  priority?: true
}

export const GALLERY_WALL_SLOTS: readonly GalleryWallSlot[] = [
  { left: 0, top: 28.76, size: 22.4, overlay: 'from-amber-200/80 to-amber-400/40' },
  { left: 24.6, top: 0, size: 42.9, overlay: 'from-slate-500/70 to-slate-800/60', priority: true },
  { left: 69.4, top: 11.5, size: 19.4, overlay: 'from-stone-400/70 to-stone-700/60' },
  { left: 18.5, top: 62.83, size: 26.5, overlay: 'from-emerald-400/70 to-emerald-700/50' },
  { left: 47, top: 62.83, size: 20.4, overlay: 'from-indigo-500/70 to-indigo-800/60' },
  { left: 69.4, top: 41.37, size: 30.6, overlay: 'from-rose-400/70 to-rose-700/50' }
]

/** A collage tile with its CDN URL already built, so GalleryWall needs no Sanity helpers. */
export type GalleryWallImage = {
  _key: string
  src: string
  alt: string | null
  blurHash: string | null
  width: number
  height: number
  priority: boolean
}

type GalleryWallImages = NonNullable<HomePageQueryResult['page']>['galleryWall']

/** Intrinsic pixel size to crop a tile to, from its share of the design bound. */
export function slotPixelSize(slot: GalleryWallSlot): number {
  return Math.round((slot.size / 100) * CONTENT_WIDTH)
}

/** Crops each image square to the slot it fills; images beyond the six slots are dropped. */
export function toGalleryImages(images: GalleryWallImages): GalleryWallImage[] {
  return GALLERY_WALL_SLOTS.slice(0, images.length).map((slot, index) => {
    const image = images[index]
    const size = slotPixelSize(slot)
    return {
      _key: image._key,
      src: urlFor(image).width(size).height(size).fit('crop').url(),
      alt: image.alt,
      blurHash: image.blurHash,
      width: size,
      height: size,
      priority: slot.priority === true
    }
  })
}

/**
 * Rendered collage width per breakpoint, mirroring the home hero layout in
 * `app/routes/$locale/index.tsx` (container-wrapper px-2 max-w-7xl, container
 * px-4 lg:px-8, `md:w-3/5`), as `[minViewportWidth, vwFraction, fixedPx]`.
 */
const COLLAGE_WIDTHS: readonly (readonly [minWidth: number, vw: number, px: number])[] = [
  [1280, 0, 720], // max-w-7xl: (1280 - 16 - 64) * 0.6
  [1024, 0.6, -48], // (100vw - 16 - 64) * 0.6
  [768, 0.6, -28.8], // (100vw - 16 - 32) * 0.6
  [0, 1, -48] // 100vw - 16 - 32
]

/** `sizes` for a tile, so the browser picks a srcset width by its rendered size. */
export function slotSizes(slot: GalleryWallSlot): string {
  const ratio = slot.size / 100
  return COLLAGE_WIDTHS.map(([minWidth, vw, px]) => {
    const fixed = Math.round(px * ratio)
    const width =
      vw === 0 ? `${fixed}px` : `calc(${+(vw * ratio * 100).toFixed(2)}vw - ${-fixed}px)`
    return minWidth === 0 ? width : `(min-width: ${minWidth}px) ${width}`
  }).join(', ')
}
