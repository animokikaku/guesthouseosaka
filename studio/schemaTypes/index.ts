import { lucideIcon } from '@/studio/components/lucide-icon-input'
import { contactType, formFieldConfigs } from './contact-type'
import {
  extraCostItem,
  house,
  houseBuilding,
  houseLocation,
  houseMap,
  housePhone,
  pricingRow
} from './house'
import {
  houseAmenity,
  houseAmenityCategory,
  houseGalleryCategory,
  houseGalleryItem
} from './house-lists'
import { contactPage, faqPage, homePage, legalNotice } from './pages'
import { settings, socialLink } from './settings'
import { address, localizedImage, pageAction } from './shared'
import {
  amenity,
  amenityCategory,
  faqQuestion,
  galleryCategory,
  pricingCategory
} from './taxonomies'

export const schemaTypes = [
  lucideIcon,
  homePage,
  house,
  settings,
  faqPage,
  contactPage,
  contactType,
  legalNotice,
  galleryCategory,
  amenityCategory,
  amenity,
  pricingCategory,
  faqQuestion,
  localizedImage,
  houseAmenity,
  houseAmenityCategory,
  houseBuilding,
  houseGalleryCategory,
  houseGalleryItem,
  houseLocation,
  houseMap,
  housePhone,
  socialLink,
  pricingRow,
  address,
  pageAction,
  extraCostItem,
  ...formFieldConfigs
]

type SchemaType = (typeof schemaTypes)[number]
export const documentTypes = schemaTypes.filter(
  (schemaType): schemaType is Extract<SchemaType, { type: 'document' }> =>
    schemaType.type === 'document'
)

/** Documents the site routes on: no creating, duplicating or unpublishing. */
export const fixedTypes = new Set([
  'settings',
  'homePage',
  'faqPage',
  'contactPage',
  'legalNotice',
  'house',
  'contactType'
])

/** Fixed documents and the taxonomies houses reference: no deleting. */
export const protectedTypes = new Set([
  ...fixedTypes,
  'galleryCategory',
  'amenityCategory',
  'pricingCategory'
])
