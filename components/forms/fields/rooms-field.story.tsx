import { useAppForm } from '@/components/forms/app-form'
import type { RoomGroup } from '@/components/forms/fields/rooms-field'
import { formats, timeZone } from '@/i18n/formats'
import { toRoomOptions, type RoomsByHouse } from '@/lib/rooms'
import messages from '@/messages/en.json'
import french from '@/messages/fr.json'
import { DataToggle, useDataset } from '@/playwright/gallery/data-toggle'
import { IntlProvider } from 'use-intl'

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
  lemon: null
}

const titles = { orange: 'Orange House', apple: 'Apple House' } as const

/** The field as the move-in form shows it with Orange House and Apple House selected, Room 208 chosen. */
export function TwoHouses() {
  const form = useAppForm({ defaultValues: { rooms: ['orange-208'] } })
  const groups = toRoomOptions(rooms, ['orange', 'apple']).map((group) => ({
    ...group,
    title: titles[group.house === 'apple' ? 'apple' : 'orange'],
    // Apple House's prices depend on the contract.
    pricesFrom: group.house === 'apple'
  }))

  return (
    <IntlProvider locale="en" messages={messages} formats={formats} timeZone={timeZone}>
      <main className="mx-auto max-w-2xl p-6">
        <form.Field name="rooms" children={(field) => <field.RoomsField groups={groups} />} />
      </main>
    </IntlProvider>
  )
}

/*
 * The move-in form's rooms, demo and worst case behind a toggle (`?data=`):
 * room numbers as long as the sync accepts (`/^[\dA-Za-z-]{1,10}$/` in
 * lib/rooms-sync/parse.ts), a price at its ceiling, French starting prices,
 * and a house's worth of rooms. Open it at phone width for the sheet.
 */
const DATASETS = ['Demo', 'Worst case', 'Many'] as const

const demoRooms: RoomsByHouse = {
  orange: {
    today: '2026-11-22',
    available: [{ roomNumber: '103', availableFrom: null, price: 53000 }],
    upcoming: [{ roomNumber: '208', availableFrom: '2026-12-08', price: 58000 }]
  },
  apple: {
    today: '2026-11-22',
    available: [],
    upcoming: [{ roomNumber: '402', availableFrom: null, price: 63000 }]
  },
  lemon: null
}

const worst: RoomsByHouse = {
  orange: {
    today: '2026-12-30',
    available: [
      { roomNumber: '1F-Annex-2', availableFrom: null, price: 128000 },
      { roomNumber: 'B1-203', availableFrom: null, price: 1030000 }
    ],
    upcoming: [
      { roomNumber: 'West-1203', availableFrom: '2027-12-31', price: 99000 },
      { roomNumber: '7', availableFrom: null, price: null }
    ]
  },
  apple: null,
  lemon: {
    today: '2026-12-30',
    available: [],
    upcoming: [{ roomNumber: '208', availableFrom: '2027-01-02', price: 58000 }]
  }
}

const many: RoomsByHouse = {
  orange: {
    today: '2026-11-22',
    available: Array.from({ length: 10 }, (_, i) => ({
      roomNumber: String(101 + i),
      availableFrom: null,
      price: 53000
    })),
    upcoming: Array.from({ length: 20 }, (_, i) => ({
      roomNumber: String(201 + i),
      availableFrom: '2027-03-15',
      price: 58000
    }))
  },
  apple: demoRooms.apple,
  lemon: null
}

const englishTitles = { orange: 'Orange House', apple: 'Apple House', lemon: 'Lemon House' }
const frenchTitles = { orange: 'Maison Orange', apple: 'Maison Pomme', lemon: 'Maison Citron' }

function toGroups(byHouse: RoomsByHouse, inFrench: boolean): RoomGroup[] {
  return toRoomOptions(byHouse, ['orange', 'apple', 'lemon']).map((group) => ({
    ...group,
    title: (inFrench ? frenchTitles : englishTitles)[group.house],
    pricesFrom: inFrench
  }))
}

export function WorstCase() {
  const dataset = useDataset(DATASETS)
  const form = useAppForm({ defaultValues: { rooms: [] as string[] } })
  const isFrench = dataset !== 'Demo'
  const dataRooms = { Demo: demoRooms, 'Worst case': worst, Many: many }[dataset]
  return (
    <IntlProvider
      locale={isFrench ? 'fr' : 'en'}
      // The French catalog has the English one's shape (see docs/i18n.md).
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      messages={isFrench ? (french as unknown as typeof messages) : messages}
      formats={formats}
      timeZone={timeZone}
    >
      <main className="mx-auto max-w-md p-6">
        <form.Field name="rooms">
          {(field) => <field.RoomsField groups={toGroups(dataRooms, isFrench)} />}
        </form.Field>
      </main>
      <DataToggle states={DATASETS} />
    </IntlProvider>
  )
}
