import { localeConfig, localeToPrefix } from '@/i18n/routing'
import { env } from '@/lib/env'
import type { ContactType, HouseIdentifier } from '@/lib/types'
import { stegaClean } from '@sanity/client/stega'
import type { MakeRouteMatch, RegisteredRouter } from '@tanstack/react-router'
import type { Locale, Messages } from 'use-intl'

/**
 * A public page, as a `Link` targets it but without the locale, which the
 * canonical URL and each sitemap alternate fill in.
 */
export type Href =
  | { to: '/$locale' | '/$locale/faq' | '/$locale/contact'; params?: undefined }
  | { to: '/$locale/contact/$slug'; params: { slug: ContactType } }
  | { to: '/$locale/$house' | '/$locale/$house/gallery'; params: { house: HouseIdentifier } }

/** Absolute URL on the production origin, under the public locale prefix (e.g. /zh-cn). */
export function getCanonicalUrl({ to, params }: Href, locale: Locale) {
  const values: Record<string, string> = { ...params, locale: localeToPrefix(locale) }
  const pathname = to.replace(/\$(\w+)/g, (_, name: string) => values[name] ?? '')
  return new URL(pathname, env.VITE_APP_URL).toString()
}

/** Self-referencing canonical, so copies served elsewhere defer to it, as a `head()` link. */
export function canonicalLink(href: Href, locale: Locale) {
  return { rel: 'canonical', href: getCanonicalUrl(href, locale) }
}

type Text = string | null | undefined

const isSet = (value: Text): value is string =>
  value !== null && value !== undefined && value !== ''

/** `tags` with `value` as their content, or none without a value. */
function withContent<T extends object>(value: Text, tags: T[]) {
  return isSet(value) ? tags.map((tag) => ({ ...tag, content: value })) : []
}

/**
 * Title, description and social-card `head()` meta. A page's title reads
 * `Title - Site name`; nested routes override the layout's tags by property.
 * `og:locale:alternate` repeats, which `head()` would dedupe, so the locale
 * layout renders those itself.
 */
export function pageMeta({
  locale,
  siteName,
  title,
  description,
  image
}: {
  locale: Locale
  siteName: Text
  title?: Text
  description?: Text
  image?: string
}) {
  const fullTitle = isSet(title) && isSet(siteName) ? `${title} - ${siteName}` : (title ?? siteName)
  return [
    { property: 'og:type', content: 'website' },
    { property: 'og:locale', content: localeConfig[locale].openGraph },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:creator', content: '@melkir_thib' },
    ...withContent(siteName, [{ property: 'og:site_name' }]),
    ...withContent(image, [{ property: 'og:image' }, { name: 'twitter:image' }]),
    ...(isSet(fullTitle) ? [{ title: fullTitle }] : []),
    ...withContent(fullTitle, [{ property: 'og:title' }, { name: 'twitter:title' }]),
    ...withContent(description, [
      { name: 'description' },
      { property: 'og:description' },
      { name: 'twitter:description' }
    ])
  ]
}

type LocaleLayoutMatch = MakeRouteMatch<RegisteredRouter['routeTree'], '/$locale'>

/**
 * What a page's `head()` needs from the locale layout's loader: the site name
 * and the catalog for fallback titles. The return type is spelled out so route
 * types don't infer in a cycle.
 */
export function getLocaleHeadData(matches: ReadonlyArray<{ routeId: string }>): {
  siteName: string | undefined
  messages: Messages | undefined
} {
  const layout = matches.find((match): match is LocaleLayoutMatch => match.routeId === '/$locale')
  return {
    siteName: stegaClean(layout?.loaderData?.settings?.siteName) ?? undefined,
    messages: layout?.loaderData?.messages
  }
}
