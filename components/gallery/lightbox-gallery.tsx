/**
 * The site's lightbox viewer, composed from the `components/ui/lightbox`
 * primitives: bleed or snug slides, glass controls, a caption and counter
 * placard, and a desktop thumbnail strip.
 */

import { GalleryHorizontalIcon, RectangleHorizontalIcon } from 'lucide-react'
import { useTranslations } from 'use-intl'

import {
  LightboxSlides,
  type SlidesLayout,
  switchSlidesLayout,
  useSlidesLayout
} from '@/components/gallery/lightbox-slides'
import { SanityImage } from '@/components/sanity-image'
import {
  chromeGestureHideClass,
  chromeZoomHideClass,
  controlClass,
  controlGroupClass,
  controlSegmentClass,
  controlSegmentDividerClass,
  Lightbox,
  mobileChromeZoomHideClass
} from '@/components/ui/lightbox'
import { LIGHTBOX_THUMBNAIL_SIZE, type LightboxItem } from '@/lib/gallery-image'
import { cn } from '@/lib/utils'

/* Desktop only, over the media box (`top`/`bottom` insets, not the viewport): mobile swipes. */
const STEP_CONTROLS = [
  {
    Control: Lightbox.Previous,
    label: 'previous',
    side: 'left-[calc(1rem+env(safe-area-inset-left,0px))]'
  },
  {
    Control: Lightbox.Next,
    label: 'next',
    side: 'right-[calc(1rem+env(safe-area-inset-right,0px))]'
  }
] as const

function LightboxControls({ layout, solo }: { layout: SlidesLayout; solo: boolean }) {
  const t = useTranslations('Lightbox')
  const next = layout === 'snug' ? 'bleed' : 'snug'
  // A miniature of the current layout: a card with neighbours, or one wide slide.
  const LayoutIcon = layout === 'snug' ? GalleryHorizontalIcon : RectangleHorizontalIcon

  return (
    <>
      {/* Matches the gallery header's padding, so the arrow lands where its back button sat. */}
      <div
        className={cn(
          'absolute top-[calc(1rem+env(safe-area-inset-top,0px))] left-[calc(1rem+env(safe-area-inset-left,0px))] z-1',
          chromeGestureHideClass,
          mobileChromeZoomHideClass
        )}
      >
        <Lightbox.Close aria-label={t('close')} />
      </div>
      {!solo &&
        STEP_CONTROLS.map(({ Control, label, side }) => (
          <div
            key={label}
            className={cn(
              'absolute top-(--lb-inset-top) bottom-(--lb-inset-bottom) z-1 hidden items-center md:flex',
              side,
              chromeGestureHideClass,
              chromeZoomHideClass
            )}
          >
            <Control aria-label={t(label)} />
          </div>
        ))}
      <div
        className={cn(
          'absolute top-[calc(0.75rem+env(safe-area-inset-top,0px))] right-[calc(0.75rem+env(safe-area-inset-right,0px))] z-1 flex gap-2',
          chromeGestureHideClass,
          mobileChromeZoomHideClass
        )}
      >
        <button
          type="button"
          className={cn(controlClass, 'max-md:hidden [&_svg]:size-4.5')}
          aria-label={t(`switch_to_${next}_slides`)}
          onClick={() => switchSlidesLayout(next)}
        >
          <LayoutIcon strokeWidth={2.25} />
        </button>
        <div className={cn(controlGroupClass, 'max-md:hidden')}>
          <Lightbox.ZoomOut className={controlSegmentClass} aria-label={t('zoom_out')} />
          <Lightbox.ZoomIn
            className={cn(controlSegmentClass, controlSegmentDividerClass)}
            aria-label={t('zoom_in')}
          />
        </div>
      </div>
    </>
  )
}

/** Caption and counter under the media, and the desktop thumbnail strip. */
function LightboxPlacard({
  items,
  solo,
  caption
}: {
  items: LightboxItem[]
  solo: boolean
  caption: string | null
}) {
  const t = useTranslations('Lightbox')

  return (
    <div
      className={cn(
        // Click-through band; the caption opts back in for text selection.
        'pointer-events-none absolute inset-x-0 bottom-0 z-1 flex flex-col items-center gap-3',
        'pr-[calc(0.75rem+env(safe-area-inset-right,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pl-[calc(0.75rem+env(safe-area-inset-left,0px))]',
        chromeGestureHideClass,
        chromeZoomHideClass,
        // No strip: center the placard in the bottom inset band.
        solo && 'min-h-(--lb-inset-bottom) justify-center pb-[env(safe-area-inset-bottom,0px)]'
      )}
    >
      <div className="flex max-w-full flex-col items-center text-center">
        <Lightbox.Caption>{caption}</Lightbox.Caption>
        {/* The strip shows position on md+, where the counter is sr-only; "1 of 1" is noise. */}
        {!solo && (
          <Lightbox.Counter>
            {({ current, total }) =>
              t('counter', { current: String(current), total: String(total) })
            }
          </Lightbox.Counter>
        )}
      </div>
      {!solo && (
        <Lightbox.ThumbnailStrip className="max-md:hidden">
          <Lightbox.ThumbnailStripTrack aria-label={t('thumbnails')}>
            {items.map((item, i) => (
              <Lightbox.Thumbnail key={item.id} index={i}>
                <SanityImage
                  src={item.thumb}
                  blurHash={item.thumbBlurHash}
                  alt={item.alt}
                  width={LIGHTBOX_THUMBNAIL_SIZE}
                  height={LIGHTBOX_THUMBNAIL_SIZE}
                  draggable={false}
                />
              </Lightbox.Thumbnail>
            ))}
          </Lightbox.ThumbnailStripTrack>
          {/* Decorative ring over the active tab; the track scrolls under it. */}
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-1/2 size-[calc(var(--lb-thumb-size)+8px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border-2 border-black dark:border-white"
          />
        </Lightbox.ThumbnailStrip>
      )}
    </div>
  )
}

export function LightboxGallery({
  items,
  ariaLabel,
  deepLinkCaption
}: {
  items: LightboxItem[]
  ariaLabel: string
  /**
   * For a viewer a deep link opens on the server, where a portal can't render:
   * it stays in place, painting this caption until its items register theirs.
   */
  deepLinkCaption: string | null
}) {
  const layout = useSlidesLayout()
  const solo = items.length <= 1

  return (
    <Lightbox.Portal container={deepLinkCaption === null ? undefined : null}>
      <Lightbox.Backdrop />
      <Lightbox.Content
        aria-label={ariaLabel}
        className={cn(
          // Snug: the horizontal inset is a scrollport gutter the card width formula consumes.
          layout === 'snug' && 'md:[--lb-inset-inline:2rem]',
          // Solo: only the caption sits below, so match the top inset.
          solo && 'md:[--lb-inset-bottom:calc(4.5rem+env(safe-area-inset-bottom,0px))]'
        )}
        // Runs before ramka's own Escape handling, which still closes the lightbox,
        // but keeps the key from Base UI's document listener closing the gallery modal too.
        onKeyDown={(event) => {
          if (event.key === 'Escape') event.stopPropagation()
        }}
      >
        <LightboxSlides items={items} layout={layout} />
        <LightboxControls layout={layout} solo={solo} />
        <LightboxPlacard items={items} solo={solo} caption={deepLinkCaption} />
      </Lightbox.Content>
    </Lightbox.Portal>
  )
}
