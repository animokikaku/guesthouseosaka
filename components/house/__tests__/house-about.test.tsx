import type { House } from '@/components/house/house-section'
import { render, screen } from '@testing-library/react'
import { HouseAbout } from '../house-about'

type AboutHouse = React.ComponentProps<typeof HouseAbout>['house']

const pricing: House['pricing'] = [{ _key: 'rent', label: 'Rent', content: null }]

function renderAbout(house: Partial<AboutHouse> = {}) {
  return render(
    <HouseAbout
      house={{
        _id: 'house-123',
        _type: 'house',
        slug: 'orange',
        title: 'Test House',
        about: null,
        building: {
          _type: 'houseBuilding',
          rooms: 12,
          floors: 3,
          startingPrice: 45000
        },
        pricing,
        ...house
      }}
    />
  )
}

/** One PortableText block holding a single span of text. */
function block(key: string, text: string, listItem?: 'bullet' | 'number') {
  return {
    _type: 'block' as const,
    _key: key,
    ...(listItem === undefined ? { style: 'normal' as const } : { listItem, level: 1 }),
    children: [{ _type: 'span' as const, _key: `${key}-span`, text }]
  }
}

/** The figure shown above a label, e.g. `figure(/\brooms\b/i)`. */
function figure(label: RegExp) {
  return screen.getByText(label).previousElementSibling?.textContent
}

describe('HouseAbout', () => {
  it('introduces the house by name above its building summary', () => {
    renderAbout()

    expect(screen.getByRole('heading', { level: 2, name: /\bTest House\b/ })).toBeInTheDocument()
    expect(figure(/\brooms\b/i)).toBe('12')
    expect(figure(/\bfloors\b/i)).toBe('3')
    expect(figure(/\brent\b/i)).toBe('¥45,000')
  })

  it('keeps the heading when the title is missing', () => {
    renderAbout({ title: null })

    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument()
  })

  it('links the starting rent to the pricing section', () => {
    renderAbout()

    expect(screen.getByRole('link')).toHaveAttribute('href', '/en/orange#pricing')
    expect(screen.getByRole('link')).toHaveTextContent(/\brent\b/i)
  })

  it.each([null, []])('does not link to a pricing section the page leaves out (%j)', (rows) => {
    renderAbout({ pricing: rows })

    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(figure(/\brent\b/i)).toBe('¥45,000')
  })

  it('shows zero for a building not filled in', () => {
    renderAbout({ building: null })

    expect(figure(/\brooms\b/i)).toBe('0')
    expect(figure(/\bfloors\b/i)).toBe('0')
    expect(figure(/\brent\b/i)).toBe('¥0')
  })

  it('tags each figure for visual editing', () => {
    renderAbout()

    expect(screen.getByText(/\brooms\b/i).parentElement?.getAttribute('data-sanity')).toContain(
      'building.rooms'
    )
  })

  it('renders no body copy when about is null', () => {
    const { container } = renderAbout({ about: null })

    expect(container.querySelectorAll('section p')).toHaveLength(0)
  })

  it.each([
    ['paragraphs', undefined],
    ['bullet list items', 'bullet' as const],
    ['numbered list items', 'number' as const]
  ])('renders %s from PortableText', (_name, listItem) => {
    renderAbout({
      about: [block('first', 'First entry.', listItem), block('second', 'Second entry.', listItem)]
    })

    expect(screen.getByText('First entry.')).toBeInTheDocument()
    expect(screen.getByText('Second entry.')).toBeInTheDocument()
  })
})
