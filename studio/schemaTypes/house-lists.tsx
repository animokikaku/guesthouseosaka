import { ComponentIcon } from '@sanity/icons/Component'
import { ImageIcon } from '@sanity/icons/Image'
import { ImagesIcon } from '@sanity/icons/Images'
import type { ComponentType } from 'react'
import { defineField, defineType } from 'sanity'
import { altPreview, I18N_STRING, iconMedia, image, optional } from './shared'

/** A house's photos or amenities in one category. */
function houseCategory(category: {
  name: string
  title: string
  icon: ComponentType
  to: string
  items: { title: string; type: string; noun: [string, string] }
}) {
  const { items } = category
  return defineType({
    name: category.name,
    title: category.title,
    type: 'object',
    icon: category.icon,
    fields: [
      defineField({
        name: 'category',
        type: 'reference',
        to: [{ type: category.to }],
        validation: (rule) => rule.required()
      }),
      defineField({
        name: 'items',
        title: items.title,
        type: 'array',
        of: [{ type: items.type }],
        validation: (rule) => rule.required().min(1)
      })
    ],
    preview: {
      select: { label: 'category.label.0.value', icon: 'category.icon', items: 'items' },
      prepare: (row: { label?: string; icon?: string; items?: unknown[] }) => {
        const count = row.items?.length ?? 0
        return {
          title: row.label ?? 'No category',
          subtitle: `${count} ${items.noun[count === 1 ? 0 : 1]}`,
          media: iconMedia(row.icon)
        }
      }
    }
  })
}

export const houseAmenityCategory = houseCategory({
  name: 'houseAmenityCategory',
  title: 'Amenity Category',
  icon: ComponentIcon,
  to: 'amenityCategory',
  items: { title: 'Amenities', type: 'houseAmenity', noun: ['amenity', 'amenities'] }
})

export const houseGalleryCategory = houseCategory({
  name: 'houseGalleryCategory',
  title: 'Gallery Category',
  icon: ImagesIcon,
  to: 'galleryCategory',
  items: { title: 'Photos', type: 'houseGalleryItem', noun: ['photo', 'photos'] }
})

export const houseGalleryItem = defineType({
  name: 'houseGalleryItem',
  title: 'Gallery Item',
  type: 'object',
  icon: ImageIcon,
  fields: [image('image')],
  preview: altPreview('image.')
})

const NOTES = { private: 'Private', shared: 'Shared', coin: 'Coin-operated' }

interface HouseAmenityPreview {
  label?: string
  icon?: string
  note?: keyof typeof NOTES
  featured?: boolean
  customLabel?: string
}

export const houseAmenity = defineType({
  name: 'houseAmenity',
  type: 'object',
  fields: [
    defineField({
      name: 'amenity',
      type: 'reference',
      to: [{ type: 'amenity' }],
      validation: (rule) => rule.required()
    }),
    defineField({
      name: 'note',
      type: 'string',
      description: 'Optional note about availability (e.g., private, shared)',
      options: {
        list: Object.entries(NOTES).map(([value, title]) => ({ title, value })),
        layout: 'dropdown'
      }
    }),
    defineField({
      name: 'featured',
      type: 'boolean',
      description: 'Show this amenity in the preview section on the house page',
      initialValue: false
    }),
    optional('customLabel', I18N_STRING, {
      description: 'Override the default amenity label for this house'
    })
  ],
  preview: {
    select: {
      label: 'amenity.label.0.value',
      icon: 'amenity.icon',
      note: 'note',
      featured: 'featured',
      customLabel: 'customLabel.0.value'
    },
    prepare: ({ label, icon, note, featured, customLabel }: HouseAmenityPreview) => {
      const subtitle = [note === undefined ? '' : NOTES[note], featured === true ? 'Featured' : '']
        .filter((part) => part !== '')
        .join(' | ')
      return {
        title: customLabel ?? label ?? 'No amenity selected',
        subtitle: subtitle === '' ? undefined : subtitle,
        media: iconMedia(icon)
      }
    }
  }
})
