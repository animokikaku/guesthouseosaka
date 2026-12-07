import { CheckmarkCircleIcon } from '@sanity/icons/CheckmarkCircle'
import { ComponentIcon } from '@sanity/icons/Component'
import { HelpCircleIcon } from '@sanity/icons/HelpCircle'
import { ImagesIcon } from '@sanity/icons/Images'
import { TagIcon } from '@sanity/icons/Tag'
import { orderRankField, orderRankOrdering } from '@sanity/orderable-document-list'
import type { ComponentType } from 'react'
import { defineField, defineType, type Rule } from 'sanity'
import { I18N_BLOCKS, I18N_STRING, iconMedia, optional, required } from './shared'

const label = required('label', I18N_STRING, { description: 'Display name shown to visitors' })

/** Gallery or amenity categories: a label and a decorative icon, ordered by hand. */
function iconCategory(category: {
  name: 'amenityCategory' | 'galleryCategory'
  title: string
  icon: ComponentType
  validation: (rule: Rule) => Rule
}) {
  return defineType({
    name: category.name,
    title: category.title,
    type: 'document',
    icon: category.icon,
    fields: [
      { ...label, validation: category.validation },
      optional('icon', 'lucide-icon', { description: 'Decorative icon for this category' }),
      orderRankField({ type: category.name })
    ],
    orderings: [orderRankOrdering],
    preview: {
      select: { label: 'label.0.value', icon: 'icon' },
      prepare: (row: { label?: string; icon?: string }) => ({
        title: row.label ?? 'No label',
        media: iconMedia(row.icon)
      })
    }
  })
}

export const amenityCategory = iconCategory({
  name: 'amenityCategory',
  title: 'Amenity Category',
  icon: ComponentIcon,
  validation: (rule) => rule.required()
})

export const galleryCategory = iconCategory({
  name: 'galleryCategory',
  title: 'Gallery Category',
  icon: ImagesIcon,
  validation: (rule) => rule.required().min(1)
})

export const amenity = defineType({
  name: 'amenity',
  type: 'document',
  icon: CheckmarkCircleIcon,
  fields: [
    defineField({
      name: 'key',
      type: 'slug',
      description: 'Unique identifier (e.g., "wifi", "air-conditioning")',
      validation: (rule) => rule.required(),
      options: { source: 'label.0.value', maxLength: 50 }
    }),
    label,
    required('icon', 'lucide-icon'),
    defineField({
      name: 'category',
      type: 'reference',
      to: [{ type: 'amenityCategory' }],
      validation: (rule) => rule.required()
    })
  ],
  orderings: [
    { title: 'Label A-Z', name: 'labelAsc', by: [{ field: 'key.current', direction: 'asc' }] }
  ],
  preview: {
    select: { label: 'label.0.value', icon: 'icon', category: 'category.label.0.value' },
    prepare: (row: { label?: string; icon?: string; category?: string }) => ({
      title: row.label ?? 'No label',
      subtitle: row.category ?? 'No category',
      media: iconMedia(row.icon)
    })
  }
})

export const pricingCategory = defineType({
  name: 'pricingCategory',
  type: 'document',
  icon: TagIcon,
  fields: [
    required('title', I18N_STRING, {
      description: 'The display name of the category (e.g., "Deposit", "Common Fees")'
    }),
    orderRankField({ type: 'pricingCategory' })
  ],
  orderings: [orderRankOrdering],
  preview: { select: { title: 'title.0.value' } }
})

const COMPONENTS = { 'floors-and-rooms': 'Floors and Rooms', 'extra-costs': 'Extra Costs' }

/** Whether a FAQ answer has text in any language. */
const hasAnswer = (answer: unknown) =>
  Array.isArray(answer) &&
  answer.some(
    (item: unknown) =>
      typeof item === 'object' && item !== null && 'value' in item && Boolean(item.value)
  )

/** A question answers with rich text, or with one of the site's `COMPONENTS`. */
export const faqQuestion = defineType({
  name: 'faqQuestion',
  title: 'FAQ Question',
  type: 'document',
  icon: HelpCircleIcon,
  fields: [
    required('question', I18N_STRING),
    defineField({
      name: 'answer',
      type: I18N_BLOCKS,
      description: 'Rich text answer with formatting support.',
      hidden: ({ document }) => Boolean(document?.componentKey)
    }),
    defineField({
      name: 'componentKey',
      type: 'string',
      description: 'Select a component for dynamic content.',
      options: { list: Object.entries(COMPONENTS).map(([value, title]) => ({ title, value })) },
      hidden: ({ document }) => hasAnswer(document?.answer)
    }),
    orderRankField({ type: 'faqQuestion' })
  ],
  orderings: [orderRankOrdering],
  preview: {
    select: { title: 'question.0.value', componentKey: 'componentKey' },
    prepare: ({ title, componentKey }: { title?: string; componentKey?: string }) => ({
      title: title ?? 'Untitled',
      subtitle: componentKey === undefined ? undefined : `Component: ${componentKey}`,
      media: componentKey === undefined ? HelpCircleIcon : ComponentIcon
    })
  }
})
