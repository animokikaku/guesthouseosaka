import { GalleryImageCaption } from '@/components/gallery/gallery-image-frame'
import { SanityImage } from '@/components/sanity-image'
import { Badge } from '@/components/ui/badge'
import { Lightbox } from '@/components/ui/lightbox'
import type { GalleryCategoryData } from '@/lib/gallery'
import { toGalleryImageProps } from '@/lib/gallery-image'
import type { DataAttributeFn } from '@/lib/types'
import { useTranslations } from 'use-intl'

/** A category's heading and its square tiles, each opening its photo in the lightbox. */
export function CategoryGrid({
  _key: categoryKey,
  category,
  items,
  dataAttribute
}: GalleryCategoryData & { dataAttribute: DataAttributeFn }) {
  const t = useTranslations('Gallery')
  if (items.length === 0) return null

  return (
    <section
      id={category._id}
      data-sanity={dataAttribute(`galleryCategories[_key=="${categoryKey}"]`)}
    >
      <h3 className="flex items-center gap-3 px-3 pt-5 pb-3 text-xl font-semibold md:text-2xl">
        {category.label}
        {/* Nudged down: centring against a large heading reads slightly high */}
        <Badge variant="secondary" className="translate-y-0.5 font-normal tabular-nums">
          <span aria-hidden="true">{items.length}</span>
          <span className="sr-only">{t('photo_count', { count: items.length })}</span>
        </Badge>
      </h3>
      <div className="grid grid-cols-2 gap-0.5 sm:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6">
        {items.map(({ _key, image }) => {
          const imageProps = toGalleryImageProps(image, { fit: 'max' })
          if (!imageProps) return null
          const { alt, ...restImageProps } = imageProps
          return (
            <Lightbox.Trigger
              key={_key}
              itemId={_key}
              aria-label={alt === '' ? t('open_image') : alt}
              data-testid="gallery-grid-image"
              // `scroll-my-*` pads the lightbox trigger scroll sync (see Lightbox.Root)
              className="group bg-muted/40 relative aspect-square scroll-my-6 overflow-hidden"
              // Tile width tracks the column count: `auto` reuses the rendered size, 400px covers the first pass.
              style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 400px' }}
              data-sanity={dataAttribute(
                `galleryCategories[_key=="${categoryKey}"].items[_key=="${_key}"]`
              )}
            >
              {({ imageRef }) => (
                <>
                  <SanityImage
                    ref={imageRef}
                    fill
                    alt={alt}
                    // The grid's column counts; each stop sits 1px below Tailwind's min-width breakpoints.
                    sizes="(max-width: 639px) 50vw, (max-width: 1023px) 25vw, (max-width: 1535px) 20vw, 17vw"
                    className="object-cover transition-opacity duration-300 group-focus-visible:opacity-90 pointer-fine:group-hover:opacity-90"
                    {...restImageProps}
                  />
                  <GalleryImageCaption alt={alt} />
                  {/* The trigger's own focus ring paints behind the full-bleed image; this one paints on top. */}
                  <span
                    aria-hidden="true"
                    className="ring-ring/50 pointer-events-none absolute inset-0 ring-inset group-focus-visible:ring-2"
                  />
                </>
              )}
            </Lightbox.Trigger>
          )
        })}
      </div>
    </section>
  )
}
