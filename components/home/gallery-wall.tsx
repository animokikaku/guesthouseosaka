import { SanityImage } from '@/components/sanity-image'
import { GALLERY_WALL_SLOTS, slotSizes, type GalleryWallImage } from '@/lib/gallery-wall'
import { cn } from '@/lib/utils'

/** The home hero's collage: one image per slot, decorative. */
export function GalleryWall({ images }: { images: GalleryWallImage[] }) {
  return (
    <div className="w-full">
      <div className="relative aspect-634/452 w-full">
        {GALLERY_WALL_SLOTS.slice(0, images.length).map((slot, index) => {
          const image = images[index]
          return (
            <div
              key={image._key}
              role="presentation"
              aria-hidden
              className="group bg-muted absolute overflow-hidden rounded-[18%] shadow-sm transition-shadow hover:shadow-xl"
              style={{
                width: `${slot.size}%`,
                aspectRatio: 1,
                left: `${slot.left}%`,
                top: `${slot.top}%`
              }}
            >
              <SanityImage
                src={image.src}
                alt={image.alt ?? ''}
                width={image.width}
                height={image.height}
                sizes={slotSizes(slot)}
                blurHash={image.blurHash}
                // The largest tile is the likely LCP element: eager + high
                // priority rather than `preload`, which the scanner finds anyway.
                loading={image.priority ? 'eager' : 'lazy'}
                fetchPriority={image.priority ? 'high' : undefined}
                className="ease-out-ui h-full w-full object-cover transition-transform duration-300 pointer-fine:group-hover:scale-[1.03]"
              />
              <div
                className={cn(
                  'pointer-events-none absolute inset-0 bg-linear-to-br opacity-40',
                  slot.overlay
                )}
              />
              <div className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/0 via-black/10 to-black/30 opacity-0 transition-opacity duration-300 pointer-fine:group-hover:opacity-100" />
            </div>
          )
        })}
      </div>
    </div>
  )
}
