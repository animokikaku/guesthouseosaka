import { DataToggle, useDataset } from '@/playwright/gallery/data-toggle'
import { HouseRooms } from '@/components/house/house-rooms'
import { formats, timeZone } from '@/i18n/formats'
import type { RoomAvailability } from '@/lib/rooms'
import messages from '@/messages/en.json'
import french from '@/messages/fr.json'
import { IntlProvider } from 'use-intl'

const rooms: RoomAvailability = {
  today: '2026-11-22',
  available: [{ roomNumber: '103', availableFrom: null, price: 53000 }],
  upcoming: [
    { roomNumber: '208', availableFrom: '2026-12-08', price: 58000 },
    { roomNumber: '209', availableFrom: '2026-12-08', price: 58000 },
    { roomNumber: '309', availableFrom: '2027-02-01', price: null },
    { roomNumber: '204', availableFrom: null, price: 56000 }
  ]
}

const catalogs = {
  en: messages,
  // The French catalog has the English one's shape (see docs/i18n.md), which its plain strings don't tell the types.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  fr: french as unknown as typeof messages
}

/** Inside Orange House's theme, as on its page. */
function Page({ children, locale = 'en' }: { children: React.ReactNode; locale?: 'en' | 'fr' }) {
  return (
    <IntlProvider locale={locale} messages={catalogs[locale]} formats={formats} timeZone={timeZone}>
      <div className="theme-orange">
        <main className="theme-container mx-auto max-w-3xl p-6">{children}</main>
      </div>
    </IntlProvider>
  )
}

export function WithRooms() {
  return (
    <Page>
      <HouseRooms
        house="orange"
        rooms={rooms}
        note="Rent + management and common fees"
        pricesFrom={false}
      />
    </Page>
  )
}

/** In French, whose "Available now" and prices are the longest, as starting prices. */
export function French() {
  return (
    <Page locale="fr">
      <HouseRooms house="orange" rooms={rooms} note={null} pricesFrom />
    </Page>
  )
}

export function FullyBooked() {
  return (
    <Page>
      <HouseRooms
        house="orange"
        rooms={{ today: '2026-11-22', available: [], upcoming: [] }}
        note={null}
        pricesFrom={false}
      />
    </Page>
  )
}

/*
 * The worst realistic rooms, behind a toggle (`?data=`): room numbers as long
 * as the sync accepts (`/^[\dA-Za-z-]{1,10}$/` in lib/rooms-sync/parse.ts), a
 * price at the sync's ceiling, dates in another year, and a house's worth of
 * rooms, in French with starting prices.
 */
const DATASETS = ['Demo', 'Worst case', 'Empty', 'One', 'Many'] as const

const worstRooms: RoomAvailability = {
  today: '2026-12-30',
  available: [
    { roomNumber: '1F-Annex-2', availableFrom: null, price: 128000 },
    { roomNumber: '7', availableFrom: null, price: null },
    { roomNumber: 'B1-203', availableFrom: null, price: 1030000 }
  ],
  upcoming: [
    { roomNumber: '208', availableFrom: '2027-01-02', price: 58000 },
    { roomNumber: 'West-1203', availableFrom: '2027-12-31', price: 99000 },
    { roomNumber: '309', availableFrom: null, price: null }
  ]
}

const manyRooms: RoomAvailability = {
  today: '2026-11-22',
  available: Array.from({ length: 12 }, (_, i) => ({
    roomNumber: String(101 + i),
    availableFrom: null,
    price: 53000 + i * 1000
  })),
  upcoming: Array.from({ length: 30 }, (_, i) => ({
    roomNumber: String(201 + i),
    availableFrom: `2027-0${1 + (i % 9)}-15`,
    price: 58000
  }))
}

const datasets: Record<(typeof DATASETS)[number], RoomAvailability> = {
  Demo: rooms,
  'Worst case': worstRooms,
  Empty: { today: '2026-11-22', available: [], upcoming: [] },
  One: { today: '2026-11-22', available: [], upcoming: [rooms.upcoming[0]] },
  Many: manyRooms
}

export function WorstCase() {
  const dataset = useDataset(DATASETS)
  const worst = dataset !== 'Demo'
  return (
    <>
      <Page locale={worst ? 'fr' : 'en'}>
        <HouseRooms
          house="orange"
          rooms={datasets[dataset]}
          pricesFrom={worst}
          note={
            worst
              ? 'Loyer + frais de gestion et charges communes (eau, électricité, gaz, internet Wi-Fi et produits de première nécessité inclus)'
              : 'Rent + management and common fees'
          }
        />
      </Page>
      <DataToggle states={DATASETS} />
    </>
  )
}
