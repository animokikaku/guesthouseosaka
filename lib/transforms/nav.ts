import { assets } from '@/lib/assets'
import { isHouseIdentifier, type ContactNavItem } from '@/lib/types'
import type { ContactPageQueryResult, HousesNavQueryResult } from '@/sanity.types'
import { urlFor } from '@/sanity/lib/image'

type ContactTypes = Array<
  Pick<NonNullable<ContactPageQueryResult>['contactTypes'][number], '_id' | 'slug' | 'title'>
>

/** Drops contact types without a title, which would render an empty tab. */
export function toContactNavItems(contactTypes: ContactTypes): ContactNavItem[] {
  return contactTypes
    .filter((item): item is typeof item & { title: string } => item.title != null)
    .map(({ _id, slug, title }) => ({
      id: _id,
      slug,
      title
    }))
}

export type HouseNavItem = ReturnType<typeof toHouseNavItems>[number]

/**
 * The houses with their icon and a cropped preview, none for a house without an image yet.
 * Drops a house whose slug a draft has cleared, though typegen types it as required.
 */
export function toHouseNavItems(houses: HousesNavQueryResult) {
  return houses
    .filter((house) => isHouseIdentifier(house.slug))
    .map(({ image, ...house }) => ({
      ...house,
      icon: assets[house.slug].icon,
      background: image.asset
        ? {
            src: urlFor(image).width(250).height(150).fit('crop').url(),
            alt: image.alt ?? house.title ?? house.slug,
            blurHash: image.blurHash
          }
        : null
    }))
}
