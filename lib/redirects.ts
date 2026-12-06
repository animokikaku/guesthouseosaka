import { localeToPrefix, prefixToLocale, routing } from '@/i18n/routing'
import { NEGOTIATED_REDIRECT_HEADERS } from '@/lib/cache-control'
import { SANITY_STUDIO_HOSTS } from '@/lib/config'
import { HouseIdentifierValues } from '@/lib/types'
import { match } from '@formatjs/intl-localematcher'
import Negotiator from 'negotiator'
import type { Locale } from 'use-intl'

const HOUSES = HouseIdentifierValues.join('|')

type Groups = Record<string, string | undefined>

/**
 * Old locale prefixes, which still carry links and search ranking. They match
 * in any case (`/JP/faq` → `/ja/faq`) and keep the rest of the path.
 */
const OLD_PREFIXES: Record<string, Locale> = {
  // Locale corrections
  jp: 'ja',
  // Chinese locale aliases → region-based locales
  zh: 'zh-CN',
  'zh-hans': 'zh-CN',
  'zh-sg': 'zh-CN',
  'zh-hant': 'zh-TW',
  'zh-hk': 'zh-TW',
  'zh-mo': 'zh-TW',
  // Unsupported locales → default
  ko: 'en',
  kr: 'en'
}

/**
 * Renamed and removed pages, which still carry links and search ranking. Each
 * pattern matches the whole path after the locale, and its replacement is
 * built from the named groups it captured.
 */
const PAGE_REDIRECTS: Array<[pattern: URLPattern, replacement: (groups: Groups) => string]> = (
  [
    // Renamed pages
    ['/(orange-house|oranged)', () => '/orange'],
    [`/:house(${HOUSES})/access`, ({ house }) => `/${house}`],

    // Removed houses, with everything below them
    ['/(banana|melon){/*}?', () => ''],

    // Removed pages. The old WordPress blog (column, seo-blog, category, date
    // archives, wp-content) is blocked by a Cloudflare WAF rule instead, so
    // crawlers see it gone rather than redirected.
    [
      '/(location|review|feed|rss|blog|news|about|gallery|rooms|price|prices|access|privacy|terms|link)',
      () => ''
    ],
    ['/(reservation|booking|contact-us)', () => '/contact']
  ] satisfies Array<[pathname: string, replacement: (groups: Groups) => string]>
).map(([pathname, replacement]) => [new URLPattern({ pathname }), replacement])

/** Where a page (the path after the locale, `''` for the home page) now lives. */
function currentPage(page: string): string {
  for (const [pattern, replacement] of PAGE_REDIRECTS) {
    const result = page && pattern.exec({ pathname: page })
    if (result) return replacement(result.pathname.groups)
  }
  return page
}

/**
 * The supported locale a visitor prefers: their remembered choice first, then
 * the best match for their `Accept-Language` by BCP 47 distance (`zh-HK`, which
 * writes Traditional Chinese, matches `zh-TW`), else the default.
 */
export function negotiateLocale(
  acceptLanguage: string | null,
  cookieLocale: string | undefined
): Locale {
  const remembered = routing.locales.find((locale) => locale === cookieLocale)
  if (remembered) return remembered

  // A tag the header got wrong would make the matcher throw, so only valid ones go in.
  const requested = new Negotiator({ headers: { 'accept-language': acceptLanguage ?? '' } })
    .languages()
    .flatMap((tag) => {
      try {
        return Intl.getCanonicalLocales(tag)
      } catch {
        return []
      }
    })
  const best = match(requested, routing.locales, routing.defaultLocale)
  return routing.locales.find((locale) => locale === best) ?? routing.defaultLocale
}

/**
 * `/studio` and its deep links, which `resolveStudioRedirect` sends to the
 * hosted Studio, extra leading slashes included: TanStack Start sends
 * `//studio` to `/studio` itself, so collapsing them elsewhere must not make a
 * second hop.
 */
function isStudioPath(pathname: string) {
  return /^\/+studio(?:\/|$)/.test(pathname)
}

/**
 * Paths the locale prefix never applies to: endpoints (`/api/…`, server
 * functions under `/_serverFn/…`, Vite's `/@…` in dev) and files.
 */
function isUnlocalized(pathname: string) {
  return (
    /^\/(?:api(?:\/|$)|_|@)/.test(pathname) ||
    pathname.slice(pathname.lastIndexOf('/') + 1).includes('.')
  )
}

/** What routing needs from a request to decide whether it redirects. */
export interface RoutingRequest {
  pathname: string
  /** The query as `URL.search` gives it: empty, or starting with `?`. */
  search: string
  acceptLanguage: string | null
  /** The remembered language (the `NEXT_LOCALE` cookie). */
  cookieLocale: string | undefined
}

/**
 * One redirect: a relative `Location`, which keeps whichever host served the
 * request, or the hosted Studio's URL.
 */
export interface RoutingRedirect {
  location: string
  status: 307 | 308
  /** Headers beyond `Location`: the negotiated redirect's cache rules, the Studio's robots rule, else none. */
  headers: Readonly<Record<string, string>>
}

/**
 * Where a request must go before routing, in one hop: trailing slashes go,
 * repeated slashes collapse (the router would redirect them again), an old or
 * wrong-case locale prefix becomes its lowercase locale, a renamed or removed
 * page becomes its current one, and an unprefixed path goes to the visitor's
 * language. `undefined` lets the request through, and leaves `/studio` paths,
 * trailing slashes included, to `resolveStudioRedirect`.
 */
export function resolveRedirect(request: RoutingRequest): RoutingRedirect | undefined {
  const { pathname, search } = request
  if (isStudioPath(pathname)) return undefined
  const path = pathname.replace(/\/+/g, '/').replace(/\/$/, '') || '/'
  const [, prefix = '', ...segments] = path.split('/')
  const lowercase = prefix.toLowerCase()
  const locale =
    prefixToLocale(lowercase) ??
    (Object.hasOwn(OLD_PREFIXES, lowercase) ? OLD_PREFIXES[lowercase] : undefined)

  let destination: string
  if (locale) {
    destination = `/${localeToPrefix(locale)}${currentPage(segments.map((segment) => `/${segment}`).join(''))}`
  } else if (isUnlocalized(path)) {
    // Only the slashes change, unless the result reads as `/\host`, or as
    // `//host` once a browser drops tabs and newlines: it would leave the site.
    if (/^\/[\t\n\r]*[/\\]/.test(path)) return undefined
    destination = path
  } else {
    const visitorLocale = negotiateLocale(request.acceptLanguage, request.cookieLocale)
    return {
      location: `/${localeToPrefix(visitorLocale)}${currentPage(path === '/' ? '' : path)}${search}`,
      status: 307,
      headers: NEGOTIATED_REDIRECT_HEADERS
    }
  }
  return destination === pathname
    ? undefined
    : { location: destination + search, status: 308, headers: {} }
}

/** What the Studio redirect needs from a request and the build. */
export interface StudioRequest {
  pathname: string
  /** The query as `URL.search` gives it: empty, or starting with `?`. */
  search: string
  /** The origin that served the request. */
  origin: string
  /** The dataset this build reads. */
  dataset: keyof typeof SANITY_STUDIO_HOSTS
}

/**
 * Sends `/studio` to the hosted Studio editing this build's dataset. The
 * Studio is served from its host's root, so the embedded Studio's deep links
 * (`/studio/structure/faq`) carry over without the prefix. Extra leading and
 * trailing slashes go in the same hop. Robots are kept out (see
 * `lib/robots.ts`). `undefined` for any other path.
 */
export function resolveStudioRedirect(request: StudioRequest): RoutingRedirect | undefined {
  const { pathname, search, origin, dataset } = request
  const path = pathname.replace(/^\/+/, '/').replace(/\/+$/, '')
  if (!isStudioPath(path)) return undefined
  const studio = new URL(`https://${SANITY_STUDIO_HOSTS[dataset]}.sanity.studio`)
  // Set rather than resolved against the host, so `/studio//evil.com` stays on it.
  studio.pathname = path.replace(/^\/studio/, '')
  studio.search = search
  // The development Studio opens on the build that sent the editor there, a
  // Worker Preview or the dev server, rather than its default preview.
  if (dataset === 'development' && path === '/studio') {
    studio.pathname = '/presentation'
    studio.searchParams.set('preview', `${origin}/`)
  }
  return {
    location: studio.toString(),
    status: 307,
    headers: { 'X-Robots-Tag': 'noindex, nofollow' }
  }
}
