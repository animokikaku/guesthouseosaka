import type { House } from '@/components/house/house-section'
import { render, screen, fireEvent } from '@testing-library/react'
import { HouseAmenities } from '../house-amenities'

type Amenity = NonNullable<House['featuredAmenities']>[number]
type Category = NonNullable<House['amenityCategories']>[number]

// The component takes the shape the GROQ query produces, so these build it directly.
function amenity(label: string, icon = 'wifi', note: Amenity['note'] = null): Amenity {
  return { _key: label, label, icon, note }
}

function category(label: string, items: Amenity[]): Category {
  return { _key: label, category: { _id: label, label, icon: null }, items }
}

function numberedAmenities(count: number) {
  return Array.from({ length: count }, (_, index) => amenity(`Amenity ${index}`))
}

function renderAmenities(
  featuredAmenities: Amenity[],
  amenityCategories: Category[] = [category('Room', featuredAmenities)]
) {
  return render(
    <HouseAmenities
      house={{
        _id: 'house-test',
        _type: 'house',
        amenityCategories,
        featuredAmenities
      }}
    />
  )
}

describe('HouseAmenities', () => {
  describe('featured amenities display', () => {
    it('renders every featured amenity the query provides', () => {
      // The GROQ query caps the featured list at 10, and the category it comes
      // from stays larger, so this also pins that the grid ignores the categories.
      renderAmenities(numberedAmenities(10), [category('Room', numberedAmenities(15))])

      expect(screen.getAllByText(/Amenity \d+/)).toHaveLength(10)
    })

    it('displays only the featured amenities provided via prop', () => {
      const featured = [amenity('Featured 1'), amenity('Featured 2', 'utensils')]

      renderAmenities(featured, [
        category('Room', [featured[0], amenity('Not Featured', 'bed'), featured[1]])
      ])

      expect(screen.getByText('Featured 1')).toBeInTheDocument()
      expect(screen.getByText('Featured 2')).toBeInTheDocument()
      expect(screen.queryByText('Not Featured')).not.toBeInTheDocument()
    })
  })

  it('offers every amenity across categories behind a show-all button', () => {
    renderAmenities(numberedAmenities(10), [
      category('Room', numberedAmenities(15)),
      category('Kitchen', numberedAmenities(10))
    ])

    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument()
    expect(screen.getByRole('button')).toHaveTextContent(/\b25\b/)
  })

  it('renders a translated badge for each amenity note', () => {
    renderAmenities([
      amenity('Wifi', 'wifi', 'shared'),
      amenity('Bath', 'bath', 'private'),
      amenity('Laundry', 'shirt', 'coin'),
      amenity('Kitchen', 'utensils')
    ])

    expect(screen.getByText('Wifi').nextSibling).toHaveTextContent(/\bshared\b/i)
    expect(screen.getByText('Bath').nextSibling).toHaveTextContent(/\bprivate\b/i)
    expect(screen.getByText('Laundry').nextSibling).toHaveTextContent(/\bcoin\b/i)
    expect(screen.getByText('Kitchen').nextSibling).toBeNull()
  })

  it('renders the icon named by each amenity', () => {
    const { container } = renderAmenities([amenity('Wifi', 'wifi'), amenity('Bed', 'bed')])

    expect(container.querySelector('svg.lucide-wifi')).toBeInTheDocument()
    expect(container.querySelector('svg.lucide-bed')).toBeInTheDocument()
  })

  it('keeps the section but drops the dialog when there is nothing to show', () => {
    renderAmenities([], [])

    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('lists the categories in order inside the dialog', () => {
    renderAmenities(
      [amenity('Wifi'), amenity('Router', 'router'), amenity('Bed', 'bed')],
      [
        category('Internet', [amenity('Wifi'), amenity('Router', 'router')]),
        category('Bedroom', [amenity('Bed', 'bed')]),
        category('Kitchen', [amenity('Kitchen', 'utensils')])
      ]
    )

    fireEvent.click(screen.getByRole('button'))

    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
    ).toEqual(['Internet', 'Bedroom', 'Kitchen'])
  })
})
