import { CategoryGrid } from '@/components/gallery/gallery-category-grid'
import { GalleryModal } from '@/components/gallery/gallery-modal'
import { LightboxGallery } from '@/components/gallery/lightbox-gallery'
import {
  type PhotoNavigate,
  useLightboxUrlState
} from '@/components/gallery/use-lightbox-url-state'
import { hasItems, OptimisticArray } from '@/components/optimistic-array'
import { Button, buttonVariants } from '@/components/ui/button'
import { Lightbox } from '@/components/ui/lightbox'
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area'
import { useStickyNav } from '@/hooks/use-sticky-nav'
import { flattenGalleryItems, type GalleryCategoryData } from '@/lib/gallery'
import { toGalleryLightboxItem } from '@/lib/gallery-image'
import type { HouseIdentifier } from '@/lib/types'
import { cn } from '@/lib/utils'
import type { HouseGalleryQueryResult } from '@/sanity.types'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { createDataAttribute } from '@sanity/visual-editing/create-data-attribute'
import { Link } from '@tanstack/react-router'
import { ArrowLeftIcon } from 'lucide-react'
import { type ComponentProps, useEffect, useRef } from 'react'
import { useLocale, useTranslations } from 'use-intl'

/** The gallery as its own page, or as a modal over the house page that closes back to it. */
type GalleryView = 'page' | 'modal'

type GalleryPageContentProps = {
  view: GalleryView
  house: HouseIdentifier
  gallery: NonNullable<HouseGalleryQueryResult>
  /** The `_key` of the photo the URL opens in the lightbox */
  photo: string | undefined
  /** Moves the route's URL to a photo, keeping its mask if it has one */
  onPhotoNavigate: PhotoNavigate
}

/**
 * Keeps the grid scrolled to the active trigger so the close morph always lands
 * on-screen. Instant: the viewer covers the page while it runs.
 */
const SCROLL_TRIGGER_INTO_VIEW: ComponentProps<typeof Lightbox.Root>['scrollTriggerIntoView'] = [
  { type: 'onOpenComplete', behavior: 'instant', block: 'nearest' },
  { type: 'onChange', behavior: 'instant', block: 'nearest' }
]

export function GalleryPageContent(props: GalleryPageContentProps) {
  const { view, house, gallery } = props
  const content = (
    <div
      className={cn(
        'bg-background text-foreground flex h-full w-full flex-col overflow-hidden',
        view === 'page' && 'fixed inset-0 z-60'
      )}
    >
      <OptimisticArray
        documentId={gallery._id}
        value={gallery.galleryCategories}
        select={(document: { galleryCategories?: GalleryCategoryData[] }) =>
          document.galleryCategories
        }
      >
        {(categories) => (
          <GalleryBody {...props} categories={(categories ?? []).filter(hasItems)} />
        )}
      </OptimisticArray>
    </div>
  )
  switch (view) {
    case 'page':
      return content
    case 'modal':
      return (
        <GalleryModal house={house} title={gallery.title ?? ''}>
          {content}
        </GalleryModal>
      )
  }
}

function GalleryBody({
  view,
  house,
  gallery,
  categories,
  photo,
  onPhotoNavigate
}: GalleryPageContentProps & { categories: GalleryCategoryData[] }) {
  const t = useTranslations('Gallery')
  const dataAttribute = createDataAttribute({ id: gallery._id, type: gallery._type })
  const scrollContainerRef = useRef<HTMLElement>(null)
  const items = flattenGalleryItems(categories).flatMap((item) => toGalleryLightboxItem(item) ?? [])
  const keys = items.map((item) => item.id)
  const lightbox = useLightboxUrlState({ photo, keys, navigate: onPhotoNavigate })
  const { activeId } = useStickyNav({
    sectionIds: categories.map(({ category }) => category._id),
    scrollContainerRef
  })
  const title = gallery.title ?? ''

  return (
    <Lightbox.Root
      open={lightbox.open}
      onOpenChange={lightbox.onOpenChange}
      value={lightbox.value}
      onValueChange={lightbox.onValueChange}
      // Items register in effects, so a deep link's server render would count 0.
      itemIds={keys}
      scrollTriggerIntoView={SCROLL_TRIGGER_INTO_VIEW}
      awaitImageDecode={false}
    >
      <div className="flex h-full flex-col">
        {/* Above the scroll container rather than over it, so it is opaque. */}
        <div className="bg-background border-border/50 flex shrink-0 items-center gap-2 border-b p-4">
          <div className="shrink-0">
            <BackButton view={view} house={house} />
          </div>
          <CategoryNav categories={categories} activeId={activeId} />
        </div>
        <main
          ref={scrollContainerRef}
          className="relative flex-1 overflow-y-auto scroll-smooth"
          aria-label={t('content_label')}
        >
          {/* The first section sits flush with the top, so jumping to it leaves nothing above. */}
          <div className="pb-10">
            {categories.map((category) => (
              <CategoryGrid
                key={category.category._id}
                {...category}
                dataAttribute={dataAttribute}
              />
            ))}
          </div>
        </main>
      </div>
      <LightboxGallery
        items={items}
        ariaLabel={title === '' ? t('title') : title}
        deepLinkCaption={
          lightbox.openedOnLoad
            ? (items.find((item) => item.id === lightbox.value)?.alt ?? '')
            : null
        }
      />
    </Lightbox.Root>
  )
}

/** Back to the house page: a link from the page, closing the dialog from the modal. */
function BackButton({ view, house }: { view: GalleryView; house: HouseIdentifier }) {
  const t = useTranslations('Gallery')
  const locale = useLocale()
  const className = 'shrink-0 rounded-full'
  const content = (
    <>
      <ArrowLeftIcon aria-hidden="true" className="size-6" />
      <span className="sr-only">{t('close')}</span>
    </>
  )
  switch (view) {
    case 'page':
      return (
        <Link
          to="/$locale/$house"
          params={{ locale, house }}
          className={buttonVariants({ variant: 'ghost', size: 'icon', className })}
        >
          {content}
        </Link>
      )
    case 'modal':
      return (
        <DialogPrimitive.Close
          render={<Button variant="ghost" size="icon" className={className} />}
        >
          {content}
        </DialogPrimitive.Close>
      )
  }
}

function CategoryNav({
  categories,
  activeId
}: {
  categories: GalleryCategoryData[]
  activeId: string | null
}) {
  const t = useTranslations('Gallery')
  const activeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (activeId === null) return
    activeButtonRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'center'
    })
  }, [activeId])

  return (
    <nav aria-label={t('categories_label')} className="min-w-0 flex-1">
      <ScrollArea className="w-full">
        <div className="flex gap-1">
          {categories.map(({ category: { _id, label } }) => (
            <button
              key={_id}
              ref={_id === activeId ? activeButtonRef : undefined}
              type="button"
              aria-current={_id === activeId ? 'true' : undefined}
              onClick={() => document.getElementById(_id)?.scrollIntoView({ behavior: 'smooth' })}
              className={cn(
                'shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset',
                _id === activeId
                  ? 'bg-foreground/10 text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <ScrollBar orientation="horizontal" className="invisible" />
      </ScrollArea>
    </nav>
  )
}
