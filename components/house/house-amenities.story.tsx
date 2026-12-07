import { HouseAmenities } from '@/components/house/house-amenities'
import type { House } from '@/components/house/house-section'
import messages from '@/messages/en.json'
import { IntlProvider } from 'use-intl'

type Amenity = NonNullable<House['featuredAmenities']>[number]

const featuredAmenities = Array.from({ length: 10 }, (_, index): Amenity => ({
  _key: `featured-${index}`,
  label: `Amenity ${index + 1}`,
  icon: index % 2 === 0 ? 'wifi' : 'bed',
  note: index === 0 ? 'shared' : null
}))

const amenityCategories: House['amenityCategories'] = [
  {
    _key: 'internet',
    category: { _id: 'internet', label: 'Internet', icon: null },
    items: [
      featuredAmenities[0],
      { _key: 'router', label: 'Router', icon: 'router', note: 'shared' }
    ]
  },
  {
    _key: 'bedroom',
    category: { _id: 'bedroom', label: 'Bedroom', icon: null },
    items: [
      featuredAmenities[1],
      { _key: 'linen', label: 'Bed linen', icon: 'bed', note: 'private' }
    ]
  }
]

export function Populated() {
  return (
    <IntlProvider locale="en" messages={messages}>
      <main className="mx-auto max-w-3xl p-6">
        <HouseAmenities
          house={{
            _id: 'house-story',
            _type: 'house',
            amenityCategories,
            featuredAmenities
          }}
        />
      </main>
    </IntlProvider>
  )
}
