import { cacheHeaders, cacheTags, ROOMS_CACHE_TAG } from '@/lib/cache-control'
import { getRoomAvailability, getRoomsByHouse } from '@/lib/rooms.server'
import { toHouseNavItems } from '@/lib/transforms/nav'
import type { ContactType, HouseIdentifier } from '@/lib/types'
import { createMiddleware, createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { getResponseHeader, setResponseHeaders } from '@tanstack/react-start/server'
import { LOADER_CONTENT_TYPES as TYPES } from './content-types'
import { isDraftModeEnabled } from './draft-mode.server'
import { sanityFetch } from './fetch.server'
import * as input from './loader-input.server'
import {
  contactPageQuery,
  contactTypeQuery,
  faqPageQuery,
  faqQuestionsQuery,
  homePageQuery,
  houseGalleryQuery,
  housesBuildingQuery,
  housesNavQuery,
  houseQuery,
  legalNoticeQuery,
  pricingCategoriesQuery,
  settingsQuery
} from './queries'
import type { Locale } from 'use-intl'

/*
 * One GET server function per route, each running a fixed set of queries: a
 * client navigation costs one request, and the CDN can cache it like a page.
 * Never accept a query from the client: the server holds the read token.
 */

/**
 * Lets the CDN cache the response like a page, unless rendered in draft mode,
 * tagged with the document `types` it reads (see `content-types.ts`) and
 * `extraTags`. While a page renders, its loaders share its response, so their
 * tags add up: the page is purged whenever any of its data is.
 */
const cacheable = (types: readonly string[], extraTags: readonly string[] = []) =>
  createMiddleware({ type: 'function' }).server(async ({ next }) => {
    const result = await next()
    const tags = [getResponseHeader('Cache-Tag') ?? '', ...cacheTags(types, extraTags)]
    setResponseHeaders(new Headers(cacheHeaders(isDraftModeEnabled(), tags)))
    return result
  })

/*
 * Start runs validators only on the server, but a schema passed to
 * `.validator()` would still ship zod to every page. Server-only functions
 * keep the schemas out of the client build; their parameter types are what
 * the client may send.
 */
const byLocale = createServerOnlyFn((data: { locale: Locale }) => input.byLocale.parse(data))
const byHouse = createServerOnlyFn((data: { locale: Locale; house: HouseIdentifier }) =>
  input.byHouse.parse(data)
)
const byContactType = createServerOnlyFn((data: { locale: Locale; slug: ContactType }) =>
  input.byContactType.parse(data)
)

export const getLocaleLayout = createServerFn({ method: 'GET' })
  .middleware([cacheable(TYPES.localeLayout)])
  .validator(byLocale)
  .handler(async ({ data: { locale } }) => {
    const [settings, houses] = await Promise.all([
      sanityFetch(settingsQuery, { locale }),
      sanityFetch(housesNavQuery, { locale })
    ])
    return {
      settings,
      // For the header, the house pages' tabs and the contact forms. Built here
      // to keep the work off the client.
      houses: toHouseNavItems(houses),
      isDraftMode: isDraftModeEnabled(),
      year: new Date().getFullYear()
    }
  })

export const getHomePage = createServerFn({ method: 'GET' })
  .middleware([cacheable(TYPES.homePage, [ROOMS_CACHE_TAG])])
  .validator(byLocale)
  .handler(async ({ data: { locale } }) => {
    const [data, rooms] = await Promise.all([
      sanityFetch(homePageQuery, { locale }),
      getRoomsByHouse()
    ])
    return { ...data, rooms }
  })

export const getFaqPage = createServerFn({ method: 'GET' })
  .middleware([cacheable(TYPES.faqPage)])
  .validator(byLocale)
  .handler(async ({ data: { locale } }) => {
    const [page, housesBuilding, pricingCategories, faqQuestions] = await Promise.all([
      sanityFetch(faqPageQuery, { locale }),
      sanityFetch(housesBuildingQuery, { locale }),
      sanityFetch(pricingCategoriesQuery, { locale }),
      sanityFetch(faqQuestionsQuery, { locale })
    ])
    return { page, housesBuilding, pricingCategories, faqQuestions }
  })

export const getContactLayout = createServerFn({ method: 'GET' })
  .middleware([cacheable(TYPES.contactLayout)])
  .validator(byLocale)
  .handler(({ data: { locale } }) => sanityFetch(contactPageQuery, { locale }))

export const getLegalNotice = createServerFn({ method: 'GET' })
  .middleware([cacheable(TYPES.legalNotice)])
  .validator(byLocale)
  .handler(({ data: { locale } }) => sanityFetch(legalNoticeQuery, { locale }))

export const getContactType = createServerFn({ method: 'GET' })
  // Only the move-in form offers rooms, but a function's tags are the same
  // whatever it's asked for: a room sync purges the other two forms as well.
  .middleware([cacheable(TYPES.contactType, [ROOMS_CACHE_TAG])])
  .validator(byContactType)
  .handler(async ({ data: { locale, slug } }) => {
    const [contactType, rooms] = await Promise.all([
      sanityFetch(contactTypeQuery, { locale, slug }),
      slug === 'move-in' ? getRoomsByHouse() : null
    ])
    return { contactType, rooms }
  })

export const getHousePage = createServerFn({ method: 'GET' })
  .middleware([cacheable(TYPES.housePage, [ROOMS_CACHE_TAG])])
  .validator(byHouse)
  .handler(async ({ data: { locale, house } }) => {
    const [page, rooms] = await Promise.all([
      sanityFetch(houseQuery, { locale, slug: house }),
      getRoomAvailability(house)
    ])
    return { house: page, rooms }
  })

export const getHouseGallery = createServerFn({ method: 'GET' })
  .middleware([cacheable(TYPES.houseGallery)])
  .validator(byHouse)
  .handler(({ data: { locale, house } }) => sanityFetch(houseGalleryQuery, { locale, slug: house }))
