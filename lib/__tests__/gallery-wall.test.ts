// @vitest-environment node

import { createSanityImage } from '@/lib/transforms/__tests__/mocks'
import { GALLERY_WALL_SLOTS, slotPixelSize, slotSizes, toGalleryImages } from '../gallery-wall'

/** Height over width of the collage's design bound (634×452). */
const ASPECT = 452 / 634

describe('GALLERY_WALL_SLOTS', () => {
  it('lays out the six tiles the home page query asks for', () => {
    expect(GALLERY_WALL_SLOTS).toHaveLength(6)
  })

  it.each(GALLERY_WALL_SLOTS.map((slot, index) => [index, slot] as const))(
    'keeps tile %i inside the collage',
    (_index, { left, top, size }) => {
      expect(left + size).toBeLessThanOrEqual(100)
      // Tiles are square, so their height in percent of the collage is scaled by its aspect.
      expect(top + size / ASPECT).toBeLessThanOrEqual(100.5)
    }
  )

  it('flags the largest tile, and only that one, as the LCP candidate', () => {
    const largest = GALLERY_WALL_SLOTS.reduce((a, b) => (b.size > a.size ? b : a))

    expect(GALLERY_WALL_SLOTS.filter((slot) => slot.priority)).toEqual([largest])
  })
})

describe('slotPixelSize', () => {
  it('crops larger tiles to larger images', () => {
    const bySize = GALLERY_WALL_SLOTS.toSorted((a, b) => a.size - b.size)

    expect(bySize.map(slotPixelSize)).toEqual(bySize.map(slotPixelSize).toSorted((a, b) => a - b))
  })
})

describe('slotSizes', () => {
  /** `sizes` entries as [min-width or null, width] pairs. */
  function parse(sizes: string) {
    return sizes.split(', ').map((entry) => {
      const media = /^\(min-width: (\d+)px\) (.+)$/.exec(entry)
      return media ? ([Number(media[1]), media[2]] as const) : ([null, entry] as const)
    })
  }

  it('lists breakpoints from widest to narrowest and ends with a default', () => {
    const entries = parse(slotSizes(GALLERY_WALL_SLOTS[0]))
    const widths = entries.slice(0, -1).flatMap(([minWidth]) => minWidth ?? [])

    expect(widths).toEqual(widths.toSorted((a, b) => b - a))
    expect(entries.at(-1)?.[0]).toBeNull()
  })

  // max-w-7xl caps the collage, so above it every tile has a fixed size.
  it('uses a fixed width at the widest breakpoint and viewport units below it', () => {
    const [[, widest], ...rest] = parse(slotSizes(GALLERY_WALL_SLOTS[0]))

    expect(widest).toMatch(/^\d+px$/)
    for (const [, width] of rest) expect(width).toMatch(/vw/)
  })

  it('asks for more pixels for a bigger tile at the capped width', () => {
    const fixedWidth = (slot: (typeof GALLERY_WALL_SLOTS)[number]) =>
      Number(parse(slotSizes(slot))[0][1].replace('px', ''))
    const bySize = GALLERY_WALL_SLOTS.toSorted((a, b) => a.size - b.size)

    expect(bySize.map(fixedWidth)).toEqual(bySize.map(fixedWidth).toSorted((a, b) => a - b))
  })
})

type WallImage = Parameters<typeof toGalleryImages>[0][number]

function wallImages(count: number): WallImage[] {
  return Array.from({ length: count }, (_, index) => {
    const { asset, ...image } = createSanityImage({ alt: `Tile ${index}` })
    if (!asset) throw new Error('createSanityImage always builds an asset by default')
    return { _key: `tile-${index}`, ...image, asset }
  })
}

describe('toGalleryImages', () => {
  it('crops each tile square at the size of the slot it fills', () => {
    const tiles = toGalleryImages(wallImages(6))

    tiles.forEach((tile, index) => {
      const size = slotPixelSize(GALLERY_WALL_SLOTS[index])
      const { searchParams } = new URL(tile.src)

      expect(tile).toMatchObject({ width: size, height: size })
      expect(searchParams.get('w')).toBe(String(size))
      expect(searchParams.get('h')).toBe(String(size))
      expect(searchParams.get('fit')).toBe('crop')
    })
  })

  it('keeps each tile’s key, alt text and blur preview', () => {
    const [image] = wallImages(1)

    expect(toGalleryImages([image])[0]).toMatchObject({
      _key: image._key,
      alt: image.alt,
      blurHash: image.blurHash
    })
  })

  it('prioritizes only the tile in the largest slot', () => {
    const tiles = toGalleryImages(wallImages(6))
    const largest = GALLERY_WALL_SLOTS.findIndex((slot) => slot.priority)

    expect(tiles.map((tile) => tile.priority)).toEqual(tiles.map((_, index) => index === largest))
  })

  it('drops images beyond the six slots', () => {
    expect(toGalleryImages(wallImages(8))).toHaveLength(6)
  })
})
