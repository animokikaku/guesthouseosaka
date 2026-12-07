import { galleryLink, ImageBlockGallery, MobileHeroImage } from '@/components/house/gallery-preview'
import { HouseAbout } from '@/components/house/house-about'
import { HouseAmenities } from '@/components/house/house-amenities'
import { HouseAvailability } from '@/components/house/house-availability'
import { HouseLocation } from '@/components/house/house-location'
import { HousePricing } from '@/components/house/house-pricing'
import { HouseRooms } from '@/components/house/house-rooms'
import type { House } from '@/components/house/house-section'
import { PageHeader, PageHeaderDescription, PageHeaderHeading } from '@/components/page-header'
import { PageNav, PageNavTabs, pageNavTabClass } from '@/components/page-nav'
import { useIsMobile } from '@/hooks/use-mobile'
import { buildGallerySlides } from '@/lib/gallery'
import { HOUSE_COLORS } from '@/lib/house-theme'
import type { RoomAvailability } from '@/lib/rooms'
import type { HouseIdentifier, HouseTitles } from '@/lib/types'
import { cn } from '@/lib/utils'
import { stegaClean } from '@sanity/client/stega'
import { Link } from '@tanstack/react-router'
import { useLocale } from 'use-intl'

export function HousePageContent({
  house,
  houses,
  rooms,
  roomsDataSanity
}: {
  house: House
  houses: HouseTitles
  /** Null hides the badge and the "Upcoming Vacancies" section: when D1 has nothing recent, or Site Settings turn them off. */
  rooms: RoomAvailability | null
  /** Site Settings' Room Availability field, for Presentation to open from the badge and the section. */
  roomsDataSanity: string | undefined
}) {
  const locale = useLocale()
  const { slug } = house
  const href = galleryLink(locale, slug)
  const slides = buildGallerySlides(house)
  const badge = (className: string) =>
    rooms && (
      <HouseAvailability
        house={slug}
        rooms={rooms}
        data-sanity={roomsDataSanity}
        className={className}
      />
    )

  return (
    <>
      <MobileHeroImage href={href} slides={slides} />
      <div className="bg-background relative z-10 -mt-8 rounded-t-3xl pt-8 sm:mt-0 sm:rounded-none sm:pt-0">
        <PageHeader className="pt-0 sm:pt-8">
          <PageHeaderHeading id={`${slug}-title`}>{house.title}</PageHeaderHeading>
          {/* Phones wrap some taglines to 2 lines: reserving both keeps the
              house tabs below in place when switching houses. */}
          <PageHeaderDescription className="max-sm:min-h-[2lh]">
            {house.description}
          </PageHeaderDescription>
          {badge('sm:hidden')}
          <div
            className={cn('mx-auto mt-6 h-1 w-24', HOUSE_COLORS[slug].divider)}
            aria-hidden="true"
          />
        </PageHeader>
      </div>
      <div className="container-wrapper flex-1 pb-12">
        <div className="container max-w-6xl">
          <PageNav id="tabs">
            <HousesNav houses={houses} current={slug} />
            {badge('hidden sm:inline-flex')}
          </PageNav>
          <div className="theme-container">
            <ImageBlockGallery href={href} slides={slides} />
            <article id={slug} aria-labelledby={`${slug}-title`} className="space-y-12 pt-8">
              <HouseAbout house={house} />
              {rooms && (
                <HouseRooms
                  house={slug}
                  rooms={rooms}
                  note={house.roomsNote}
                  pricesFrom={house.roomPricesFrom}
                  data-sanity={roomsDataSanity}
                />
              )}
              <HouseAmenities house={house} />
              <HouseLocation location={house.location} map={house.map} />
              <HousePricing pricing={house.pricing} />
            </article>
          </div>
        </div>
      </div>
    </>
  )
}

function HousesNav({ houses, current }: { houses: HouseTitles; current: HouseIdentifier }) {
  const locale = useLocale()
  const isMobile = useIsMobile()

  return (
    <PageNavTabs>
      {houses.map(({ slug, title }) =>
        (title ?? '') === '' ? null : (
          <Link
            key={`house-nav-${slug}`}
            to="/$locale/$house"
            params={{ locale, house: slug }}
            aria-current={slug === current ? 'page' : undefined}
            data-active={slug === current}
            className={cn(pageNavTabClass, HOUSE_COLORS[slug].activeText)}
            resetScroll={!isMobile}
          >
            {stegaClean(title)}
          </Link>
        )
      )}
    </PageNavTabs>
  )
}
