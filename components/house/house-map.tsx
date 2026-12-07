import type { House } from '@/components/house/house-section'
import { SanityImage } from '@/components/sanity-image'
import { env } from '@/lib/env'
import { getGoogleMapsUrl } from '@/lib/google-maps-url'
import { urlFor } from '@/sanity/lib/image'
import { AdvancedMarker, APIProvider, Map, useMapsLibrary } from '@vis.gl/react-google-maps'
import { useTheme } from 'next-themes'
import { useLocale, useTranslations } from 'use-intl'

/** The house's place details beside a map centered on it; loaded lazily by `HouseLocation`. */
export default function HouseMap({
  map: { placeId, placeImage, googleMapsUrl },
  center
}: {
  map: NonNullable<House['map']>
  center: google.maps.LatLngLiteral
}) {
  const t = useTranslations('PlaceDetails')
  const locale = useLocale()
  const colorScheme = useTheme().resolvedTheme === 'dark' ? 'DARK' : 'LIGHT'
  // The URL is CMS content opened from the marker, so only Google Maps links pass.
  const mapsUrl = getGoogleMapsUrl(googleMapsUrl)

  return (
    <APIProvider apiKey={env.VITE_GOOGLE_MAPS_API_KEY} language={locale} libraries={['marker']}>
      <div className="md:border-border flex min-h-120 flex-col gap-6 overflow-hidden md:flex-row md:gap-0 md:rounded-lg md:border">
        <div className="border-border flex min-h-120 flex-col overflow-hidden rounded-lg border bg-white md:w-1/3 md:shrink-0 md:rounded-none md:border-0 md:border-r dark:bg-[#131314]">
          <div className="overflow-hidden">
            <div className="relative w-full overflow-hidden">
              <SanityImage
                src={urlFor(placeImage).width(600).height(400).fit('crop').url()}
                alt={placeImage.alt ?? t('fallback_alt')}
                width={600}
                height={400}
                blurHash={placeImage.blurHash}
                className="h-auto w-full object-cover"
                // The panel: full width below md, then md:w-1/3 of the house
                // page's `container max-w-6xl`, less its borders.
                sizes="(min-width: 1168px) 361px, (min-width: 1024px) calc(33.33vw - 28px), (min-width: 768px) calc(33.33vw - 18px), calc(100vw - 50px)"
              />
            </div>
            <PlaceDetails placeId={placeId} colorScheme={colorScheme} />
          </div>
        </div>
        <div className="md:w-2/3">
          <div className="border-border h-100 w-full overflow-hidden rounded-lg border md:h-full md:rounded-none md:border-0">
            <Map
              id="house-detail-map"
              mapId="32c1564895c1bcaf8937acc9"
              className="h-full w-full"
              reuseMaps
              colorScheme={colorScheme}
              defaultCenter={center}
              defaultZoom={15}
              minZoom={10}
              restriction={{
                latLngBounds: {
                  north: 34.752207,
                  south: 34.552207,
                  east: 135.646402,
                  west: 135.366402
                },
                strictBounds: false
              }}
              disableDefaultUI
            >
              <AdvancedMarker
                className="transition-transform duration-200 ease-in-out"
                position={center}
                onClick={() => {
                  if (mapsUrl !== undefined) window.open(mapsUrl, '_blank', 'noopener,noreferrer')
                }}
              />
            </Map>
          </div>
        </div>
      </div>
    </APIProvider>
  )
}

/** Google's place card; it needs the Places library, loaded by this component. */
function PlaceDetails({
  placeId,
  colorScheme
}: {
  placeId: string
  colorScheme: 'DARK' | 'LIGHT'
}) {
  useMapsLibrary('places')

  return (
    <gmp-place-details-compact style={{ colorScheme }}>
      <gmp-place-details-place-request place={placeId}></gmp-place-details-place-request>
      <gmp-place-content-config>
        <gmp-place-address></gmp-place-address>
        <gmp-place-rating></gmp-place-rating>
        <gmp-place-type></gmp-place-type>
        <gmp-place-price></gmp-place-price>
        <gmp-place-accessible-entrance-icon></gmp-place-accessible-entrance-icon>
        <gmp-place-open-now-status></gmp-place-open-now-status>
      </gmp-place-content-config>
    </gmp-place-details-compact>
  )
}
