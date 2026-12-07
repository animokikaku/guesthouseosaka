import { assets } from '@/lib/assets'
import type { HouseIdentifier } from '@/lib/types'
import type { Address, HouseQueryResult, SettingsQueryResult } from '@/sanity.types'
import { urlFor } from '@/sanity/lib/image'
import type { Accommodation, Organization, PostalAddress, Thing, WithContext } from 'schema-dts'

type House = NonNullable<HouseQueryResult>

/** Structured data as a `head()` script, with `<` escaped so CMS strings can't close the script tag. */
export function jsonLdScript(data: WithContext<Thing>) {
  return { type: 'application/ld+json', children: JSON.stringify(data).replace(/</g, '\\u003c') }
}

/** The CMS address under schema.org's property names. */
function toPostalAddress({ streetAddress, locality, postalCode, country }: Address): PostalAddress {
  return {
    '@type': 'PostalAddress',
    streetAddress,
    addressLocality: locality,
    postalCode,
    addressCountry: country
  }
}

/** The business behind every page, with contact details from the site settings. */
export function organizationJsonLd(
  settings: SettingsQueryResult,
  origin: string
): WithContext<Organization> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${origin}/#organization`,
    name: 'Guest House Osaka',
    alternateName: 'ゲストハウス大阪',
    logo: assets.logo.sho,
    image: assets.openGraph.home,
    ...(settings && {
      legalName: settings.companyName,
      telephone: settings.phone,
      email: settings.email,
      sameAs: settings.socialLinks?.map((link) => link.url),
      address: settings.address ? toPostalAddress(settings.address) : undefined
    })
  }
}

/** Where a house is: on the map when its coordinates are set, and at its address. */
function houseLocation(map: House['map']) {
  return {
    ...(map?.coordinates && {
      geo: {
        '@type': 'GeoCoordinates',
        latitude: map.coordinates.lat,
        longitude: map.coordinates.lng
      } as const
    }),
    hasMap: map?.googleMapsUrl ?? undefined,
    ...(map?.address && { address: toPostalAddress(map.address) })
  }
}

/** A house as a place to stay. */
export function houseJsonLd(
  { title, description, image, map, building, phone }: House,
  slug: HouseIdentifier,
  url: string
): WithContext<Accommodation> {
  return {
    '@context': 'https://schema.org',
    '@type': 'House',
    '@id': `${url}#house`,
    url,
    name: title ?? undefined,
    description: description ?? undefined,
    image: image.asset ? urlFor(image).width(1200).height(630).fit('crop').url() : undefined,
    ...houseLocation(map),
    logo: assets.logo[slug],
    numberOfRooms: building?.rooms,
    telephone: phone.international
  }
}
