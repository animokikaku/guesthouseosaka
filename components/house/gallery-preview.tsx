import { GalleryImageFrame } from '@/components/gallery/gallery-image-frame'
import { SanityImage } from '@/components/sanity-image'
import { Carousel, type CarouselApi, CarouselContent, CarouselItem } from '@/components/ui/carousel'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { useCarouselIndex } from '@/hooks/use-carousel-index'
import type { GallerySlide } from '@/lib/gallery'
import { toGalleryImageProps } from '@/lib/gallery-image'
import type { HouseIdentifier } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Link, linkOptions } from '@tanstack/react-router'
import { ImageIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslations, type Locale } from 'use-intl'

/**
 * Opens a house's gallery as a modal over its page while the address bar shows
 * the gallery page, which a reload or a shared link then opens in full.
 */
export function galleryLink(locale: Locale, house: HouseIdentifier) {
  return linkOptions({
    to: '/$locale/$house/photos',
    params: { locale, house },
    mask: { to: '/$locale/$house/gallery', params: { locale, house } },
    resetScroll: false,
    // The dialog animates itself, and its lightbox runs view transitions of
    // its own, which a page transition would cut short.
    viewTransition: false
  })
}

type Preview = { href: ReturnType<typeof galleryLink>; slides: GallerySlide[] }

/** The phone gallery preview: a carousel of every photo, linking to the gallery. */
export function MobileHeroImage({ href, slides: images }: Preview) {
  const t = useTranslations('ImageBlockGallery')
  const [api, setApi] = useState<CarouselApi>()
  const currentIndex = useCarouselIndex(api)

  if (images.length === 0) {
    return (
      <div className="sm:hidden">
        <GalleryEmptyState className="min-h-96 w-full" />
      </div>
    )
  }

  return (
    <Link {...href} aria-label={t('view_gallery')} className="select-none sm:hidden">
      <Carousel className="max-h-96 w-full cursor-pointer select-none" setApi={setApi}>
        <CarouselContent>
          {images.map(({ _key, image }, index) => {
            const props = toGalleryImageProps(image, { width: 640, height: 384 })
            if (props === null) return null
            // `fill` sizes the image from its slide, so the crop's dimensions are dropped.
            const { width: _width, height: _height, ...imageProps } = props
            return (
              <CarouselItem className="relative h-96 w-full select-none" key={_key}>
                <SanityImage
                  {...imageProps}
                  fill
                  // Mobile LCP candidate: eager + high priority rather than
                  // `preload`, which would fetch it on every viewport.
                  loading={index === 0 ? 'eager' : 'lazy'}
                  fetchPriority={index === 0 ? 'high' : 'auto'}
                  className="object-cover"
                  sizes="(max-width: 639px) 100vw, 0"
                />
              </CarouselItem>
            )
          })}
        </CarouselContent>
        <div className="absolute right-3 bottom-12 z-10 rounded bg-black/60 px-3 py-1 text-xs text-white backdrop-blur">
          {currentIndex + 1} / {images.length}
        </div>
      </Carousel>
    </Link>
  )
}

const TILES = [
  'col-span-2 row-span-2',
  'col-span-1 col-start-3 row-start-1',
  'col-span-1 col-start-4 row-start-1',
  'col-span-1 col-start-3 row-start-2',
  'col-span-1 col-start-4 row-start-2'
]

/** The desktop gallery preview: five photos in a grid, linking to the gallery. */
export function ImageBlockGallery({ href, slides }: Preview) {
  const t = useTranslations('ImageBlockGallery')
  // Only photos with a file can be shown or counted; props are built for the five tiles alone.
  const shown = slides.filter(({ image }) => image.asset !== null)
  const images = shown
    .slice(0, TILES.length)
    .flatMap(({ image }) => toGalleryImageProps(image, { width: 560 }) ?? [])

  if (images.length < TILES.length) {
    return (
      <div className="hidden sm:block">
        <GalleryEmptyState className="min-h-75 rounded-xl" />
      </div>
    )
  }

  const extra = shown.length - images.length

  return (
    <div className="hidden justify-center sm:flex">
      <div className="w-full">
        <div className="relative aspect-2/1 min-h-75 overflow-hidden rounded-xl lg:aspect-7/3">
          {/* The only way in, so focusable and labelled; the label carries the
              total, as the `+N` badge is decorative. `group/gallery` lets the
              badge react to this link's focus; `peer` feeds the ring below,
              which a ring on the link would paint behind the tiles. */}
          <Link
            {...href}
            aria-label={
              extra > 0 ? t('view_gallery_count', { count: shown.length }) : t('view_gallery')
            }
            className="group/gallery peer block h-full w-full outline-none"
          >
            <div className="grid h-full w-full grid-cols-4 grid-rows-2 gap-0.5">
              {images.map((imageProps, index) => (
                <GalleryImageFrame
                  key={TILES[index]}
                  className={TILES[index]}
                  // The first is the desktop LCP candidate: eager + high priority
                  // rather than `preload`, and zero-sized below `sm`, where the
                  // grid is hidden, so phones skip it.
                  sizes={
                    index === 0
                      ? '(max-width: 639px) 0, (min-width: 1120px) 560px, 50vw'
                      : '(min-width: 1120px) 280px, 25vw'
                  }
                  imageProps={
                    index === 0
                      ? {
                          ...imageProps,
                          loading: 'eager',
                          fetchPriority: 'high'
                        }
                      : imageProps
                  }
                >
                  {index === TILES.length - 1 && extra > 0 && (
                    <span
                      data-slot="gallery-image-overflow"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50"
                      aria-hidden="true"
                    >
                      <span className="group-focus-visible/gallery:text-primary text-2xl font-semibold text-white">
                        {t('overflow_count', { count: extra })}
                      </span>
                    </span>
                  )}
                </GalleryImageFrame>
              ))}
            </div>
          </Link>
          {/* One ring around the whole block on focus, painted over the tiles. */}
          <span
            aria-hidden="true"
            className="ring-primary/50 pointer-events-none absolute inset-0 rounded-xl ring-inset peer-focus-visible:ring-2"
          />
        </div>
      </div>
    </div>
  )
}

/** Shown in place of a gallery preview when the house has too few photos. */
function GalleryEmptyState({ className }: { className: string }) {
  const t = useTranslations('GalleryEmptyState')

  return (
    <Empty className={cn('border border-dashed', className)}>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ImageIcon />
        </EmptyMedia>
        <EmptyTitle>{t('title')}</EmptyTitle>
        <EmptyDescription>{t('description')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}
