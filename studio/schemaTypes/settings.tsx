import { BrandIcon } from '@/lib/icons/brand'
import { RoomAvailabilityInput } from '@/studio/components/room-availability-input'
import { CogIcon } from '@sanity/icons/Cog'
import { defineField, defineType } from 'sanity'
import { I18N_STRING, inGroup, optional, required } from './shared'

export const settings = defineType({
  name: 'settings',
  title: 'Site Settings',
  type: 'document',
  icon: CogIcon,
  groups: [
    { name: 'site', title: 'Site', default: true },
    { name: 'vacancies', title: 'Vacancies' },
    { name: 'organization', title: 'Organization' }
  ],
  fields: [
    ...inGroup('site', [
      required('siteName', I18N_STRING, {
        description: 'Website name for manifest/UI (e.g., Share House Osaka)'
      }),
      required('siteDescription', I18N_STRING, { description: 'Default meta description for SEO' }),
      defineField({
        name: 'socialLinks',
        type: 'array',
        description: 'Social media links shown in the footer. Drag to reorder.',
        of: [{ type: 'socialLink' }]
      })
    ]),
    // See docs/rooms.md
    ...inGroup('vacancies', [
      defineField({
        name: 'roomAvailability',
        type: 'boolean',
        description: (
          <>
            Shows rooms on the site, synced hourly from{' '}
            <a href="https://shares.house/" target="_blank" rel="noreferrer">
              shares.house
            </a>
            .
          </>
        ),
        initialValue: false,
        components: { input: RoomAvailabilityInput }
      })
    ]),
    // For the JSON-LD organization
    ...inGroup('organization', [
      required('companyName', 'string', {
        title: 'Legal Name',
        description: 'Legal company name (legalName in JSON-LD)'
      }),
      defineField({
        name: 'email',
        type: 'string',
        description: 'Contact email',
        validation: (rule) => rule.required().email()
      }),
      defineField({
        name: 'phone',
        type: 'string',
        description: 'Contact phone (international format)',
        placeholder: '+81-6-6643-4646',
        validation: (rule) =>
          rule.required().regex(/^\+[\d\-\s]+$/, { name: 'phone', invert: false })
      }),
      optional('address', 'address', { description: 'Organization address' })
    ])
  ],
  preview: {
    select: { siteName: 'siteName.0.value' },
    prepare: ({ siteName }: { siteName?: string }) => ({
      title: 'Site Settings',
      subtitle: siteName ?? 'Not configured'
    })
  }
})

export const socialLink = defineType({
  name: 'socialLink',
  type: 'object',
  fields: [
    defineField({
      name: 'icon',
      type: 'lucide-icon',
      options: { allowedIcons: ['facebook', 'instagram'] },
      validation: (rule) => rule.required()
    }),
    required('label', 'string', {
      description: 'Platform name for accessibility (e.g., Facebook, Instagram)'
    }),
    defineField({
      name: 'url',
      title: 'URL',
      type: 'url',
      validation: (rule) => rule.required().uri({ scheme: ['http', 'https'] })
    })
  ],
  preview: {
    select: { title: 'label', subtitle: 'url', icon: 'icon' },
    prepare: ({ icon, ...link }: { title?: string; subtitle?: string; icon?: string }) => ({
      ...link,
      media: <BrandIcon name={icon ?? ''} />
    })
  }
})
