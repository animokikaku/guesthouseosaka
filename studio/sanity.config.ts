/** The Studio's configuration, hosted by Sanity (see docs/sanity-workflow.md). */
import { visionTool } from '@sanity/vision'
import { defineConfig } from 'sanity'
import { internationalizedArray } from 'sanity-plugin-internationalized-array'
import { presentationTool } from 'sanity/presentation'
import { structureTool } from 'sanity/structure'
import { localeConfig, routing } from '@/i18n/routing'
import { SANITY_API_VERSION, SANITY_PROJECT_ID } from '@/lib/config'
import { env } from '@/lib/env'
import { roomAvailabilityActions } from '@/studio/components/room-availability-actions'
import { resolve } from '@/studio/presentation'
import { siteUrl } from '@/studio/site-url'
import { documentTypes, fixedTypes, protectedTypes, schemaTypes } from '@/studio/schemaTypes'
import { structure } from '@/studio/structure'

export default defineConfig({
  projectId: SANITY_PROJECT_ID,
  dataset: env.VITE_SANITY_DATASET,
  tasks: { enabled: false },
  scheduledPublishing: { enabled: false },
  scheduledDrafts: { enabled: false },
  releases: { enabled: false },
  schema: { types: schemaTypes },
  document: {
    actions: (prev, { schemaType }) =>
      prev.filter(
        ({ action }) =>
          !(action === 'delete' && protectedTypes.has(schemaType)) &&
          !((action === 'duplicate' || action === 'unpublish') && fixedTypes.has(schemaType))
      ),
    unstable_fieldActions: (prev, { documentType }) =>
      documentType === 'settings' ? [...roomAvailabilityActions, ...prev] : prev,
    newDocumentOptions: (prev) => prev.filter(({ templateId }) => !fixedTypes.has(templateId))
  },
  plugins: [
    structureTool({ structure }),
    ...(process.env.NODE_ENV === 'development'
      ? [visionTool({ defaultApiVersion: SANITY_API_VERSION })]
      : []),
    presentationTool({
      // The development Studio also previews the dev server on any port and
      // every Worker Preview (`<branch>-guesthouseosaka.animokikaku.workers.dev`),
      // picked by the `preview` search param the site's `/studio` adds.
      ...(env.VITE_SANITY_DATASET === 'production'
        ? {}
        : {
            allowOrigins: [
              'http://localhost:*',
              'https://*-guesthouseosaka.animokikaku.workers.dev'
            ]
          }),
      previewUrl: {
        initial: siteUrl,
        previewMode: { enable: '/api/draft-mode/enable', disable: '/api/draft-mode/disable' }
      },
      resolve
    }),
    internationalizedArray({
      languages: routing.locales.map((id) => ({ id, title: localeConfig[id].label })),
      defaultLanguages: [routing.defaultLocale],
      languageFilter: { documentTypes: documentTypes.map(({ name }) => name) },
      fieldTypes: [
        'string',
        'text',
        { name: 'stringArray', type: 'array', of: [{ type: 'string' }] },
        {
          name: 'portableText',
          type: 'array',
          of: [
            {
              type: 'block',
              styles: [
                { title: 'Normal', value: 'normal' },
                { title: 'Heading 1', value: 'h1' },
                { title: 'Heading 2', value: 'h2' },
                { title: 'Heading 3', value: 'h3' }
              ],
              marks: {
                decorators: [
                  { title: 'Bold', value: 'strong' },
                  { title: 'Italic', value: 'em' }
                ]
              },
              lists: [
                { title: 'Bullet', value: 'bullet' },
                { title: 'Numbered', value: 'number' }
              ]
            }
          ]
        }
      ]
    })
  ]
})
