import type { House } from '@/components/house/house-section'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { HouseLocation } from '../house-location'

type Location = NonNullable<House['location']>
type Map = NonNullable<House['map']>

// Google Maps can't run in jsdom; the stub shows where the map was asked to center.
vi.mock('@/components/house/house-map', () => ({
  default: function HouseMapStub({ center }: { center: google.maps.LatLngLiteral }) {
    return <figure aria-label={`Map at ${center.lat},${center.lng}`} />
  }
}))

function block(
  key: string,
  text: string,
  format: { style?: 'h3'; listItem?: 'bullet' | 'number' } = {}
): NonNullable<Location['details']>[number] {
  const { style = 'normal', listItem } = format
  return {
    _type: 'block',
    _key: key,
    style,
    ...(listItem === undefined ? {} : { listItem, level: 1 }),
    children: [{ _type: 'span', _key: `${key}-text`, text, marks: [] }],
    markDefs: []
  }
}

// Shaped like an editor writes it: a section heading, a list of nearby places
// and numbered directions.
const location: Location = {
  highlight: 'Five minutes from Tsuruhashi station',
  details: [
    block('nearby', 'Nearby', { style: 'h3' }),
    block('shop', 'Supermarket across the street', { listItem: 'bullet' }),
    block('laundry', 'Coin laundry', { listItem: 'bullet' }),
    block('directions', 'From the station', { style: 'h3' }),
    block('exit', 'Take exit 7', { listItem: 'number' }),
    block('turn', 'Turn left at the bakery', { listItem: 'number' })
  ]
}

const map: Map = {
  coordinates: { _type: 'geopoint', lat: 34.6655, lng: 135.5306 },
  placeId: 'ChIJA9KNRIL-AGARZtCjpPbTMCs',
  placeImage: {
    asset: null,
    hotspot: null,
    crop: null,
    alt: null,
    blurHash: null
  },
  googleMapsUrl: 'https://maps.app.goo.gl/example',
  address: {
    _type: 'address',
    streetAddress: '1-2-3 Tsuruhashi',
    locality: 'Osaka',
    postalCode: '544-0031',
    country: 'JP'
  }
}

describe('HouseLocation', () => {
  it('shows the highlight and a map centered on the house', async () => {
    render(<HouseLocation location={location} map={map} />)

    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument()
    expect(screen.getByText('Five minutes from Tsuruhashi station')).toBeInTheDocument()
    // The map is code-split, so it appears once its chunk loads.
    expect(
      await screen.findByRole('figure', { name: 'Map at 34.6655,135.5306' })
    ).toBeInTheDocument()
  })

  it('opens the neighborhood details on request', () => {
    render(<HouseLocation location={location} map={map} />)

    fireEvent.click(screen.getByRole('button'))

    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Nearby',
      'From the station'
    ])
    const [nearby, directions] = dialog.getAllByRole('list')
    expect(
      within(nearby)
        .getAllByRole('listitem')
        .map((li) => li.textContent)
    ).toEqual(['Supermarket across the street', 'Coin laundry'])
    expect(directions.tagName).toBe('OL')
    expect(within(directions).getAllByRole('listitem')).toHaveLength(2)
  })

  it.each([
    ['no map', null],
    ['no latitude', { ...map, coordinates: { _type: 'geopoint' as const, lng: 135.5306 } }],
    ['no longitude', { ...map, coordinates: { _type: 'geopoint' as const, lat: 34.6655 } }]
  ])('keeps the section without a map for %s', (_name, noMap) => {
    render(<HouseLocation location={location} map={noMap} />)

    expect(screen.getByText('Five minutes from Tsuruhashi station')).toBeInTheDocument()
    expect(screen.queryByRole('figure')).not.toBeInTheDocument()
  })

  it('offers no details button when there are none', () => {
    render(<HouseLocation location={{ ...location, details: null }} map={map} />)

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
