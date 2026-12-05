import { HouseAvailability } from '@/components/house/house-availability'
import { SanityImage } from '@/components/sanity-image'
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemHeader,
  ItemTitle
} from '@/components/ui/item'
import { assets } from '@/lib/assets'
import { cn } from '@/lib/utils'
import { HOUSE_COLORS } from '@/lib/house-theme'
import { toGalleryImageProps } from '@/lib/gallery-image'
import type { RoomsByHouse } from '@/lib/rooms'
import type { HomePageQueryResult } from '@/sanity.types'
import { stegaClean } from '@sanity/client/stega'
import { Link } from '@tanstack/react-router'
import { useLocale } from 'use-intl'
import { Image } from '@/components/image'

type House = NonNullable<HomePageQueryResult['houses']>[number]

type CollectionProps = {
  houses: House[]
  /** Null hides every house's badge: when Site Settings turn room availability off. */
  rooms: RoomsByHouse | null
  /** Site Settings' Room Availability field, for Presentation to open from a badge. */
  roomsDataSanity?: string
  className?: string
}

export function Collection({ houses, rooms, roomsDataSanity, className }: CollectionProps) {
  const locale = useLocale()

  return (
    <ItemGroup className={cn('grid gap-8 md:grid-cols-3', className)}>
      {houses.map((house) => {
        // A house whose rooms aren't known has no badge (see `getRoomAvailability`).
        const houseRooms = rooms?.[house.slug]
        return (
          <Item
            key={house._id}
            variant="default"
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
            role="listitem"
            className="h-full flex-col items-start p-0"
          >
            <Link
              aria-label={house.title ? stegaClean(house.title) : house.slug}
              to="/$locale/$house"
              params={{ locale, house: house.slug }}
              className="group ring-offset-background focus-visible:ring-ring/50 block w-full rounded-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              <ItemHeader className="relative overflow-hidden rounded-sm">
                <CollectionImage image={house.image} />
                <div
                  className={cn(
                    'pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-300 pointer-fine:group-hover:opacity-100 group-focus-visible:opacity-100',
                    HOUSE_COLORS[house.slug].accent
                  )}
                >
                  {/* Lazy, not eager: the overlay is opacity-0 until hover, and
                    the collection sits a full viewport below the hero — so
                    eager loading cost three requests during the initial load
                    for art nobody had asked to see. the browser starts these as
                    the section scrolls into view, well ahead of any hover. */}
                  <Image
                    {...assets[house.slug].icon}
                    className="size-12 object-contain opacity-90 drop-shadow-lg"
                  />
                </div>
              </ItemHeader>
            </Link>
            <ItemContent className="w-full">
              {/*
               * The badge follows the title on its line where a card has the
               * width for it: one card across (a phone too narrow for both puts
               * the badge under), and three across at their widest. Between the
               * two, three narrow cards across, it goes under the title in every
               * card, rather than only in those where it doesn't fit.
               */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 md:flex-col md:items-start xl:flex-row xl:items-center">
                <ItemTitle className="text-lg">{house.title}</ItemTitle>
                {houseRooms && (
                  <HouseAvailability
                    house={house.slug}
                    rooms={houseRooms}
                    data-sanity={roomsDataSanity}
                  />
                )}
              </div>
              <ItemDescription className="text-start">{house.description}</ItemDescription>
            </ItemContent>
          </Item>
        )
      })}
    </ItemGroup>
  )
}

type CollectionImageProps = {
  image: House['image']
}

function CollectionImage({ image }: CollectionImageProps) {
  const wide = toGalleryImageProps(image, { width: 800, height: 400 })
  const square = toGalleryImageProps(image, { width: 800, height: 800 })
  // A house without its photo yet (a draft) keeps the photo's space, so the cards' rows stay aligned.
  if (!wide || !square) return <div className="bg-muted aspect-2/1 w-full md:aspect-square" />

  // Card widths in the home page's collection grid: the nested
  // container-wrapper/container padding (32px a side, 48px from lg) and the
  // md:grid-cols-3 gap-8 columns, capped by max-w-7xl. Keep in sync with
  // app/routes/$locale/index.tsx and PageHeader.
  return (
    <>
      <SanityImage
        {...wide}
        sizes="calc(100vw - 64px)"
        className="block aspect-2/1 w-full object-cover md:hidden"
      />
      <SanityImage
        {...square}
        sizes="(min-width: 1280px) 373px, (min-width: 1024px) calc(33.33vw - 53px), calc(33.33vw - 43px)"
        className="ease-out-ui hidden aspect-square w-full object-cover transition-transform duration-300 group-focus-visible:scale-[1.02] md:block pointer-fine:group-hover:scale-[1.02]"
      />
    </>
  )
}
