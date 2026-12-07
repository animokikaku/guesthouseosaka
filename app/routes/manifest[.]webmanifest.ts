import { intlConfig, loadMessages } from '@/i18n/messages'
import { routing } from '@/i18n/routing'
import { cacheHeaders, cacheTags } from '@/lib/cache-control'
import { LOADER_CONTENT_TYPES } from '@/sanity/lib/content-types'
import { sanityFetch } from '@/sanity/lib/fetch.server'
import { settingsQuery } from '@/sanity/lib/queries'
import { stegaClean } from '@sanity/client/stega'
import { createFileRoute } from '@tanstack/react-router'
import { createTranslator } from 'use-intl'

/** The web app manifest, named after the site in the default locale. */
async function webManifest() {
  const locale = routing.defaultLocale
  const [settings, messages] = await Promise.all([
    sanityFetch(settingsQuery, { locale }),
    loadMessages(locale)
  ])
  const t = createTranslator({ locale, messages, namespace: 'Metadata', ...intlConfig })
  const icon = (size: number) => ({
    src: `/android-chrome-${size}x${size}.png`,
    sizes: `${size}x${size}`,
    type: 'image/png'
  })

  return {
    name: stegaClean(settings?.siteName) ?? t('manifest_name'),
    short_name: 'SHO',
    start_url: '/',
    theme_color: '#101E33',
    icons: [icon(192), icon(512)],
    display: 'standalone'
  }
}

export const Route = createFileRoute('/manifest.webmanifest')({
  server: {
    handlers: {
      GET: async () =>
        Response.json(await webManifest(), {
          headers: {
            ...cacheHeaders(false, cacheTags(LOADER_CONTENT_TYPES.manifest)),
            'Content-Type': 'application/manifest+json'
          }
        })
    }
  }
})
