import { type CSSProperties, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { useTranslations } from 'use-intl'

import { SanityImage } from '@/components/sanity-image'
import { Lightbox } from '@/components/ui/lightbox'
import type { LightboxItem } from '@/lib/gallery-image'
import { cn } from '@/lib/utils'

export type SlidesLayout = 'bleed' | 'snug'

/** Inline styles that carry the `--lb-*` custom properties the skin reads. */
type CSSVarStyle = CSSProperties & Record<`--${string}`, string | number>

/*
 * The snug/bleed choice is a visitor preference, kept across galleries and
 * visits. localStorage throws in some private modes, where the choice lasts
 * for the session instead. The server always renders bleed.
 */
const SLIDES_LAYOUT_STORAGE_KEY = 'ramka-lightbox-slides-layout'
let sessionSlidesLayout: SlidesLayout | null = null
const slidesLayoutListeners = new Set<() => void>()

function subscribeSlidesLayout(listener: () => void) {
  slidesLayoutListeners.add(listener)
  return () => {
    slidesLayoutListeners.delete(listener)
  }
}

function getSlidesLayout(): SlidesLayout {
  if (sessionSlidesLayout !== null) return sessionSlidesLayout
  try {
    return window.localStorage.getItem(SLIDES_LAYOUT_STORAGE_KEY) === 'snug' ? 'snug' : 'bleed'
  } catch {
    return 'bleed'
  }
}

function setSlidesLayout(layout: SlidesLayout) {
  sessionSlidesLayout = layout
  try {
    window.localStorage.setItem(SLIDES_LAYOUT_STORAGE_KEY, layout)
  } catch {
    // Storage unavailable: the choice lasts for this session.
  }
  for (const listener of slidesLayoutListeners) listener()
}

/** Crossfades the remounted slides (`Slides` is keyed by layout) rather than swapping them in one frame. */
export function switchSlidesLayout(layout: SlidesLayout) {
  if (
    !('startViewTransition' in document) ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    setSlidesLayout(layout)
    return
  }
  // Keeps named elements, like the site header, off the transition layer (see `app/globals.css`).
  const root = document.documentElement
  root.setAttribute('data-lightbox-layout-switch', '')
  const transition = document.startViewTransition(() => flushSync(() => setSlidesLayout(layout)))
  void transition.finished.finally(() => root.removeAttribute('data-lightbox-layout-switch'))
}

const aspectRatio = (item: LightboxItem) => item.width / item.height
const snugRatioStyle = (item: LightboxItem): CSSVarStyle => ({
  '--lb-snug-ratio': aspectRatio(item)
})
const getServerSlidesLayout = (): SlidesLayout => 'bleed'

/*
 * Snug cards are the largest size that fits the letterbox at the item's aspect
 * ratio: min(scrollport width minus gutters, letterbox height × ratio). cqw/cqh
 * resolve against the Slides scrollport. The ::before/::after spacers use the
 * first/last ratios so the end cards can center under scroll-snap. Neighbors
 * dim as the active item is pulled (`--lightbox-pull-progress`) or zoomed
 * (`--lightbox-zoom-progress`).
 */
const SNUG_CLASSES = {
  slides: cn(
    '[--lb-snug-gap:1.25rem] gap-(--lb-snug-gap) md:gap-(--lb-snug-gap)',
    '[--lb-snug-width-start:min(calc(100cqw-2*var(--lb-inset-inline)),calc((100cqh-var(--lb-inset-top)-var(--lb-inset-bottom))*var(--lb-snug-ratio-start,1)))]',
    '[--lb-snug-width-end:min(calc(100cqw-2*var(--lb-inset-inline)),calc((100cqh-var(--lb-inset-top)-var(--lb-inset-bottom))*var(--lb-snug-ratio-end,1)))]',
    'md:before:pointer-events-none md:before:flex-[0_0_calc((100cqw-var(--lb-snug-width-start))/2-var(--lb-snug-gap))]',
    'md:after:pointer-events-none md:after:flex-[0_0_calc((100cqw-var(--lb-snug-width-end))/2-var(--lb-snug-gap))]'
  ),
  slide: cn(
    'z-0 px-0',
    '[--lb-snug-width:min(calc(100cqw-2*var(--lb-inset-inline)),calc((100cqh-var(--lb-inset-top)-var(--lb-inset-bottom))*var(--lb-snug-ratio)))]',
    'md:w-(--lb-snug-width) md:min-w-0 md:flex-[0_0_auto]',
    'group-data-zoomed/lb:has-data-active:z-1'
  ),
  item: cn(
    'transition-opacity',
    'duration-(--lightbox-pull-snap-duration,500ms)',
    'ease-(--lightbox-pull-snap-easing,var(--lb-ease-out-expo))',
    'not-data-active:[--lb-neighbor-dim:max(var(--lightbox-pull-progress,0),var(--lightbox-zoom-progress,0))]',
    'not-data-active:opacity-[calc(1-var(--lightbox-pull-progress,0)*0.85)]',
    'not-data-active:[filter:opacity(calc(1-var(--lb-neighbor-dim)))_blur(calc(var(--lb-neighbor-dim)*6px))]',
    'group-data-pulling/lb:transition-none'
  )
}

export function LightboxSlides({ items, layout }: { items: LightboxItem[]; layout: SlidesLayout }) {
  const t = useTranslations('Lightbox')
  const snug = layout === 'snug' ? SNUG_CLASSES : undefined
  const slidesStyle: CSSVarStyle | undefined =
    snug && items.length > 0
      ? {
          '--lb-snug-ratio-start': aspectRatio(items[0]),
          '--lb-snug-ratio-end': aspectRatio(items[items.length - 1])
        }
      : undefined

  return (
    <Lightbox.Slides
      key={layout}
      aria-label={t('full_size_images')}
      aria-roledescription={t('carousel')}
      preload={2}
      // A server-rendered open viewer paints the linked slide. Snug cards differ in width, which the shift can't follow.
      ssrSlideShift={!snug}
      className={snug?.slides}
      style={slidesStyle}
    >
      {items.map((item, i) => (
        <Lightbox.Slide
          key={item.id}
          className={snug?.slide}
          style={snug ? snugRatioStyle(item) : undefined}
        >
          <Lightbox.Item
            index={i}
            itemId={item.id}
            caption={item.alt}
            aria-label={t('counter', { current: String(i + 1), total: String(items.length) })}
            aria-roledescription={t('slide')}
            className={snug?.item}
          >
            <Lightbox.Zoom maxZoom={4}>
              <Lightbox.Media width={item.width} height={item.height}>
                {/* `Slides` mounts only the active slide and its neighbours, so load eagerly. */}
                <SanityImage
                  width={item.width}
                  height={item.height}
                  src={item.src}
                  alt={item.alt}
                  sizes="100vw"
                  quality={90}
                  loading="eager"
                  draggable={false}
                />
              </Lightbox.Media>
            </Lightbox.Zoom>
          </Lightbox.Item>
        </Lightbox.Slide>
      ))}
    </Lightbox.Slides>
  )
}

/** The visitor's slide layout; bleed on the server, which a deep link's viewer hydrates with. */
export function useSlidesLayout() {
  return useSyncExternalStore(subscribeSlidesLayout, getSlidesLayout, getServerSlidesLayout)
}
