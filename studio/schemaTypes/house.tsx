import { getGoogleMapsUrl } from '@/lib/google-maps-url'
import { HouseIdentifierValues } from '@/lib/types'
import { toPlainText, type PortableTextBlock } from '@portabletext/react'
import { DocumentTextIcon } from '@sanity/icons/DocumentText'
import { HomeIcon } from '@sanity/icons/Home'
import { defineField, defineType, type PreviewValue } from 'sanity'
import {
  globalOrder,
  I18N_BLOCKS,
  I18N_STRING,
  I18N_TEXT,
  image,
  inGroup,
  optional,
  orderRank,
  required,
  slugField
} from './shared'

/** A list of `type`, grouped by category, that keeps the categories' order. */
const byCategory = (name: string, type: string, extras: { title: string; description: string }) =>
  defineField({ name, type: 'array', of: [{ type }], options: { sortable: false }, ...extras })

export const house = defineType({
  name: 'house',
  icon: HomeIcon,
  type: 'document',
  orderings: [globalOrder],
  groups: [
    { name: 'overview', title: 'Overview', default: true },
    { name: 'content', title: 'Content' },
    { name: 'amenities', title: 'Amenities' },
    { name: 'location', title: 'Location' },
    { name: 'business', title: 'Pricing & Contact' },
    { name: 'vacancies', title: 'Vacancies' }
  ],
  fields: [
    orderRank,
    ...inGroup('overview', [
      defineField({
        ...slugField(HouseIdentifierValues),
        title: 'House ID',
        description: 'Unique identifier for this house',
        hidden: true,
        readOnly: true
      }),
      required('title', I18N_STRING),
      required('description', I18N_TEXT, {
        description: 'Main description shown on the house page'
      }),
      optional('caption', I18N_TEXT, {
        title: 'Navigation Caption',
        description: 'Short description shown in navigation dropdown'
      }),
      image('image', { title: 'Hero Image' }),
      optional('building', 'houseBuilding', { title: 'Building Facts' })
    ]),
    ...inGroup('content', [
      required('about', I18N_BLOCKS, {
        title: 'About Section',
        description:
          'Detailed description and highlights of the house. Use bullet points for key features.'
      }),
      optional('featuredImage', 'localizedImage', {
        description:
          'Optional image displayed first in gallery grids (mobile carousel and desktop block gallery)'
      }),
      byCategory('galleryCategories', 'houseGalleryCategory', {
        title: 'Photos by Category',
        description: 'Photos grouped by category. Drag to reorder within each category.'
      })
    ]),
    ...inGroup('amenities', [
      byCategory('amenityCategories', 'houseAmenityCategory', {
        title: 'Amenities by Category',
        description: 'Amenities grouped by category. Drag to reorder within each category.'
      })
    ]),
    ...inGroup('location', [optional('location', 'houseLocation'), optional('map', 'houseMap')]),
    ...inGroup('business', [
      defineField({
        name: 'pricing',
        type: 'array',
        description: 'Pricing information rows with rich text content',
        of: [{ type: 'pricingRow' }],
        validation: (rule) => rule.min(1).error('At least one pricing row is required')
      }),
      defineField({
        ...byCategory('extraCosts', 'extraCostItem', {
          title: 'Extra Costs',
          description:
            'Additional costs shown in the FAQ section. Order is controlled on the FAQ page.'
        }),
        validation: (rule) =>
          rule.custom((items: Array<{ category?: { _ref: string } }> | undefined) => {
            const refs = (items ?? []).flatMap(({ category }) => (category ? [category._ref] : []))
            return new Set(refs).size === refs.length || 'Each category can only be used once'
          })
      }),
      required('phone', 'housePhone', { title: 'Phone Numbers' })
    ]),
    // See docs/rooms.md
    ...inGroup('vacancies', [
      required('roomsNote', I18N_STRING, {
        title: 'Note',
        description:
          'Shown under the “Upcoming Vacancies” title on this house’s page, to say what the prices include.'
      }),
      defineField({
        name: 'roomPricesFrom',
        title: 'Starting prices',
        type: 'boolean',
        description:
          'Turn on when a room’s price depends on the contract: each price is then written as a starting price (“¥63,000～”).',
        initialValue: false
      })
    ])
  ],
  preview: {
    select: { title: 'title.0.value', slug: 'slug', media: 'image.asset' },
    prepare: (row: { title?: string; slug?: string; media?: PreviewValue['media'] }) => ({
      title: row.title ?? 'Untitled House',
      subtitle: row.slug ?? 'No ID',
      media: row.media
    })
  }
})

const count = (name: string, title: string, min: number) =>
  defineField({ name, title, type: 'number', validation: (rule) => rule.required().min(min) })

export const houseBuilding = defineType({
  name: 'houseBuilding',
  title: 'Building Facts',
  type: 'object',
  fields: [
    count('rooms', 'Number of Rooms', 1),
    count('floors', 'Number of Floors', 1),
    {
      ...count('startingPrice', 'Starting Price (JPY)', 0),
      description: 'Monthly rent starting from'
    }
  ]
})

export const houseLocation = defineType({
  name: 'houseLocation',
  title: 'Location',
  type: 'object',
  fields: [
    required('highlight', I18N_TEXT, {
      title: 'Location Highlight',
      description: 'Key location selling point (e.g., "14 minutes walk to Namba")'
    }),
    required('details', I18N_BLOCKS, {
      title: 'Location Details',
      description:
        'Use H3 for section headings (e.g., "Getting Around", "Nearby") and bullet lists for items'
    })
  ]
})

export const houseMap = defineType({
  name: 'houseMap',
  title: 'Map',
  type: 'object',
  description: 'Google Maps configuration and address for JSON-LD',
  fields: [
    defineField({
      name: 'googleMapsUrl',
      title: 'Google Maps URL',
      type: 'url',
      description: 'Direct link to Google Maps',
      validation: (rule) =>
        rule
          .required()
          .custom(
            (value) =>
              value === undefined ||
              value === '' ||
              getGoogleMapsUrl(value) !== undefined ||
              'Enter a valid Google Maps URL'
          )
    }),
    required('placeId', 'string', {
      title: 'Google Place ID',
      description: 'Google Maps Place ID for embedded maps'
    }),
    image('placeImage', { description: 'Image for Google Maps Place card' }),
    required('coordinates', 'geopoint', { description: 'Pin location on the map' }),
    required('address', 'address')
  ]
})

export const housePhone = defineType({
  name: 'housePhone',
  title: 'Phone Numbers',
  type: 'object',
  fields: [
    required('domestic', 'string', { description: 'Phone number for calls from Japan' }),
    required('international', 'string', { description: 'Phone number for calls from abroad' })
  ]
})

/** A title and its rich text's first language, or what's missing. */
const textPreview = ([title, text]: [string, string], [noTitle, noText]: [string, string]) => ({
  select: { title, text },
  prepare: (row: { title?: string; text?: PortableTextBlock[] }) => ({
    title: row.title ?? noTitle,
    subtitle: row.text ? toPlainText(row.text) : noText
  })
})

export const pricingRow = defineType({
  name: 'pricingRow',
  type: 'object',
  icon: DocumentTextIcon,
  fields: [
    required('label', I18N_STRING, {
      description: 'Row label (e.g., "Rent", "Short Stay", "Utilities")'
    }),
    required('content', I18N_BLOCKS, { description: 'Rich text content for this row' })
  ],
  preview: textPreview(['label.0.value', 'content.0.value'], ['No label', 'No content'])
})

export const extraCostItem = defineType({
  name: 'extraCostItem',
  type: 'object',
  fields: [
    defineField({
      name: 'category',
      type: 'reference',
      to: [{ type: 'pricingCategory' }],
      validation: (rule) => rule.required()
    }),
    required('value', I18N_BLOCKS, { description: 'Cost details with rich text support' })
  ],
  preview: textPreview(['category.title.0.value', 'value.0.value'], ['No category', 'No value'])
})
