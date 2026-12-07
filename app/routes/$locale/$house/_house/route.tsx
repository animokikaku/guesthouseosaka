import { HousePageContent } from '@/components/house/house-page-content'
import { PageEmptyStateSection } from '@/components/page-empty-state'
import { houseHeadMeta } from '@/lib/house-head'
import { canonicalLink, getCanonicalUrl } from '@/lib/metadata'
import { houseJsonLd, jsonLdScript } from '@/lib/structured-data'
import { getHousePage } from '@/sanity/lib/loaders.functions'
import { stegaClean } from '@sanity/client/stega'
import { createDataAttribute } from '@sanity/visual-editing/create-data-attribute'
import { createFileRoute, getRouteApi, Outlet } from '@tanstack/react-router'

/**
 * The house page. Its `photos` child opens the gallery as a modal over it, so
 * the page stays mounted and loaded while the gallery is open.
 */
export const Route = createFileRoute('/$locale/$house/_house')({
  loader: ({ params: { locale, house } }) => getHousePage({ data: { locale, house } }),
  head: ({ loaderData, matches, params: { locale, house } }) => {
    const href = { to: '/$locale/$house', params: { house } } as const
    const data = stegaClean(loaderData?.house)
    return {
      meta: houseHeadMeta({ locale, house, data, matches }),
      scripts: data ? [jsonLdScript(houseJsonLd(data, house, getCanonicalUrl(href, locale)))] : [],
      links: [canonicalLink(href, locale)]
    }
  },
  component: HouseLayout
})

const localeRoute = getRouteApi('/$locale')

function HouseLayout() {
  const { house, rooms } = Route.useLoaderData()
  const { houses: houseTitles, settings } = localeRoute.useLoaderData()

  return (
    <>
      {house ? (
        <HousePageContent
          house={house}
          houses={houseTitles}
          // Site Settings' Room Availability field, which draft mode previews.
          rooms={settings?.roomAvailability === true ? rooms : null}
          // Presentation opens the field from the badge or the rooms.
          roomsDataSanity={
            settings
              ? createDataAttribute({ id: settings._id, type: settings._type })('roomAvailability')
              : undefined
          }
        />
      ) : (
        <PageEmptyStateSection />
      )}
      <Outlet />
    </>
  )
}
