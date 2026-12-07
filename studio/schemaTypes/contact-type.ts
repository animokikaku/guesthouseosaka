import { ContactTypeValues, type ContactType } from '@/lib/types'
import { EnvelopeIcon } from '@sanity/icons/Envelope'
import { defineField, defineType } from 'sanity'
import {
  globalOrder,
  I18N_STRING,
  inGroup,
  optional,
  orderRank,
  required,
  slugField
} from './shared'

const TITLES: Record<ContactType, string> = {
  tour: 'Tour Request',
  'move-in': 'Move-in Inquiry',
  other: 'General Inquiry'
}

const WITH_PLACEHOLDER = 'formFieldConfig'
const NO_PLACEHOLDER = 'formFieldConfigNoPlaceholder'

/** The forms' fields: their labels' type, and the forms that hide them. */
const FORM_FIELDS: Array<[name: string, title: string, type: string, hiddenFor: ContactType[]]> = [
  ['places', 'Places Selection', NO_PLACEHOLDER, []],
  ['date', 'Date', NO_PLACEHOLDER, ['other']],
  ['hour', 'Hour', NO_PLACEHOLDER, ['move-in', 'other']],
  ['stayDuration', 'Length of Stay', WITH_PLACEHOLDER, ['tour', 'other']],
  ...['Gender', 'Age', 'Nationality', 'Phone', 'Name', 'Email', 'Message'].map(
    (title): [string, string, string, ContactType[]] => [
      title.toLowerCase(),
      title,
      WITH_PLACEHOLDER,
      []
    ]
  )
]

export const contactType = defineType({
  name: 'contactType',
  type: 'document',
  icon: EnvelopeIcon,
  description: 'Contact form types displayed on contact page. Drag to reorder.',
  orderings: [globalOrder],
  groups: [
    { name: 'main', title: 'Main', default: true },
    { name: 'fields', title: 'Form Fields' }
  ],
  fields: [
    orderRank,
    ...inGroup('main', [
      defineField({ ...slugField(ContactTypeValues), title: 'Type' }),
      required('title', I18N_STRING, {
        title: 'Navigation Title',
        description: 'Short title for navigation tabs (e.g., "Tour request")'
      }),
      required('description', I18N_STRING, {
        description: 'Brief description for navigation and form headers'
      })
    ]),
    defineField({
      name: 'fields',
      title: 'Form Field Labels',
      type: 'object',
      group: 'fields',
      description: 'Customize labels, placeholders, and descriptions',
      options: { collapsible: true, collapsed: false },
      fields: FORM_FIELDS.map(([name, title, type, hiddenFor]) =>
        defineField({
          ...optional(name, type, { title }),
          hidden: ({ document }) => hiddenFor.some((slug) => slug === document?.slug)
        })
      )
    })
  ],
  preview: {
    select: { title: 'title.0.value', slug: 'slug' },
    prepare: ({ title, slug }: { title?: string; slug?: ContactType }) => ({
      title: title ?? (slug === undefined ? undefined : TITLES[slug])
    })
  }
})

const formFieldConfig = (name: string, placeholder: boolean) =>
  defineType({
    name,
    title: 'Form Field Configuration',
    type: 'object',
    fields: [
      required('label', I18N_STRING),
      ...(placeholder ? [optional('placeholder', I18N_STRING)] : []),
      optional('description', I18N_STRING)
    ],
    preview: {
      select: { label: 'label.0.value' },
      prepare: ({ label }: { label?: string }) => ({ title: label ?? 'Unlabeled field' })
    }
  })

export const formFieldConfigs = [
  formFieldConfig(WITH_PLACEHOLDER, true),
  formFieldConfig(NO_PLACEHOLDER, false)
]
