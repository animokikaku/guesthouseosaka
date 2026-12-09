import { localeToPrefix, prefixToLocale, routing } from '@/i18n/routing'
import { NEGOTIATED_REDIRECT_HEADERS } from '@/lib/cache-control'
import { SANITY_STUDIO_HOSTS } from '@/lib/config'
import { HouseIdentifierValues } from '@/lib/types'
import { match } from '@formatjs/intl-localematcher'
import Negotiator from 'negotiator'
import type { Locale } from 'use-intl'

/**
 * Old locale prefixes, which still carry links and search ranking. They match
 * in any case (`/JP/faq` → `/ja/faq`) and keep the rest of the path.
 */
const OLD_PREFIXES = new Map<string, Locale>([
  // Locale corrections
  ['jp', 'ja'],
  // Chinese locale aliases → region-based locales
  ['zh', 'zh-CN'],
  ['zh-hans', 'zh-CN'],
  ['zh-sg', 'zh-CN'],
  ['zh-hant', 'zh-TW'],
  ['zh-hk', 'zh-TW'],
  ['zh-mo', 'zh-TW'],
  // Unsupported locales → default
  ['ko', 'en'],
  ['kr', 'en']
])

/**
 * Renamed and removed pages, which still carry links and search ranking: the
 * whole path after the locale, and where it lives now (`''` is the home page).
 */
const MOVED_PAGES = new Map([
  // Renamed pages
  ['/orange-house', '/orange'],
  ['/oranged', '/orange'],
  // Removed pages. The old WordPress blog (column, seo-blog, category, date
  // archives, wp-content) is blocked by a Cloudflare WAF rule instead, so
  // crawlers see it gone rather than redirected.
  ['/location', ''],
  ['/review', ''],
  ['/feed', ''],
  ['/rss', ''],
  ['/blog', ''],
  ['/news', ''],
  ['/about', ''],
  ['/gallery', ''],
  ['/rooms', ''],
  ['/price', ''],
  ['/prices', ''],
  ['/access', ''],
  ['/privacy', ''],
  ['/terms', ''],
  ['/link', ''],
  ['/reservation', '/contact'],
  ['/booking', '/contact'],
  ['/contact-us', '/contact']
])
// Each house's access page is now part of its own page, and its old static
// `index.html` is the page itself.
for (const house of HouseIdentifierValues) {
  MOVED_PAGES.set(`/${house}/access`, `/${house}`)
  MOVED_PAGES.set(`/${house}/index.html`, `/${house}`)
}

/** Removed houses, with everything below them. */
const REMOVED_HOUSES = /^\/(?:banana|melon)(?:\/|$)/

/** Where a page (the path after the locale, `''` for the home page) now lives. */
function currentPage(page: string): string {
  return REMOVED_HOUSES.test(page) ? '' : (MOVED_PAGES.get(page) ?? page)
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
  if (remembered !== undefined) return remembered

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
 * A pathname as the router wants it: repeated slashes collapsed (it would
 * redirect them itself, a second hop) and no trailing slash.
 */
function canonicalPath(pathname: string) {
  const path = pathname.replace(/\/+/g, '/').replace(/\/$/, '')
  return path === '' ? '/' : path
}

/**
 * Paths the locale prefix never applies to: endpoints (`/api/…`, server
 * functions under `/_serverFn/…`, Vite's `/@…` in dev) and files.
 */
function isUnlocalized(path: string) {
  return /^\/(?:api(?:\/|$)|_|@)/.test(path) || path.slice(path.lastIndexOf('/') + 1).includes('.')
}

/** What routing needs from a request and the build to decide whether it redirects. */
export interface RoutingRequest {
  /** The path as `URL.pathname` gives it: starting with `/`, percent-encoded, without `\`. */
  pathname: string
  /** The query as `URL.search` gives it: empty, or starting with `?`. */
  search: string
  /** The origin that served the request. */
  origin: string
  acceptLanguage: string | null
  /** The remembered language (the `NEXT_LOCALE` cookie). */
  cookieLocale: string | undefined
  /** The dataset this build reads. */
  dataset: keyof typeof SANITY_STUDIO_HOSTS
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
 * repeated slashes collapse, an old or wrong-case locale prefix becomes its
 * lowercase locale, a renamed or removed page becomes its current one, an
 * unprefixed path goes to the visitor's language, and `/studio` goes to the
 * hosted Studio. `undefined` lets the request through.
 */
export function resolveRedirect(request: RoutingRequest): RoutingRedirect | undefined {
  const { pathname, search } = request
  const path = canonicalPath(pathname)
  if (path === '/studio' || path.startsWith('/studio/')) return studioRedirect(path, request)

  const [, prefix = ''] = path.split('/', 2)
  const lowercase = prefix.toLowerCase()
  const locale = prefixToLocale(lowercase) ?? OLD_PREFIXES.get(lowercase)
  if (locale === undefined && !isUnlocalized(path)) {
    const visitorLocale = negotiateLocale(request.acceptLanguage, request.cookieLocale)
    return {
      location: `/${localeToPrefix(visitorLocale)}${currentPage(path === '/' ? '' : path)}${search}`,
      status: 307,
      headers: NEGOTIATED_REDIRECT_HEADERS
    }
  }
  // An endpoint or a file keeps its path; under a locale, the page is looked up.
  const destination =
    locale !== undefined
      ? `/${localeToPrefix(locale)}${currentPage(path.slice(prefix.length + 1))}`
      : path
  return destination === pathname
    ? undefined
    : { location: destination + search, status: 308, headers: {} }
}

/**
 * Sends `/studio` to the hosted Studio editing this build's dataset. The
 * Studio is served from its host's root, so the embedded Studio's deep links
 * (`/studio/structure/faq`) carry over without the prefix. Robots are kept out
 * (see `lib/robots.ts`).
 */
function studioRedirect(path: string, request: RoutingRequest): RoutingRedirect {
  const { search, origin, dataset } = request
  const studio = new URL(`https://${SANITY_STUDIO_HOSTS[dataset]}.sanity.studio`)
  // Set rather than resolved against the host, so no deep link is read as another host.
  studio.pathname = path.slice('/studio'.length)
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
