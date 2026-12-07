import { HouseSection, houseListItems, type House } from '@/components/house/house-section'
import { Button } from '@/components/ui/button'
import { ResponsiveModal } from '@/components/ui/responsive-modal'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { useHasBeenNearViewport } from '@/hooks/use-has-been-near-viewport'
import { PortableText, type PortableTextComponents } from '@portabletext/react'
import { lazy, Suspense } from 'react'
import { useTranslations } from 'use-intl'

// Only requested once the map nears the viewport, so it never renders on the server.
const HouseMap = lazy(() => import('@/components/house/house-map'))

const components: PortableTextComponents = {
  block: {
    h3: ({ children }) => (
      <h3 className="text-foreground mt-6 mb-3 text-lg font-semibold first:mt-0">{children}</h3>
    ),
    normal: ({ children }) => <p className="text-foreground mb-3 last:mb-0">{children}</p>
  },
  list: {
    bullet: ({ children }) => <ul className="space-y-2">{children}</ul>,
    number: ({ children }) => (
      <ol className="text-foreground list-decimal space-y-2 pl-5">{children}</ol>
    )
  },
  listItem: houseListItems
}

export function HouseLocation({ location, map }: Pick<House, 'location' | 'map'>) {
  const t = useTranslations('HouseLocation')
  // Start loading 400px early to give Google Maps (~1.5MB) time to arrive.
  const [ref, isNearViewport] = useHasBeenNearViewport<HTMLDivElement>('400px')
  const { lat, lng } = map?.coordinates ?? {}

  return (
    <HouseSection id="location" title={t('heading')}>
      <div className="space-y-6">
        <p className="text-foreground text-base leading-relaxed">{location?.highlight}</p>
        {map && lat !== undefined && lng !== undefined && (
          <div ref={ref}>
            {isNearViewport ? (
              <Suspense fallback={<HouseMapSkeleton />}>
                {/* The house route stays mounted between houses, and the map only
                    reads its center on mount: remount it for each house. */}
                <HouseMap key={map.placeId} map={map} center={{ lat, lng }} />
              </Suspense>
            ) : (
              <HouseMapSkeleton />
            )}
          </div>
        )}
        {location?.details && (
          <ResponsiveModal
            title={t('heading')}
            trigger={<Button variant="outline">{t('modal_trigger')}</Button>}
          >
            {/* Plain block flow so a heading's top margin collapses with the
                paragraph above it, keeping sections apart and headings near their content */}
            <div>
              <PortableText value={location.details} components={components} />
            </div>
          </ResponsiveModal>
        )}
      </div>
    </HouseSection>
  )
}

/** Holds `HouseMap`'s place while it loads; keep the two layouts in step. */
function HouseMapSkeleton() {
  const t = useTranslations('HouseLocation')

  return (
    <div
      aria-busy="true"
      className="md:border-border flex min-h-120 flex-col gap-6 overflow-hidden md:flex-row md:gap-0 md:rounded-lg md:border"
    >
      {/* `output` (implicit role=status) only accepts phrasing content, so it
          wraps the text rather than the decorative boxes. */}
      <output className="sr-only">{t('loading_map')}</output>
      <div className="border-border flex min-h-120 flex-col overflow-hidden rounded-lg border bg-white md:w-1/3 md:shrink-0 md:rounded-none md:border-0 md:border-r dark:bg-[#131314]">
        <Skeleton className="h-1/2 w-full rounded-none" />
        <Separator />
        <div className="flex flex-1 flex-col gap-3 p-4 md:p-6">
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
      </div>
      <div className="md:w-2/3">
        <Skeleton className="border-border h-100 w-full rounded-lg border md:h-full md:rounded-none md:border-0" />
      </div>
    </div>
  )
}
