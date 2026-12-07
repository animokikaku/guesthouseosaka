import { HouseSection } from '@/components/house/house-section'
import { buttonVariants } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from '@/components/ui/empty'
import { Item, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item'
import { hasRooms, roomKey, type ListedRoom, type RoomAvailability } from '@/lib/rooms'
import type { HouseIdentifier } from '@/lib/types'
import { Link } from '@tanstack/react-router'
import { CalendarClockIcon, CalendarIcon, CircleCheckIcon, DoorClosedIcon } from 'lucide-react'
import { useFormatter, useLocale, useTranslations } from 'use-intl'

/**
 * A room's monthly price as the site writes it: "¥58,000", or as a starting
 * price ("from ¥63,000") in a house whose prices depend on the contract.
 */
export function useRoomPrice() {
  const t = useTranslations('HouseRooms')
  const formatter = useFormatter()
  return (price: number, from = false) => {
    const amount = formatter.number(price, 'currency')
    return from ? t('price_from', { price: amount }) : amount
  }
}

/** A room's date (`YYYY-MM-DD`, in Japan) as "Dec 8", with the year only when it isn't `today`'s. */
export function formatRoomDate(
  formatter: ReturnType<typeof useFormatter>,
  date: string,
  today: string
) {
  return formatter.dateTime(new Date(`${date}T00:00:00+09:00`), {
    month: 'short',
    day: 'numeric',
    year: date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric'
  })
}

/**
 * The house's "Upcoming Vacancies" section (see docs/rooms.md): rooms free now,
 * then the rest by date, each a link to ask to move into it. A fully booked
 * house says so, with a link to the general inquiry form for the house.
 */
export function HouseRooms({
  house,
  rooms,
  note,
  pricesFrom,
  'data-sanity': dataSanity
}: {
  house: HouseIdentifier
  rooms: RoomAvailability
  /** What the prices include, required in the Studio but possibly unpublished. */
  note: string | null
  /** Whether the prices are starting prices, as the house's depend on the contract. */
  pricesFrom: boolean
  'data-sanity'?: string
}) {
  const t = useTranslations('HouseRooms')
  const locale = useLocale()
  const listed = [
    ...rooms.available.map((room) => ({ room, free: true })),
    ...rooms.upcoming.map((room) => ({ room, free: false }))
  ]

  return (
    <HouseSection
      id="availability"
      title={t('heading')}
      data-sanity={dataSanity}
      className="scroll-mt-24"
    >
      {hasRooms(rooms) ? (
        <div className="space-y-6">
          {note !== null && note !== '' && (
            <p className="text-foreground text-base leading-relaxed">{note}</p>
          )}
          {/* As many across as fit; the narrowest fits French's "Chambre 208 dès 58 000 JPY" on one line. */}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2">
            {listed.map(({ room, free }) => (
              <RoomItem
                key={room.roomNumber}
                house={house}
                room={room}
                pricesFrom={pricesFrom}
                when={roomWhen(free, room.availableFrom)}
                today={rooms.today}
              />
            ))}
          </ul>
        </div>
      ) : (
        <Empty className="border border-dashed p-8 sm:p-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <DoorClosedIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{t('fully_booked')}</EmptyTitle>
            <EmptyDescription>{t('fully_booked_description')}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link
              to="/$locale/contact/$slug"
              params={{ locale, slug: 'other' }}
              search={{ house }}
              hash="tabs"
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('contact')}
            </Link>
          </EmptyContent>
        </Empty>
      )}
    </HouseSection>
  )
}

type When = { kind: 'now' } | { kind: 'date'; date: string } | { kind: 'unknown' }

function roomWhen(free: boolean, date: string | null): When {
  if (free) return { kind: 'now' }
  return date === null ? { kind: 'unknown' } : { kind: 'date', date }
}

/** A room as a link to the move-in form with it chosen: its name and price, then when it's free. */
function RoomItem({
  house,
  room,
  pricesFrom,
  when,
  today
}: {
  house: HouseIdentifier
  room: ListedRoom
  pricesFrom: boolean
  when: When
  today: string
}) {
  const t = useTranslations('HouseRooms')
  const roomPrice = useRoomPrice()
  const locale = useLocale()

  return (
    <li>
      <Item
        variant="outline"
        size="sm"
        className="h-full"
        render={
          <Link
            to="/$locale/contact/$slug"
            params={{ locale, slug: 'move-in' }}
            search={{ room: roomKey(house, room.roomNumber) }}
            hash="tabs"
          />
        }
      >
        <ItemContent>
          {/* The price wraps under the name when both don't fit. */}
          <ItemTitle className="flex-wrap gap-x-2 gap-y-0.5">
            <span className="whitespace-nowrap">{t('room', { number: room.roomNumber })}</span>
            {room.price !== null && (
              <span
                data-slot="room-price"
                className="text-muted-foreground font-normal whitespace-nowrap tabular-nums"
              >
                {roomPrice(room.price, pricesFrom)}
              </span>
            )}
          </ItemTitle>
          <ItemDescription>
            <RoomDate when={when} today={today} />
          </ItemDescription>
        </ItemContent>
      </Item>
    </li>
  )
}

// On one line, the icon keeping its size beside it.
const ROW = 'inline-flex items-center gap-1.5 whitespace-nowrap [&>svg]:size-3.5 [&>svg]:shrink-0'

/** When a room is free, after an icon; only a room free now is in full ink. */
function RoomDate({ when, today }: { when: When; today: string }) {
  const t = useTranslations('HouseRooms')
  const formatter = useFormatter()

  switch (when.kind) {
    case 'now':
      return (
        <span className={`${ROW} text-foreground`}>
          <CircleCheckIcon className="text-primary" aria-hidden="true" />
          {t('now')}
        </span>
      )
    case 'unknown':
      return (
        <span className={ROW}>
          <CalendarClockIcon aria-hidden="true" />
          {t('date_unknown')}
        </span>
      )
    case 'date': {
      const formatted = formatRoomDate(formatter, when.date, today)
      return (
        <time dateTime={when.date} className={ROW}>
          <CalendarIcon aria-hidden="true" />
          <span aria-hidden="true">{formatted}</span>
          <span className="sr-only">{t('available_from', { date: formatted })}</span>
        </time>
      )
    }
  }
}
