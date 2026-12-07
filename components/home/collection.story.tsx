import { DataToggle, useDataset } from '@/playwright/gallery/data-toggle'
import french from '@/messages/fr.json'
import { Collection } from '@/components/home/collection'
import type { RoomsByHouse } from '@/lib/rooms'
import messages from '@/messages/en.json'
import type { HomePageQueryResult } from '@/sanity.types'
import { IntlProvider } from 'use-intl'

type House = NonNullable<HomePageQueryResult['houses']>[number]

const houses = (
  [
    ['orange', 'Orange House', 'Relaxed spacious Japanese-style lounge'],
    ['apple', 'Apple House', 'Well-appointed private rooms and a luxe lounge'],
    ['lemon', 'Lemon House', 'Share house 8 minutes from Namba Station']
  ] as const
).map(([slug, title, description], index): House => ({
  _id: slug,
  slug,
  title,
  description,
  image: {
    asset: {
      _ref: `image-${String(index + 1).repeat(24)}-1200x800-jpg`,
      _type: 'reference'
    },
    hotspot: null,
    crop: null,
    alt: title,
    blurHash: null
  }
}))

const rooms: RoomsByHouse = {
  orange: {
    today: '2026-11-22',
    available: [{ roomNumber: '103', availableFrom: null, price: 53000 }],
    upcoming: [{ roomNumber: '208', availableFrom: '2026-12-08', price: 58000 }]
  },
  apple: {
    today: '2026-11-22',
    available: [],
    upcoming: [{ roomNumber: '402', availableFrom: '2027-03-15', price: 63000 }]
  },
  lemon: { today: '2026-11-22', available: [], upcoming: [] }
}

/** The home page's houses, each with its availability beside its title. */
export function WithRooms() {
  return (
    <IntlProvider locale="en" messages={messages}>
      <main className="mx-auto max-w-5xl p-6">
        <Collection houses={houses} rooms={rooms} />
      </main>
    </IntlProvider>
  )
}

/*
 * The worst realistic houses, behind a toggle (`?data=`). Sanity sets no
 * length on a house's title or description (studio/schemaTypes/documents/house.ts),
 * so: a long translated title, a description an editor pasted in full, a
 * house with no title or image yet, and the longest badge (French, plural).
 */
const DATASETS = ['Demo', 'Worst case', 'One'] as const

const worstHouses: House[] = [
  {
    ...houses[0],
    title: 'Maison Orange — résidence partagée de Tamatsukuri',
    description:
      'Un grand salon de style japonais, une cuisine équipée ouverte à tous, des chambres privées meublées, le Wi-Fi par fibre optique et une laverie gratuite, à huit minutes à pied de la gare de Tamatsukuri sur la ligne circulaire JR Osaka.'
  },
  {
    ...houses[1],
    title: null,
    description: null,
    image: { ...houses[1].image, asset: null }
  },
  { ...houses[2], title: 'Lemon', description: 'Namba.' }
]

const worstRooms: RoomsByHouse = {
  orange: {
    today: '2026-11-22',
    available: [],
    upcoming: Array.from({ length: 12 }, (_, i) => ({
      roomNumber: String(201 + i),
      availableFrom: '2026-12-08',
      price: 58000
    }))
  },
  apple: {
    today: '2026-11-22',
    available: [{ roomNumber: '1', availableFrom: null, price: null }],
    upcoming: []
  },
  lemon: null
}

export function WorstCase() {
  const dataset = useDataset(DATASETS)
  return (
    <IntlProvider
      locale={dataset === 'Demo' ? 'en' : 'fr'}
      // The French catalog has the English one's shape (see docs/i18n.md).
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      messages={dataset === 'Demo' ? messages : (french as unknown as typeof messages)}
    >
      <main className="mx-auto max-w-5xl p-6">
        <Collection
          houses={{ Demo: houses, One: [houses[0]], 'Worst case': worstHouses }[dataset]}
          rooms={dataset === 'Worst case' ? worstRooms : rooms}
        />
      </main>
      <DataToggle states={DATASETS} />
    </IntlProvider>
  )
}
