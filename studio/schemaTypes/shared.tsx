import { Icon } from '@/lib/icons'
import { HomeIcon } from '@sanity/icons/Home'
import { ImageIcon } from '@sanity/icons/Image'
import type { ReactElement } from 'react'
import { defineField, defineType, type PreviewValue, type Rule } from 'sanity'

export const I18N_STRING = 'internationalizedArrayString'
export const I18N_TEXT = 'internationalizedArrayText'
export const I18N_BLOCKS = 'internationalizedArrayPortableText'

interface Extras {
  title?: string
  description?: string | ReactElement
}

/** A field of a type that needs no more options, with its title and description. */
export const optional = <T extends string>(name: string, type: T, extras: Extras = {}) => ({
  name,
  type,
  ...extras
})

export const required = <T extends string>(name: string, type: T, extras: Extras = {}) => ({
  ...optional(name, type, extras),
  validation: (rule: Rule) => rule.required()
})

/** A `localizedImage` field that must have an image. */
export const image = (name: string, extras: Extras = {}) => ({
  ...optional(name, 'localizedImage', extras),
  validation: (rule: Rule) => rule.required().assetRequired()
})

/** Puts `fields` in the document's `group`. */
export const inGroup = <F extends object>(group: string, fields: F[]) =>
  fields.map((field) => ({ ...field, group }))

/** The `slug` the site routes on, one of `values`. */
export const slugField = (values: readonly string[]) =>
  defineField({
    name: 'slug',
    type: 'string',
    options: { list: [...values], layout: 'dropdown' },
    validation: (rule) =>
      rule
        .required()
        .custom(
          (value) =>
            (value !== undefined && values.includes(value)) ||
            `Must be one of: ${values.join(', ')}`
        )
  })

/** The order of a fixed set (houses, contact types), for @sanity/orderable-document-list. */
export const orderRank = defineField({ name: 'orderRank', type: 'string', hidden: true })

export const globalOrder = {
  title: 'Global Order',
  name: 'orderRankAsc',
  by: [{ field: 'orderRank', direction: 'asc' as const }]
}

/** A preview's media: a `lucide-icon` field's icon. */
export const iconMedia = (icon: string | undefined) => <Icon name={icon ?? ''} />

/** An image's preview: its alt text, in the first language. */
export const altPreview = (path: string) => ({
  select: { media: `${path}asset`, alt: `${path}alt.0.value` },
  prepare: ({ media, alt }: { media?: PreviewValue['media']; alt?: string }) => ({
    title: alt ?? 'No alt text',
    media
  })
})

export const localizedImage = defineType({
  name: 'localizedImage',
  title: 'Image',
  type: 'image',
  icon: ImageIcon,
  options: { hotspot: true },
  fields: [
    required('alt', I18N_STRING, {
      title: 'Alt Text',
      description: 'Describe this image for screen readers and SEO'
    })
  ],
  preview: altPreview('')
})

export const address = defineType({
  name: 'address',
  type: 'object',
  icon: HomeIcon,
  fields: [
    required('streetAddress', 'string'),
    required('locality', 'string', { title: 'City/Ward' }),
    defineField({
      name: 'postalCode',
      type: 'string',
      description: 'Japanese format: XXX-XXXX',
      validation: (rule) =>
        rule
          .required()
          .regex(/^\d{3}-\d{4}$/, { name: 'postal code', invert: false })
          .error('Format: XXX-XXXX (e.g., 542-0012)')
    }),
    { ...required('country', 'string'), initialValue: 'JP' }
  ],
  preview: {
    select: { streetAddress: 'streetAddress', locality: 'locality', postalCode: 'postalCode' },
    prepare: (place: { streetAddress?: string; locality?: string; postalCode?: string }) => ({
      title: place.streetAddress ?? 'No address',
      subtitle: [place.postalCode, place.locality].filter((part) => part !== undefined).join(', ')
    })
  }
})

export const pageAction = defineType({
  name: 'pageAction',
  type: 'object',
  fields: [
    required('icon', 'lucide-icon'),
    required('label', I18N_STRING, { description: 'Button text displayed to the user' }),
    required('href', 'string', {
      title: 'Link',
      description: 'Internal path (e.g., /contact, /faq#phone) or external URL (e.g., https://...)'
    })
  ],
  preview: {
    select: { icon: 'icon', label: 'label.0.value', href: 'href' },
    prepare: ({ icon, label, href }: { icon?: string; label?: string; href?: string }) => ({
      title: label ?? 'No label',
      subtitle: href,
      media: iconMedia(icon)
    })
  }
})
