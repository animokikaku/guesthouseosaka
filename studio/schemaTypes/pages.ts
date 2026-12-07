import { CogIcon } from '@sanity/icons/Cog'
import { EnvelopeIcon } from '@sanity/icons/Envelope'
import { HelpCircleIcon } from '@sanity/icons/HelpCircle'
import { LockIcon } from '@sanity/icons/Lock'
import { HomeIcon } from 'lucide-react'
import type { ComponentType } from 'react'
import { defineField, defineType, type Rule } from 'sanity'
import { I18N_BLOCKS, I18N_STRING, inGroup, optional, required } from './shared'

const content = (description: string) => required('content', I18N_BLOCKS, { description })

export const homePage = defineType({
  name: 'homePage',
  icon: HomeIcon,
  type: 'document',
  fields: [
    defineField({
      name: 'hero',
      type: 'object',
      fields: [
        content('Use H1 for the heading and normal text for the description'),
        required('ctaLabel', I18N_STRING)
      ],
      validation: (rule) => rule.required()
    }),
    defineField({
      name: 'galleryWall',
      description: 'Exactly 6 images required. Drag to reorder.',
      type: 'array',
      of: [
        {
          name: 'image',
          type: 'image',
          options: { hotspot: true },
          validation: (rule) => rule.assetRequired(),
          fields: [required('alt', I18N_STRING)],
          preview: { select: { media: 'asset', title: 'alt.0.value' } }
        }
      ],
      validation: (rule) => rule.required().length(6)
    }),
    defineField({
      name: 'collection',
      type: 'object',
      fields: [content('Use H2 for the heading and normal text for the description')],
      validation: (rule) => rule.required()
    })
  ],
  preview: { prepare: () => ({ title: 'Home Page' }) }
})

/** The FAQ and contact pages: a header, actions, their own sections, and SEO. */
function page(spec: {
  name: 'faqPage' | 'contactPage'
  title: string
  icon: ComponentType
  sections: Array<ReturnType<typeof optional>>
  meta: { title: (rule: Rule) => Rule; description: (rule: Rule) => Rule }
}) {
  return defineType({
    name: spec.name,
    title: spec.title,
    type: 'document',
    icon: spec.icon,
    groups: [
      { name: 'content', title: 'Content', default: true },
      { name: 'settings', title: 'Settings', icon: CogIcon }
    ],
    fields: [
      ...inGroup('content', [
        required('header', I18N_BLOCKS, {
          title: 'Page Header',
          description: 'Use H1 for the title and normal text for the description'
        }),
        defineField({
          name: 'actions',
          title: 'Page Actions',
          type: 'array',
          description:
            'Action buttons shown in the page header. Drag to reorder, first item is primary.',
          of: [{ type: 'pageAction' }]
        }),
        ...spec.sections
      ]),
      ...inGroup('settings', [
        {
          ...optional('metaTitle', I18N_STRING, {
            description: 'SEO title for browser tabs and search results'
          }),
          validation: spec.meta.title
        },
        {
          ...optional('metaDescription', I18N_STRING, {
            description: 'SEO description for search results'
          }),
          validation: spec.meta.description
        }
      ])
    ],
    preview: { prepare: () => ({ title: spec.title }) }
  })
}

export const faqPage = page({
  name: 'faqPage',
  title: 'FAQ Page',
  icon: HelpCircleIcon,
  sections: [
    required('contactSection', I18N_BLOCKS, {
      description: 'Content for the contact card shown below FAQs. Use H2 for the title.'
    }),
    optional('contactNote', I18N_STRING, {
      description:
        'Small note shown below the contact section (e.g., "We may not be able to answer calls at certain times.")'
    })
  ],
  meta: { title: (rule) => rule.required(), description: (rule) => rule.required() }
})

export const contactPage = page({
  name: 'contactPage',
  title: 'Contact Page',
  icon: EnvelopeIcon,
  sections: [],
  meta: {
    title: (rule) => rule.required().max(60),
    description: (rule) => rule.required().max(155)
  }
})

interface LegalNoticePreview {
  title?: Array<{ _key: string; value?: string }>
  lastUpdated?: string
}

export const legalNotice = defineType({
  name: 'legalNotice',
  type: 'document',
  icon: LockIcon,
  fields: [
    required('title', I18N_STRING, {
      description: 'The title of the legal notice (e.g., Privacy Policy)'
    }),
    required('lastUpdated', 'date', { description: 'The date when this policy was last updated' }),
    content(
      'The full content of the legal notice. Use H3 for section headings, normal text for paragraphs, and bullet lists where appropriate.'
    )
  ],
  preview: {
    select: { title: 'title', lastUpdated: 'lastUpdated' },
    prepare: ({ title = [], lastUpdated }: LegalNoticePreview) => ({
      title: title.find(({ _key }) => _key === 'en')?.value ?? 'Legal Notice',
      subtitle: lastUpdated === undefined ? 'No date set' : `Last updated: ${lastUpdated}`
    })
  }
})
