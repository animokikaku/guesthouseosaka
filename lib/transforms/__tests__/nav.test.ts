// @vitest-environment node

import type { HousesNavQueryResult } from '@/sanity.types'
import { createSanityImage } from './mocks'
import { toContactNavItems, toHouseNavItems } from '../nav'

type NavHouse = NonNullable<HousesNavQueryResult>[number]

function house(overrides: Partial<NavHouse> = {}): NavHouse {
  return {
    slug: 'apple',
    title: 'Apple House',
    description: 'Near the station',
    caption: 'Quiet street',
    roomPricesFrom: false,
    image: createSanityImage({ alt: 'Apple House front' }),
    ...overrides
  }
}

describe('toContactNavItems', () => {
  it('turns each titled contact type into a tab, dropping untitled ones', () => {
    expect(
      toContactNavItems([
        { _id: 'ct1', slug: 'tour', title: 'Book a tour' },
        { _id: 'ct2', slug: 'move-in', title: null },
        { _id: 'ct3', slug: 'other', title: 'Other' }
      ])
    ).toEqual([
      { id: 'ct1', slug: 'tour', title: 'Book a tour' },
      { id: 'ct3', slug: 'other', title: 'Other' }
    ])
  })
})

describe('toHouseNavItems', () => {
  it('gives each house its icon and a cropped preview', () => {
    const image = createSanityImage({ alt: 'Apple House front' })

    const [item] = toHouseNavItems([house({ image })])
    const { searchParams } = new URL(item.background?.src ?? '')

    expect(item).toMatchObject({
      slug: 'apple',
      title: 'Apple House',
      description: 'Near the station',
      caption: 'Quiet street',
      icon: { alt: 'Apple house icon' },
      background: { alt: 'Apple House front', blurHash: image.blurHash }
    })
    expect([searchParams.get('w'), searchParams.get('h'), searchParams.get('fit')]).toEqual([
      '250',
      '150',
      'crop'
    ])
  })

  it('falls back to the title, then the slug, for the preview text', () => {
    const [item] = toHouseNavItems([
      house({ slug: 'orange', title: null, image: createSanityImage({ alt: null }) })
    ])

    expect(item.background).toMatchObject({ alt: 'orange' })
  })

  // A new draft opened in Presentation can lack its image while every page
  // still renders this nav.
  it('leaves out the preview of a house whose image has no asset yet', () => {
    const [item] = toHouseNavItems([house({ image: createSanityImage({ asset: null }) })])

    expect(item.background).toBeNull()
  })
})
