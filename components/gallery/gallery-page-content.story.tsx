import { GalleryPageContent } from '@/components/gallery/gallery-page-content'
import type { HouseGalleryQueryResult } from '@/sanity.types'
import messages from '@/messages/en.json'
import { IntlProvider } from 'use-intl'

const gallery = {
  _id: 'house-1',
  _type: 'house',
  title: 'Orange House',
  description: null,
  galleryCategories: [
    {
      _key: 'bedrooms',
      category: {
        _id: 'bedrooms',
        label: 'Bedrooms',
        orderRank: 'a'
      },
      items: [
        {
          _key: 'first-room',
          image: {
            asset: {
              _ref: 'image-111111111111111111111111-1200x800-jpg',
              _type: 'reference'
            },
            hotspot: null,
            crop: null,
            alt: 'First room',
            blurHash: null
          }
        },
        {
          _key: 'second-room',
          image: {
            asset: {
              _ref: 'image-222222222222222222222222-1200x800-jpg',
              _type: 'reference'
            },
            hotspot: null,
            crop: null,
            alt: 'Second room',
            blurHash: null
          }
        },
        {
          _key: 'third-room',
          image: {
            asset: {
              _ref: 'image-333333333333333333333333-1200x800-jpg',
              _type: 'reference'
            },
            hotspot: null,
            crop: null,
            alt: 'Third room',
            blurHash: null
          }
        }
      ]
    }
  ]
} satisfies NonNullable<HouseGalleryQueryResult>

export function Default() {
  return (
    <IntlProvider locale="en" messages={messages}>
      <GalleryPageContent
        view="page"
        house="orange"
        gallery={gallery}
        photo={undefined}
        onPhotoNavigate={() => {}}
      />
    </IntlProvider>
  )
}

// Mirrors app/routes/$locale/$house/_house/photos.tsx: the lightbox nested
// inside the route-intercept modal, so Escape-key handling between the two can
// be exercised the way it actually renders in production.
export function WithModal() {
  return (
    <IntlProvider locale="en" messages={messages}>
      <GalleryPageContent
        view="modal"
        house="orange"
        gallery={gallery}
        photo={undefined}
        onPhotoNavigate={() => {}}
      />
    </IntlProvider>
  )
}
