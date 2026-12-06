// @vitest-environment node

/*
This oracle owns where a request ends up before routing: the one redirect, or
none, that `resolveRedirect` and then `resolveStudioRedirect` answer for a
pathname, a query, an `Accept-Language` header, the remembered-language cookie,
the serving origin and the build's dataset. It owns both in `lib/redirects.ts`
and what they call in `i18n/routing.ts`.

```ts
resolveRedirect({ pathname: '/jp/orange-house/' }) // → 308 /ja/orange: one hop, whatever needs fixing
resolveRedirect({ pathname: '/JP//orange-house' }) // → 308 /ja/orange: repeated slashes collapse in the same hop
resolveRedirect({ pathname: '/JP/faq' })           // → 308 /ja/faq: old prefixes in any case
resolveRedirect({ pathname: '/zh-CN/faq/' })       // → 308 /zh-cn/faq: lowercase prefix, no trailing slash
resolveRedirect({ pathname: '/faq', search: '?a=1', cookieLocale: 'ja' }) // → 307 /ja/faq?a=1, cached only by the browser
resolveRedirect({ pathname: '/api/rooms' })        // → no locale redirect
resolveRedirect({ pathname: '/JA/logo.png' })      // → 308 /ja/logo.png: files too
resolveStudioRedirect({ pathname: '/studio/structure/faq/', dataset: 'production' })
// → 307 https://guesthouseosaka.sanity.studio/structure/faq, noindex, in one hop
```

`/jp/faq` goes to `/ja/faq`, so where does `/jp/orange-house/` go? Each fix on
its own is right: drop the slash, rename the prefix, rename the page. Applied
one at a time they make three redirects, and a crawler that follows the first
lands on a URL that redirects again. The decision has to compute the whole
destination at once.

Three parts decide that destination. The prefix is the first segment: a
supported locale (`en ja fr zh-cn zh-tw`), the same in the wrong case, an old
prefix (`jp`; `zh`, `zh-hans`, `zh-sg`; `zh-hant`, `zh-hk`, `zh-mo`; `ko`,
`kr`) in any case, or none, when the visitor's language is put in front of the
whole path. The page is the rest of the path after it: current, renamed
(`orange-house`, `oranged` → `orange`; `<house>/access` → `<house>`) or
removed (`banana` and `melon` with anything below them, a list of old pages →
the home page, `reservation`, `booking`, `contact-us` → `contact`), as the
table in `lib/redirects.ts` lists them. The trailing slashes go, and repeated
slashes collapse to one before the page is looked up (`/JP//orange-house` is
the renamed page): TanStack Router answers any path with repeated slashes with
its own redirect to the collapsed path, so a Location that keeps them is a
second hop. A `/studio` path, extra leading slashes included (TanStack Start
sends `//studio` to `/studio` itself), is none of these: it goes to the hosted
Studio, the rest of the path after `/studio`, slashes as they came, its path
there.

The laws, each over every request in its domain: one hop (decision by melkir
(GitHub melkir), 2026-12-05: every redirect is a single hop, trailing slash
included); legacy mapping, old prefixes in any case (redirects.ts "still carry
links and search ranking"; decision by melkir (GitHub melkir), 2026-12-05);
canonical form, the whole destination of every prefixed path, endpoint and
file, and none for a path already canonical (start.ts: trailing slash,
wrong-case prefix; decision by melkir (GitHub melkir), 2026-12-06:
`/JA/logo.png` and other files under a wrong-case prefix get the lowercase
prefix, the one rule for every path);
permanence, 308 unless the destination depends on the visitor's language, then
307 with `Cache-Control: private, max-age=86400` and `Vary: Accept-Language,
Cookie` (cache-control.ts), or is the Studio, then 307 with `X-Robots-Tag:
noindex, nofollow`; the query kept; language detection (cookie, then the
closest `Accept-Language` match, then `en`); endpoints and files never sent to
a language; the Location always a path on this host, never `//…` or `/\…`,
without throwing; and the Studio in one hop (decision by melkir (GitHub
melkir), 2026-12-06: a /studio path with trailing slashes goes straight to the
hosted Studio in one 307, as /studio does), to the path after `/studio` on the
Studio's host, so `/studio//evil.com` stays there too. A broken law shows as a
redirect chain, a lost ranking, a shared cache serving one visitor's language
to another, or an open redirect.

The model rebuilds the canonical path from the pathname string with its own
tables (restated from the redirect comments and e2e/routing.spec.ts, never
imported), and parses `Accept-Language` itself. Histories build the path from
a prefix word with a case mask, page segments, generic URL-path segments,
empty segments, extra leading and trailing slashes, a query, a header and a
cookie, an origin and a dataset, then read it back through `new URL`, as
`app/start.ts` does, so dot segments are resolved; constructed histories enter
each boundary. The driver calls `resolveRedirect`, then
`resolveStudioRedirect`, as `app/start.ts` composes them, then decides again
where the Location lands, as a browser would resolve it, with the router's
own slash redirect behind them. Locations are compared as the WHATWG URL
parser resolves them where a law speaks of the query or the host. Errors are
observations.

Limits: pathnames are what WHATWG URL serializes (percent-encoded; `/%6Ap` is
taken literally), except in the no-throw law, which takes any string. A
pathname starting with `//` never reaches the middleware in the app (TanStack
Start answers it with its own 308 first); the decision is still judged on it.
The middleware's own `Response` is not built. Language matching across
languages (CLDR sends `br` to `fr`, `yue` to `zh-TW`) is not modeled, so
headers use English, Japanese, French, Chinese and languages with no match.
Two cases accept either answer: a path whose only fault is repeated slashes
(`/en//faq`) may get no redirect, since the router then redirects it once
itself, or a 308 to the collapsed path; and a file path that would lose its
trailing slash to read as `/\host` may get no redirect or any on-site one.
*/

import {
  resolveRedirect,
  resolveStudioRedirect,
  type RoutingRedirect,
  type RoutingRequest,
  type StudioRequest
} from '@/lib/redirects'
import { differs, oracleProperty, pass, violation, type Observation } from '@tanstack/oracles'
import * as fc from 'fast-check'

// ---------------------------------------------------------------------------
// Model data, restated from the authority, never imported from production.

/** URL prefixes of the supported locales: i18n/routing.ts keeps URLs lowercase. */
const SUPPORTED_PREFIXES = ['en', 'ja', 'fr', 'zh-cn', 'zh-tw']

/** Old prefixes (lib/redirects.ts "Locale corrections", e2e/routing.spec.ts). */
const OLD_PREFIXES: Record<string, string> = {
  jp: 'ja',
  zh: 'zh-cn',
  'zh-hans': 'zh-cn',
  'zh-sg': 'zh-cn',
  'zh-hant': 'zh-tw',
  'zh-hk': 'zh-tw',
  'zh-mo': 'zh-tw',
  ko: 'en',
  kr: 'en'
}

const HOUSES = ['orange', 'apple', 'lemon']
const RENAMED_PAGES: Record<string, string> = { 'orange-house': 'orange', oranged: 'orange' }
const REMOVED_HOUSES = ['banana', 'melon']
const REMOVED_PAGES = [
  'location',
  'review',
  'feed',
  'rss',
  'blog',
  'news',
  'about',
  'gallery',
  'rooms',
  'price',
  'prices',
  'access',
  'privacy',
  'terms',
  'link'
]
const CONTACT_PAGES = ['reservation', 'booking', 'contact-us']

/** The cookie holds a locale code, which must equal one exactly. */
const LOCALE_CODES = ['en', 'ja', 'fr', 'zh-CN', 'zh-TW']

/**
 * The hosted Studio of each dataset (lib/config.ts "the hosted Studio
 * (`<host>.sanity.studio`) editing each dataset", e2e/routing.spec.ts:57).
 */
const STUDIO_HOSTS = { production: 'guesthouseosaka', development: 'guesthouseosaka-dev' }
const DATASETS = ['production', 'development'] as const
const ORIGINS = [
  'https://guesthouseosaka.test',
  'http://localhost:3000',
  'https://abc123-guesthouseosaka.workers.dev'
]
/** app/start.ts at 94f176ce:29, e2e/routing.spec.ts:69,79: robots kept out of the Studio. */
const STUDIO_HEADERS = { 'X-Robots-Tag': 'noindex, nofollow' }

/** cache-control.ts:13-16, as e2e/routing.spec.ts asserts them. */
const NEGOTIATED_HEADERS = {
  'Cache-Control': 'private, max-age=86400',
  Vary: 'Accept-Language, Cookie'
}

// ---------------------------------------------------------------------------
// Histories. A history is the parts of a request; `resolve` assembles them.

interface Word {
  word: string
  /** Bit i uppercases the word's i-th character. */
  mask: number
}
interface AcceptEntry extends Word {
  q: string
}
interface History {
  leading: number
  prefix: Word
  rest: ReadonlyArray<string>
  trailing: number
  /** Any characters after the path, for the no-throw law only (else empty). */
  noise: string
  search: string
  accept: ReadonlyArray<AcceptEntry> | null
  separator: string
  cookie: string | undefined
  origin: string
  dataset: (typeof DATASETS)[number]
}

/** What `app/start.ts` hands the two decisions. */
type Plan = RoutingRequest & StudioRequest

const cased = ({ word, mask }: Word) =>
  word
    .split('')
    .map((c, i) => ((mask >> i) & 1 ? c.toUpperCase() : c))
    .join('')

/** Characters WHATWG URL leaves as they are in a pathname segment. */
const PATH_CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~!$&'()*+,;=:@|%[]".split('')
const QUERY_CHARS = "abcXYZ0123456789-._~!$&'()*+,;=:@/?%".split('')

const genericSegment = fc.string({
  unit: fc.constantFrom(...PATH_CHARS),
  minLength: 1,
  maxLength: 6
})

const PREFIX_WORDS = [
  ...SUPPORTED_PREFIXES,
  ...Object.keys(OLD_PREFIXES),
  '',
  'studio',
  'api',
  'apix',
  '_serverFn',
  '@vite',
  'robots.txt',
  'faq',
  'orange-house',
  'banana',
  'reservation',
  'japan',
  'zh-c',
  'enx'
]
const PAGE_WORDS = [
  ...HOUSES,
  ...Object.keys(RENAMED_PAGES),
  ...REMOVED_HOUSES,
  ...REMOVED_PAGES,
  ...CONTACT_PAGES,
  'contact',
  'faq',
  'Orange-House',
  'x.png',
  'favicon.ico',
  ''
]
const TAGS = [
  'en',
  'en-US',
  'en-GB',
  'ja',
  'ja-JP',
  'fr',
  'fr-CA',
  'fr-FR',
  'zh',
  'zh-CN',
  'zh-TW',
  'zh-HK',
  'zh-MO',
  'zh-SG',
  'zh-Hans',
  'zh-Hant',
  'zh-Hant-HK',
  'zh-Hant-CN',
  'zh-Hans-TW',
  'de',
  'de-DE',
  'ko',
  'ko-KR',
  'es',
  'ru',
  'pt-BR',
  'it',
  '*',
  'not a tag!',
  'x'
]
const COOKIES = [undefined, ...LOCALE_CODES, 'zh-cn', 'EN', 'ko', '']

const wordFrom = (words: ReadonlyArray<string>) =>
  fc.record({
    word: fc.oneof({ weight: 4, arbitrary: fc.constantFrom(...words) }, genericSegment),
    mask: fc.oneof({ weight: 3, arbitrary: fc.constant(0) }, fc.nat(255))
  })

const historyOf = (noise: fc.Arbitrary<string>): fc.Arbitrary<History> =>
  fc.record({
    leading: fc.oneof({ weight: 5, arbitrary: fc.constant(0) }, fc.constant(1)),
    prefix: wordFrom(PREFIX_WORDS),
    rest: fc.array(
      fc.oneof({ weight: 3, arbitrary: fc.constantFrom(...PAGE_WORDS) }, genericSegment),
      {
        maxLength: 3
      }
    ),
    trailing: fc.nat(2),
    noise,
    search: fc.oneof(
      fc.constant(''),
      fc.string({ unit: fc.constantFrom(...QUERY_CHARS), minLength: 1, maxLength: 6 }).map(
        (query) => `?${query}`,
        (search) => {
          if (typeof search !== 'string' || !search.startsWith('?') || search.length < 2)
            throw new Error('not a query')
          return search.slice(1)
        }
      )
    ),
    accept: fc.option(
      fc.array(
        fc.record({
          word: fc.constantFrom(...TAGS),
          mask: fc.oneof({ weight: 3, arbitrary: fc.constant(0) }, fc.nat(255)),
          q: fc.constantFrom('', '1', '0.9', '0.5', '0.1', '0')
        }),
        { maxLength: 3 }
      )
    ),
    separator: fc.constantFrom(',', ', '),
    cookie: fc.constantFrom(...COOKIES),
    origin: fc.constantFrom(...ORIGINS),
    dataset: fc.constantFrom(...DATASETS)
  })

/** The URL-shaped histories that laws 1 to 7 hold over. */
const urlHistories = historyOf(fc.constant(''))

/** Any string after the path, lone surrogates and backslashes included, for the no-throw law. */
const anyHistories = historyOf(
  fc.string({
    unit: fc.oneof(
      // Tab and newline: a browser drops them from a Location before it parses it.
      fc.constantFrom('/', '\\', '.', '?', '#', '%', '\t', '\n', '\uD800', '\uDC00'),
      fc.string({ unit: 'binary', minLength: 1, maxLength: 1 })
    ),
    maxLength: 12
  })
)

/** The request with its path and query as the parts spell them, for the no-throw law. */
function resolveRaw(history: History): Plan {
  const path = [cased(history.prefix), ...history.rest].join('/')
  const header = history.accept
    ?.map(({ q, ...tag }) => cased(tag) + (q ? `;q=${q}` : ''))
    .join(history.separator)
  return {
    pathname: '/'.repeat(1 + history.leading) + path + history.noise + '/'.repeat(history.trailing),
    search: history.search,
    acceptLanguage: header ?? null,
    cookieLocale: history.cookie,
    origin: history.origin,
    dataset: history.dataset
  }
}

/**
 * The request the driver sends: what `app/start.ts` reads with `new URL(request.url)`,
 * so a `.` or `..` segment is already resolved and the path and query are serialized.
 * The origin is prepended as a string, so a leading `//` stays a path.
 */
function resolve(history: History): Plan {
  const raw = resolveRaw(history)
  const url = new URL(raw.origin + raw.pathname + raw.search)
  return { ...raw, pathname: url.pathname, search: url.search }
}

// ---------------------------------------------------------------------------
// The model: one function from the request to its canonical URL.

/** How the destination's prefix was found. `pass` paths keep their own (endpoints, files). */
type PrefixKind =
  | 'studio'
  | 'supported'
  | 'wrong case'
  | 'old prefix'
  | 'old prefix in wrong case'
  | 'none'
  | 'pass'

interface Expected {
  /** The canonical path, without the query. */
  path: string
  kind: PrefixKind
  /** The visitor's language, when the destination depends on it. */
  language: string | undefined
  /** The redirect owed, or undefined when the request is already canonical. */
  redirect: { location: string; status: 307 | 308; headers: Record<string, string> } | undefined
  /** The page rule the rest of the path matched, if any. */
  page: 'renamed' | 'house access' | 'removed house' | 'removed page' | 'contact' | undefined
  /** Some laws accept another answer here (see `allowed`). */
  open: 'leaves the site' | 'repeated slashes only' | undefined
  /** The development Studio's root previews this origin, as a `preview` parameter. */
  preview: string | undefined
}

/** The table in lib/redirects.ts, applied to the segments after the prefix. */
function mapPage(rest: ReadonlyArray<string>): {
  rest: ReadonlyArray<string>
  page: Expected['page']
} {
  const [first = '', second] = rest
  if (REMOVED_HOUSES.includes(first)) return { rest: [], page: 'removed house' }
  if (rest.length === 1 && Object.hasOwn(RENAMED_PAGES, first))
    return { rest: [RENAMED_PAGES[first]], page: 'renamed' }
  if (rest.length === 2 && HOUSES.includes(first) && second === 'access')
    return { rest: [first], page: 'house access' }
  if (rest.length === 1 && REMOVED_PAGES.includes(first)) return { rest: [], page: 'removed page' }
  if (rest.length === 1 && CONTACT_PAGES.includes(first))
    return { rest: ['contact'], page: 'contact' }
  return { rest, page: undefined }
}

/**
 * Language detection: the cookie when it equals a locale code, else the first
 * acceptable tag (highest q first, ties in header order) whose language is
 * supported. Chinese goes by script, then region: Hant, TW, HK and MO write
 * Traditional Chinese. Tags of other languages have no match in this domain.
 */
function language(acceptLanguage: string | null, cookie: string | undefined): string {
  if (cookie !== undefined && LOCALE_CODES.includes(cookie)) return cookie.toLowerCase()
  const tags = (acceptLanguage ?? '')
    .split(',')
    .map((entry, index) => {
      const [tag = '', ...params] = entry.split(';').map((part) => part.trim())
      const q = params.find((param) => param.startsWith('q='))
      return { tag, q: q === undefined ? 1 : Number(q.slice(2)), index }
    })
    .filter(({ tag, q }) => q > 0 && /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(tag))
    .toSorted((a, b) => b.q - a.q || a.index - b.index)
  for (const { tag } of tags) {
    const [lang, ...subtags] = tag.toLowerCase().split('-')
    if (lang === 'en' || lang === 'ja' || lang === 'fr') return lang
    if (lang === 'zh') {
      const script = subtags.find((s) => s.length === 4)
      if (script) return script === 'hant' ? 'zh-tw' : 'zh-cn'
      return subtags.some((s) => ['tw', 'hk', 'mo'].includes(s)) ? 'zh-tw' : 'zh-cn'
    }
  }
  return 'en'
}

/** Endpoints and files never take a language (start.ts:37-41). */
const isEndpointOrFile = (path: string) =>
  /^\/(api(\/|$)|_|@)/.test(path) || (path.split('/').at(-1) ?? '').includes('.')
const isStudio = (path: string) => path === '/studio' || path.startsWith('/studio/')
/**
 * TanStack Router's form of a path: repeated slashes collapse to one
 * (router-core path.js `cleanPath`; on workerd `/ja//faq` answers 307 /ja/faq).
 */
const collapse = (path: string) => path.replace(/\/{2,}/g, '/')
/** Whether a browser on `origin` that follows `location` leaves the site. */
function leavesSite(location: string, origin: string) {
  try {
    return new URL(location, origin).origin !== origin
  } catch {
    return true
  }
}
/** A file or endpoint under a prefix the redirect fixes: the prefix is fixed for it too. */
const fileUnderPrefixToFix = (kind: PrefixKind, stripped: string) =>
  kind !== 'pass' &&
  kind !== 'none' &&
  kind !== 'supported' &&
  kind !== 'studio' &&
  isEndpointOrFile(stripped)

function model(request: Plan): Expected {
  // Every path is judged in the router's form, so the page table sees
  // `/JP//orange-house` as a rename, and `//studio/x` is the Studio, where
  // TanStack Start's own redirect for a leading `//` would send it; the
  // Studio's deep link keeps the slashes after `/studio` as they came.
  const trimmed = request.pathname.replace(/\/+$/, '') || '/'
  const stripped = collapse(trimmed)
  const studioPath = trimmed.replace(/^\/+/, '/')
  const [first = '', ...after] = stripped.split('/').slice(1)
  const lower = first.toLowerCase()
  const target = SUPPORTED_PREFIXES.includes(lower)
    ? lower
    : Object.hasOwn(OLD_PREFIXES, lower)
      ? OLD_PREFIXES[lower]
      : undefined

  let kind: PrefixKind
  let path: string
  let page: Expected['page']
  let languageOf: string | undefined
  let preview: string | undefined
  if (isStudio(studioPath)) {
    // The Studio is served from its host's root: the path after /studio, its
    // trailing slashes gone, is the path there; the development Studio's own
    // root opens the presentation tool on the origin that sent the editor.
    kind = 'studio'
    const studio = `https://${STUDIO_HOSTS[request.dataset]}.sanity.studio`
    const deepLink = studioPath.slice('/studio'.length)
    if (request.dataset === 'development' && deepLink === '') {
      preview = `${request.origin}/`
      path = `${studio}/presentation`
    } else path = studio + deepLink
  } else if (target !== undefined) {
    kind = SUPPORTED_PREFIXES.includes(lower)
      ? first === lower
        ? 'supported'
        : 'wrong case'
      : first === lower
        ? 'old prefix'
        : 'old prefix in wrong case'
    const mapped = mapPage(after)
    page = mapped.page
    path = `/${[target, ...mapped.rest].join('/')}`
  } else if (isEndpointOrFile(stripped)) {
    kind = 'pass'
    path = stripped
  } else {
    kind = 'none'
    languageOf = language(request.acceptLanguage, request.cookieLocale)
    const mapped = mapPage(stripped === '/' ? [] : [first, ...after])
    page = mapped.page
    path = `/${[languageOf, ...mapped.rest].join('/')}`
  }

  const redirect =
    kind === 'none'
      ? { location: path + request.search, status: 307 as const, headers: NEGOTIATED_HEADERS }
      : kind === 'studio'
        ? { location: path + request.search, status: 307 as const, headers: STUDIO_HEADERS }
        : path !== request.pathname
          ? { location: path + request.search, status: 308 as const, headers: {} }
          : undefined
  // The two answers the laws leave open: a request whose only fault is its
  // repeated slashes (the router redirects it once if the middleware does not),
  // and a canonical destination a browser would read as another host.
  const open =
    kind === 'pass' && redirect && leavesSite(path, request.origin)
      ? ('leaves the site' as const)
      : redirect &&
          (kind === 'supported' || kind === 'pass') &&
          page === undefined &&
          collapse(request.pathname) === path
        ? ('repeated slashes only' as const)
        : undefined
  return { path, kind, language: languageOf, redirect, page, open, preview }
}

// ---------------------------------------------------------------------------
// Reach: which boundary a request is at, from the plan and the model alone.

const STATES = [
  'supported prefix',
  'old prefix',
  'old prefix in wrong case',
  'wrong-case locale',
  'no prefix',
  'root',
  'trailing slash',
  'several trailing slashes',
  'slashes only',
  'prefix only after slash',
  'renamed page',
  'house access',
  'removed house',
  'removed page',
  'contact page',
  'page after old prefix',
  'page after language',
  'empty segment',
  'repeated slashes only',
  'page after repeated slash',
  'endpoint',
  'file',
  'file under a prefix to fix',
  'leaves the site',
  'studio',
  'Studio path with trailing slash',
  'Studio deep link',
  'Studio deep link starting with //',
  'Studio after leading slashes',
  'development Studio root',
  'query',
  'remembered language',
  'Chinese script or region',
  'reordered by quality',
  'no supported language',
  'canonical'
] as const
type State = (typeof STATES)[number]

function reached(plan: Plan): Iterable<State> {
  const expected = model(plan)
  const { pathname } = plan
  const trimmed = pathname.replace(/\/+$/, '') || '/'
  const stripped = collapse(trimmed)
  const states = new Set<State>()
  const add = (state: State, when: unknown) => when && states.add(state)
  add('supported prefix', expected.kind === 'supported')
  add('old prefix', expected.kind === 'old prefix')
  add('old prefix in wrong case', expected.kind === 'old prefix in wrong case')
  add('wrong-case locale', expected.kind === 'wrong case')
  add('no prefix', expected.kind === 'none')
  add('root', pathname === '/')
  add('trailing slash', pathname.length > 1 && pathname.endsWith('/'))
  add('several trailing slashes', pathname.length > 2 && pathname.endsWith('//'))
  add('slashes only', /^\/\/+$/.test(pathname))
  add(
    'prefix only after slash',
    pathname !== stripped && stripped.split('/').length === 2 && expected.kind !== 'pass'
  )
  add('renamed page', expected.page === 'renamed')
  add('house access', expected.page === 'house access')
  add('removed house', expected.page === 'removed house')
  add('removed page', expected.page === 'removed page')
  add('contact page', expected.page === 'contact')
  add('page after old prefix', expected.page && expected.kind.startsWith('old prefix'))
  add('page after language', expected.page && expected.kind === 'none')
  add('empty segment', trimmed !== '/' && trimmed.slice(1).split('/').includes(''))
  add('repeated slashes only', expected.open === 'repeated slashes only')
  add('page after repeated slash', expected.page && collapse(trimmed) !== trimmed)
  add('endpoint', /^\/(api(\/|$)|_|@)/.test(stripped))
  add(
    'file',
    expected.kind === 'pass' && isEndpointOrFile(stripped) && !/^\/(api(\/|$)|_|@)/.test(stripped)
  )
  add('file under a prefix to fix', fileUnderPrefixToFix(expected.kind, stripped))
  add('leaves the site', expected.open === 'leaves the site')
  add('studio', expected.kind === 'studio')
  add('Studio path with trailing slash', expected.kind === 'studio' && pathname !== trimmed)
  add('Studio deep link', expected.kind === 'studio' && !/^\/+studio$/.test(trimmed))
  add('Studio deep link starting with //', trimmed.startsWith('/studio//'))
  add('Studio after leading slashes', expected.kind === 'studio' && trimmed.startsWith('//'))
  add('development Studio root', expected.preview !== undefined)
  add('query', plan.search !== '')
  if (expected.kind === 'none') {
    add(
      'remembered language',
      plan.cookieLocale !== undefined && LOCALE_CODES.includes(plan.cookieLocale)
    )
    add(
      'Chinese script or region',
      expected.language?.startsWith('zh') && /zh-/i.test(plan.acceptLanguage ?? '')
    )
    add('reordered by quality', /q=0\.[1-9]/.test(plan.acceptLanguage ?? ''))
    add(
      'no supported language',
      expected.language === 'en' && !/\ben\b/i.test(plan.acceptLanguage ?? '') && !plan.cookieLocale
    )
  }
  add('canonical', expected.redirect === undefined)
  return states
}

const build = (base: History, path: Partial<History>): History => ({
  ...base,
  leading: 0,
  trailing: 0,
  noise: '',
  ...path
})
const at = (word: string, mask = 0): Word => ({ word, mask })

/** One constructed history per boundary; the generated base varies the query, header and cookie. */
const constructed: ReadonlyArray<{
  name: string
  enters: ReadonlyArray<State>
  build: (base: History) => History
}> = [
  {
    name: '/jp/faq',
    enters: ['old prefix'],
    build: (b) => build(b, { prefix: at('jp'), rest: ['faq'] })
  },
  {
    name: '/Zh-hant/contact',
    enters: ['old prefix in wrong case'],
    build: (b) => build(b, { prefix: at('zh-hant', 1), rest: ['contact'] })
  },
  {
    name: '/JP/faq',
    enters: ['old prefix in wrong case'],
    build: (b) => build(b, { prefix: at('jp', 3), rest: ['faq'] })
  },
  {
    name: '/jp/',
    enters: ['old prefix', 'trailing slash', 'prefix only after slash'],
    build: (b) => build(b, { prefix: at('jp'), rest: [], trailing: 1 })
  },
  {
    name: '/jp/orange-house/',
    enters: ['page after old prefix', 'renamed page', 'trailing slash'],
    build: (b) => build(b, { prefix: at('jp'), rest: ['orange-house'], trailing: 1 })
  },
  {
    name: '/zh-CN/orange-house/',
    enters: ['wrong-case locale', 'renamed page', 'trailing slash'],
    build: (b) => build(b, { prefix: at('zh-cn', 24), rest: ['orange-house'], trailing: 1 })
  },
  {
    name: '/zh-CN/faq',
    enters: ['wrong-case locale'],
    build: (b) => build(b, { prefix: at('zh-cn', 24), rest: ['faq'] })
  },
  {
    name: '/en/oranged',
    enters: ['supported prefix', 'renamed page'],
    build: (b) => build(b, { prefix: at('en'), rest: ['oranged'] })
  },
  {
    name: '/fr/apple/access',
    enters: ['house access'],
    build: (b) => build(b, { prefix: at('fr'), rest: ['apple', 'access'] })
  },
  {
    name: '/ja/melon/gallery',
    enters: ['removed house'],
    build: (b) => build(b, { prefix: at('ja'), rest: ['melon', 'gallery'] })
  },
  {
    name: '/en/banana//x',
    enters: ['removed house', 'empty segment'],
    build: (b) => build(b, { prefix: at('en'), rest: ['banana', '', 'faq'] })
  },
  {
    name: '/en/blog',
    enters: ['removed page'],
    build: (b) => build(b, { prefix: at('en'), rest: ['blog'] })
  },
  {
    name: '/zh-tw/contact-us',
    enters: ['contact page'],
    build: (b) => build(b, { prefix: at('zh-tw'), rest: ['contact-us'] })
  },
  {
    name: '/jp//faq',
    enters: ['old prefix', 'empty segment'],
    build: (b) => build(b, { prefix: at('jp'), rest: ['', 'faq'] })
  },
  // Repeated slashes: the router collapses them, so the one hop must too.
  {
    name: '/JP//orange-house/',
    enters: ['old prefix in wrong case', 'renamed page', 'page after repeated slash'],
    build: (b) => build(b, { prefix: at('jp', 3), rest: ['', 'orange-house'], trailing: 1 })
  },
  {
    name: '/zh-tw/apple//access',
    enters: ['house access', 'page after repeated slash', 'supported prefix'],
    build: (b) => build(b, { prefix: at('zh-tw'), rest: ['apple', '', 'access'] })
  },
  {
    name: '//faq',
    enters: ['no prefix', 'empty segment'],
    build: (b) => build(b, { prefix: at('faq'), rest: [], leading: 1 })
  },
  {
    name: '/api//rooms/',
    enters: ['endpoint', 'empty segment', 'trailing slash'],
    build: (b) => build(b, { prefix: at('api'), rest: ['', 'rooms'], trailing: 1 })
  },
  {
    name: '/en//faq',
    enters: ['repeated slashes only', 'supported prefix'],
    build: (b) => build(b, { prefix: at('en'), rest: ['', 'faq'] })
  },
  {
    name: '/en/./faq',
    enters: ['canonical', 'supported prefix'],
    build: (b) => build(b, { prefix: at('en'), rest: ['.', 'faq'] })
  },
  {
    name: '/orange-house',
    enters: ['no prefix', 'page after language'],
    build: (b) => build(b, { prefix: at('orange-house'), rest: [] })
  },
  { name: '/faq', enters: ['no prefix'], build: (b) => build(b, { prefix: at('faq'), rest: [] }) },
  {
    name: '/',
    enters: ['root', 'no prefix'],
    build: (b) => build(b, { prefix: at(''), rest: [] })
  },
  {
    name: '//',
    enters: ['slashes only', 'trailing slash'],
    build: (b) => build(b, { prefix: at(''), rest: [], trailing: 1 })
  },
  {
    name: '/en/faq//',
    enters: ['several trailing slashes'],
    build: (b) => build(b, { prefix: at('en'), rest: ['faq'], trailing: 2 })
  },
  {
    name: '/api/rooms',
    enters: ['endpoint'],
    build: (b) => build(b, { prefix: at('api'), rest: ['rooms'] })
  },
  {
    name: '/robots.txt',
    enters: ['file'],
    build: (b) => build(b, { prefix: at('robots.txt'), rest: [] })
  },
  {
    name: '/JA/x.png',
    enters: ['file under a prefix to fix'],
    build: (b) => build(b, { prefix: at('ja', 3), rest: ['x.png'] })
  },
  {
    name: '//favicon.ico/',
    enters: ['empty segment', 'file', 'trailing slash'],
    build: (b) => build(b, { prefix: at(''), rest: ['favicon.ico'], trailing: 1 })
  },
  {
    name: '/studio/',
    enters: ['studio', 'trailing slash', 'Studio path with trailing slash'],
    build: (b) => build(b, { prefix: at('studio'), rest: [], trailing: 1 })
  },
  {
    name: '/studio/faq/gallery',
    enters: ['studio', 'Studio deep link'],
    build: (b) => build(b, { prefix: at('studio'), rest: ['faq', 'gallery'] })
  },
  {
    name: '/studio/faq//',
    enters: ['Studio deep link', 'Studio path with trailing slash', 'several trailing slashes'],
    build: (b) => build(b, { prefix: at('studio'), rest: ['faq'], trailing: 2 })
  },
  {
    name: '/studio//faq',
    enters: ['Studio deep link starting with //'],
    build: (b) => build(b, { prefix: at('studio'), rest: ['', 'faq'], dataset: 'production' })
  },
  {
    name: '//studio/x.png/',
    enters: ['Studio after leading slashes', 'Studio deep link', 'Studio path with trailing slash'],
    build: (b) => build(b, { prefix: at('studio'), rest: ['x.png'], leading: 1, trailing: 1 })
  },
  {
    name: '//studio',
    enters: ['Studio after leading slashes', 'studio'],
    build: (b) => build(b, { prefix: at('studio'), rest: [], leading: 1 })
  },
  {
    name: 'development /studio/',
    enters: ['development Studio root', 'Studio path with trailing slash'],
    build: (b) => build(b, { prefix: at('studio'), rest: [], trailing: 1, dataset: 'development' })
  },
  {
    name: 'development /studio?a=1',
    enters: ['development Studio root', 'query'],
    build: (b) =>
      build(b, { prefix: at('studio'), rest: [], search: '?a=1&b', dataset: 'development' })
  },
  // One history per old prefix, so dropping any row of the table shows.
  ...['zh', 'zh-hans', 'zh-sg', 'zh-hk', 'zh-mo', 'ko', 'kr'].map((old) => ({
    name: `/${old}/…`,
    enters: ['old prefix'] as const,
    build: (b: History) => build(b, { prefix: at(old), rest: b.rest })
  })),
  {
    name: '/en/faq',
    enters: ['canonical', 'supported prefix'],
    build: (b) => build(b, { prefix: at('en'), rest: ['faq'] })
  },
  {
    name: 'query',
    enters: ['query', 'old prefix'],
    build: (b) => build(b, { prefix: at('jp'), rest: ['faq'], search: '?a=1&b' })
  },
  {
    name: 'cookie',
    enters: ['remembered language'],
    build: (b) => build(b, { prefix: at('faq'), rest: [], cookie: 'zh-TW' })
  },
  {
    name: 'zh-Hant-CN',
    enters: ['Chinese script or region'],
    build: (b) =>
      build(b, {
        prefix: at('faq'),
        rest: [],
        cookie: undefined,
        accept: [{ word: 'zh-Hant-CN', mask: 0, q: '' }]
      })
  },
  {
    name: 'en;q=0.1,ja;q=0.9',
    enters: ['reordered by quality'],
    build: (b) =>
      build(b, {
        prefix: at('faq'),
        rest: [],
        cookie: undefined,
        accept: [
          { word: 'en', mask: 0, q: '0.1' },
          { word: 'ja', mask: 0, q: '0.9' }
        ]
      })
  },
  {
    name: 'de,ko',
    enters: ['no supported language'],
    build: (b) =>
      build(b, {
        prefix: at('faq'),
        rest: [],
        cookie: undefined,
        accept: [
          { word: 'de', mask: 0, q: '' },
          { word: 'ko', mask: 0, q: '' }
        ]
      })
  }
]

// ---------------------------------------------------------------------------
// The driver: the real decision, then the decision where its Location lands.

type Decision = { redirect: RoutingRedirect | null } | { error: string }

/** The decision as `app/start.ts` composes it: a site redirect, else the Studio, else none. */
function decide(request: Plan): Decision {
  try {
    const redirect = resolveRedirect(request) ?? resolveStudioRedirect(request)
    // Copied into plain data, so the trace holds what was answered then. A
    // missing or non-object `headers` is kept as it came, so permanence sees it.
    if (!redirect) return { redirect: null }
    const { headers } = redirect
    return {
      redirect: {
        ...redirect,
        headers: typeof headers === 'object' && headers ? { ...headers } : headers
      }
    }
  } catch (error) {
    return { error: String(error) }
  }
}

/**
 * What the app answers after the middleware lets a request through: TanStack
 * Router redirects a path with repeated slashes to it collapsed
 * (router-core path.js `cleanPath`; on workerd `/ja//faq` → 307 /ja/faq,
 * `/api//rooms` → 307 /api/rooms). Restated, as the router is not run here.
 */
const routerRedirect = (pathname: string, search: string): RoutingRedirect | null =>
  /\/\//.test(pathname)
    ? { location: pathname.replace(/\/{2,}/g, '/') + search, status: 307, headers: {} }
    : null

function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const first = decide(plan)
  observe('decision', first)
  if (!('redirect' in first) || !first.redirect) return
  // A browser resolves the Location against the page; off the site, law 8 judges.
  let next: URL
  try {
    next = new URL(first.redirect.location, plan.origin)
  } catch {
    return observe('next hop', { offSite: 'not a URL' })
  }
  if (next.origin !== plan.origin) return observe('next hop', { offSite: next.origin })
  const second = decide({ ...plan, pathname: next.pathname, search: next.search })
  observe(
    'next hop',
    'redirect' in second && !second.redirect
      ? { redirect: routerRedirect(next.pathname, next.search) }
      : second
  )
}

// ---------------------------------------------------------------------------
// Checks, one law each, over the trace.

const decisionOf = (trace: ReadonlyArray<Observation>) =>
  trace.find((o) => o.checkpoint === 'decision')?.value as Decision | undefined
const redirectOf = (trace: ReadonlyArray<Observation>) => {
  const decision = decisionOf(trace)
  return decision && 'redirect' in decision ? decision.redirect : undefined
}

/** Fails any law at once when production threw: no law is owed a value from a throw. */
function threw(trace: ReadonlyArray<Observation>, law: string) {
  const decision = decisionOf(trace)
  return decision && 'error' in decision
    ? violation('decision', `resolveRedirect threw: ${decision.error}`, law)
    : undefined
}

/**
 * The answers the laws accept beside the model's: a request whose only fault
 * is its repeated slashes may get no redirect (the router then redirects it
 * once); a file path whose canonical form a browser reads as another host may
 * get no redirect, or any one that stays on the site (law 8 forbids the
 * canonical one).
 */
function allowed(plan: Plan, expected: Expected, actual: RoutingRedirect | null) {
  const location = actual?.location ?? null
  if (location === (expected.redirect?.location ?? null)) return true
  if (expected.open === 'repeated slashes only') return location === null
  return (
    expected.open === 'leaves the site' && (location === null || !leavesSite(location, plan.origin))
  )
}

/** The whole decision, as the model owes it, for laws that judge the destination. */
function destination(
  plan: Plan,
  trace: ReadonlyArray<Observation>,
  expected: Expected,
  law: string
) {
  const actual = redirectOf(trace) ?? null
  if (allowed(plan, expected, actual)) return pass
  return (
    differs('decision', law, actual?.location ?? null, expected.redirect?.location ?? null) ?? pass
  )
}

const LAW = {
  oneHop: 'one hop',
  legacy: 'legacy mapping',
  canonical: 'canonical form',
  permanence: 'permanence',
  query: 'query kept',
  language: 'language detection',
  endpoints: 'unprefixed endpoints pass through',
  onSite: 'stays on site',
  studio: 'Studio in one hop'
} as const

const shared = {
  resolve,
  model: (plan: Plan) => model(plan),
  reached: (plan: Plan) => reached(plan),
  driver
}

/** URL-shaped paths never read as another host: `new URL` turns `\\` into `/` and drops tabs. */
const urlSource = {
  arbitrary: urlHistories,
  states: STATES.filter((s) => s !== 'leaves the site'),
  measured: ['leaves the site' as const],
  runs: 100,
  fixedSeeds: [1],
  constructed
}

oracleProperty({
  id: 'redirects: one hop',
  law: {
    statement:
      'For every request, a redirect goes straight to a URL that gets no further redirect: the decision, as app/start.ts composes it, applied to where the Location lands answers no redirect.',
    authority:
      'Decision by melkir (GitHub melkir), 2026-12-05: every redirect should be a single hop, trailing slash included (`/jp/orange-house/` → 308 /ja/orange; `/zh-CN/orange-house/` → 308 /zh-cn/orange). Decision by melkir (GitHub melkir), 2026-12-06: a /studio path with trailing slashes goes straight to the hosted Studio in one 307, as /studio does.',
    limits:
      'A Location off the site (the hosted Studio, or one the stays-on-site law rejects) gets no second decision here.'
  },
  histories: urlSource,
  ...shared,
  owns: [
    'lib/redirects.ts#resolveRedirect',
    'lib/redirects.ts#resolveStudioRedirect',
    'i18n/routing.ts#prefixToLocale',
    'i18n/routing.ts#localeToPrefix',
    'i18n/routing.ts#routing'
  ],
  check: (plan, trace) => {
    const failed = threw(trace, LAW.oneHop)
    if (failed) return failed
    const next = trace.find((o) => o.checkpoint === 'next hop')?.value as
      | Decision
      | { offSite: string }
      | undefined
    if (!next || 'offSite' in next) return pass
    if ('error' in next)
      return violation('next hop', `the second decision threw: ${next.error}`, LAW.oneHop)
    return (
      differs(
        'next hop',
        LAW.oneHop,
        next.redirect,
        null,
        `${redirectOf(trace)?.location} redirects again`
      ) ?? pass
    )
  },
  calibrations: [
    {
      name: 'a second hop',
      law: LAW.oneHop,
      history: { constructed: '/jp/faq' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'next hop'
            ? { ...o, value: { redirect: { location: '/ja/faq', status: 308, headers: {} } } }
            : o
        )
    },
    {
      name: '/studio/ through /studio',
      law: LAW.oneHop,
      history: { constructed: '/studio/' },
      corrupt: (trace, plan) => [
        {
          checkpoint: 'decision',
          value: { redirect: { location: `/studio${plan.search}`, status: 308, headers: {} } }
        },
        {
          checkpoint: 'next hop',
          value: {
            redirect: {
              location: 'https://guesthouseosaka.sanity.studio/',
              status: 307,
              headers: STUDIO_HEADERS
            }
          }
        }
      ]
    }
  ]
})

oracleProperty({
  id: 'redirects: legacy mapping',
  law: {
    statement:
      'For every old locale prefix (jp → ja; zh, zh-hans, zh-sg → zh-cn; zh-hant, zh-hk, zh-mo → zh-tw; ko, kr → en), in any case, the redirect goes to the new locale with the rest of the path kept; for every renamed or removed page in the redirects.ts table, it goes to the page the table lists.',
    authority:
      'lib/redirects.ts at 94f176ce:19-47 (legacy URLs "still carry links and search ranking"), :53 "Where a legacy pathname now lives", now OLD_PREFIXES and PAGE_REDIRECTS; e2e/routing.spec.ts:3-4; Decision by melkir (GitHub melkir), 2026-12-05: old prefixes match in any case (`/JP/faq` → 308 /ja/faq).',
    limits:
      'Page names match in their own case only. Pathnames are WHATWG-serialized; `/%6Ap` is not `jp`.'
  },
  histories: urlSource,
  ...shared,
  owns: [
    'lib/redirects.ts#resolveRedirect',
    'i18n/routing.ts#prefixToLocale',
    'i18n/routing.ts#localeToPrefix',
    'i18n/routing.ts#routing'
  ],
  check: (plan, trace, expected) => {
    const failed = threw(trace, LAW.legacy)
    if (failed) return failed
    if (!expected.kind.startsWith('old prefix') && expected.page === undefined) return pass
    return destination(plan, trace, expected, LAW.legacy)
  },
  calibrations: [
    {
      name: 'the old prefix kept',
      law: LAW.legacy,
      history: { constructed: '/jp/faq' },
      corrupt: (trace, plan) =>
        trace.map((o) =>
          o.checkpoint === 'decision'
            ? {
                ...o,
                value: {
                  redirect: {
                    location: `/en${plan.pathname}${plan.search}`,
                    status: 307,
                    headers: NEGOTIATED_HEADERS
                  }
                }
              }
            : o
        )
    }
  ]
})

oracleProperty({
  id: 'redirects: canonical form',
  law: {
    statement:
      'For every path outside /studio that has a locale prefix or is an endpoint or file, the decision is the one redirect to its canonical form (the lowercase current prefix, the current page, no trailing slash, no repeated slashes, the rest of the path and the query kept), or none when the path is already in it.',
    authority:
      'app/start.ts at 94f176ce:48 ("trailing slashes"), :69 ("A known locale in the wrong case (`/zh-CN/faq`) keeps its path"), now the resolveRedirect comment in lib/redirects.ts. Decision by melkir (GitHub melkir), 2026-12-06: /JA/logo.png and other asset-like paths under an upper-case locale prefix are canonicalized to the lower-case prefix (/ja/logo.png), the one rule for every path.',
    limits:
      'A path whose only fault is repeated slashes may get no redirect (the router redirects it once) or the 308 to it collapsed. A file path whose canonical form a browser reads as another host may get no redirect or any on-site one. Unprefixed pages are judged by the language law, /studio paths by the Studio law.'
  },
  histories: urlSource,
  ...shared,
  owns: [
    'lib/redirects.ts#resolveRedirect',
    'i18n/routing.ts#prefixToLocale',
    'i18n/routing.ts#localeToPrefix',
    'i18n/routing.ts#routing'
  ],
  check: (plan, trace, expected) => {
    const failed = threw(trace, LAW.canonical)
    if (failed) return failed
    if (expected.kind === 'studio' || expected.kind === 'none') return pass
    return destination(plan, trace, expected, LAW.canonical)
  },
  calibrations: [
    {
      name: 'the trailing slash kept',
      law: LAW.canonical,
      history: { constructed: '/en/faq//' },
      corrupt: (trace, plan) =>
        trace.map((o) =>
          o.checkpoint === 'decision'
            ? {
                ...o,
                value: {
                  redirect: { location: plan.pathname + plan.search, status: 308, headers: {} }
                }
              }
            : o
        )
    },
    {
      name: 'a file keeps its upper-case prefix',
      law: LAW.canonical,
      history: { constructed: '/JA/x.png' },
      corrupt: () => [{ checkpoint: 'decision', value: { redirect: null } }]
    },
    {
      name: 'an unsolicited redirect',
      law: LAW.canonical,
      history: { constructed: '/en/faq' },
      corrupt: (_trace, plan) => [
        {
          checkpoint: 'decision',
          value: { redirect: { location: `/ja/faq${plan.search}`, status: 308, headers: {} } }
        }
      ]
    }
  ]
})

oracleProperty({
  id: 'redirects: permanence',
  law: {
    statement:
      'Every redirect is 308, except when the destination depends on the visitor’s language (no locale prefix): then it is 307 with Cache-Control "private, max-age=86400" and Vary "Accept-Language, Cookie"; and except a /studio path: then it is 307 with X-Robots-Tag "noindex, nofollow".',
    authority:
      'app/start.ts at 94f176ce:15-31, 75-84; lib/cache-control.ts:4-16; e2e/routing.spec.ts:30-49, 56-80.',
    limits: 'Judges the headers the decisions hand app/start.ts, not the Response it builds.'
  },
  histories: urlSource,
  ...shared,
  owns: [
    'lib/redirects.ts#resolveRedirect',
    'lib/redirects.ts#resolveStudioRedirect',
    'i18n/routing.ts#prefixToLocale',
    'i18n/routing.ts#localeToPrefix',
    'i18n/routing.ts#routing'
  ],
  check: (_plan, trace, expected) => {
    const failed = threw(trace, LAW.permanence)
    if (failed) return failed
    const actual = redirectOf(trace)
    if (!actual) return pass
    const [status, headers] =
      expected.kind === 'none'
        ? [307, NEGOTIATED_HEADERS]
        : expected.kind === 'studio'
          ? [307, STUDIO_HEADERS]
          : [308, {}]
    return (
      differs('decision', LAW.permanence, actual.status, status) ??
      differs('decision', LAW.permanence, actual.headers, headers) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'a 308 to the visitor language',
      law: LAW.permanence,
      history: { constructed: '/faq' },
      corrupt: (trace) =>
        trace.map((o) => {
          const value = o.value as Decision
          return o.checkpoint === 'decision' && 'redirect' in value && value.redirect
            ? { ...o, value: { redirect: { ...value.redirect, status: 308 } } }
            : o
        })
    },
    {
      name: 'a shared cache for the visitor language',
      law: LAW.permanence,
      history: { constructed: '/' },
      corrupt: (trace) =>
        trace.map((o) => {
          const value = o.value as Decision
          return o.checkpoint === 'decision' && 'redirect' in value && value.redirect
            ? { ...o, value: { redirect: { ...value.redirect, headers: {} } } }
            : o
        })
    }
  ]
})

oracleProperty({
  id: 'redirects: query kept',
  law: {
    statement:
      'For every redirect outside /studio, the destination carries the request’s query unchanged.',
    authority: 'app/start.ts at 94f176ce:10-12 (the Location is the pathname plus `url.search`).',
    limits:
      'Queries are what `URL.search` gives: empty, or `?` and at least one character. A /studio path’s query is judged by the Studio law.'
  },
  histories: urlSource,
  ...shared,
  owns: [
    'lib/redirects.ts#resolveRedirect',
    'i18n/routing.ts#prefixToLocale',
    'i18n/routing.ts#localeToPrefix',
    'i18n/routing.ts#routing'
  ],
  check: (plan, trace, expected) => {
    const failed = threw(trace, LAW.query)
    if (failed) return failed
    const actual = redirectOf(trace)
    if (!actual || expected.kind === 'studio') return pass
    // The query a browser sends on the next request, not text after a `?` in a fragment.
    let search: string
    try {
      search = new URL(actual.location, plan.origin).search
    } catch {
      return violation('decision', `${JSON.stringify(actual.location)} is no URL`, LAW.query)
    }
    return differs('decision', LAW.query, search, plan.search) ?? pass
  },
  calibrations: [
    {
      name: 'the query dropped',
      law: LAW.query,
      history: { constructed: 'query' },
      corrupt: (trace) =>
        trace.map((o) => {
          const value = o.value as Decision
          return o.checkpoint === 'decision' && 'redirect' in value && value.redirect
            ? {
                ...o,
                value: {
                  redirect: { ...value.redirect, location: value.redirect.location.split('?')[0] }
                }
              }
            : o
        })
    },
    {
      name: 'the query in a fragment',
      law: LAW.query,
      history: { constructed: 'query' },
      corrupt: (_trace, plan) => [
        {
          checkpoint: 'decision',
          value: { redirect: { location: `/ja/faq#note${plan.search}`, status: 308, headers: {} } }
        }
      ]
    }
  ]
})

oracleProperty({
  id: 'redirects: language detection',
  law: {
    statement:
      'For every Accept-Language and cookie, an unprefixed path goes to the cookie’s locale when it equals a supported locale, else to the closest Accept-Language match, else to en, followed by its current page in canonical form and the query.',
    authority:
      'lib/redirects.ts negotiateLocale comment ("their remembered choice first, then the best match … by BCP 47 distance … else the default"); lib/__tests__/redirects.test.ts negotiateLocale cases; e2e/routing.spec.ts:44-52.',
    limits:
      'The closest match is modeled for English, Japanese, French and Chinese tags (Chinese by script, then region), as the first acceptable tag by q; CLDR matches across languages (br → fr, yue → zh-TW) and the distance between two acceptable tags of different supported languages are not modeled, and headers hold no such tags.'
  },
  histories: urlSource,
  ...shared,
  owns: [
    'lib/redirects.ts#resolveRedirect',
    'i18n/routing.ts#prefixToLocale',
    'i18n/routing.ts#localeToPrefix',
    'i18n/routing.ts#routing'
  ],
  check: (plan, trace, expected) => {
    const failed = threw(trace, LAW.language)
    if (failed) return failed
    if (expected.kind !== 'none') return pass
    return destination(plan, trace, expected, LAW.language)
  },
  calibrations: [
    {
      name: 'the cookie ignored',
      law: LAW.language,
      history: { constructed: 'cookie' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'decision'
            ? {
                ...o,
                value: {
                  redirect: { location: '/en/faq', status: 307, headers: NEGOTIATED_HEADERS }
                }
              }
            : o
        )
    },
    {
      name: 'a lost page path',
      law: LAW.language,
      history: { constructed: 'de,ko' },
      corrupt: (_trace, plan) => [
        {
          checkpoint: 'decision',
          value: {
            redirect: { location: `/en${plan.search}`, status: 307, headers: NEGOTIATED_HEADERS }
          }
        }
      ]
    }
  ]
})

oracleProperty({
  id: 'redirects: unprefixed endpoints pass through',
  law: {
    statement:
      'For every /api…, /_…, /@… path and every path whose last segment contains a dot, there is no redirect to the visitor’s language: it passes through, or goes to its own canonical form (no trailing slash, no repeated slashes, a known prefix in lowercase).',
    authority:
      'app/start.ts at 94f176ce:37-41, now isUnlocalized in lib/redirects.ts ("Paths the locale prefix never applies to: endpoints … and files").',
    limits:
      '`/api…` means the segment `api` (`/apix` is a page). Trailing slashes are dropped first, so `/x.png/` is a file. A /studio path (`/studio/x.png`) goes to the Studio, which the Studio law judges.'
  },
  histories: urlSource,
  ...shared,
  owns: [
    'lib/redirects.ts#resolveRedirect',
    'i18n/routing.ts#prefixToLocale',
    'i18n/routing.ts#localeToPrefix',
    'i18n/routing.ts#routing'
  ],
  check: (plan, trace, expected) => {
    const failed = threw(trace, LAW.endpoints)
    if (failed) return failed
    const path = collapse(plan.pathname.replace(/\/+$/, '') || '/')
    if (expected.kind === 'studio' || !isEndpointOrFile(path)) return pass
    return destination(plan, trace, expected, LAW.endpoints)
  },
  calibrations: [
    {
      name: 'an endpoint sent to a language',
      law: LAW.endpoints,
      history: { constructed: '/api/rooms' },
      corrupt: (trace, plan) =>
        trace.map((o) =>
          o.checkpoint === 'decision'
            ? {
                ...o,
                value: {
                  redirect: {
                    location: `/en${plan.pathname}`,
                    status: 307,
                    headers: NEGOTIATED_HEADERS
                  }
                }
              }
            : o
        )
    },
    {
      name: 'an endpoint sent permanently to a language',
      law: LAW.endpoints,
      history: { constructed: '/api/rooms' },
      corrupt: (_trace, plan) => [
        {
          checkpoint: 'decision',
          value: {
            redirect: { location: `/en${plan.pathname}${plan.search}`, status: 308, headers: {} }
          }
        }
      ]
    }
  ]
})

/** A Location's query parameters other than `preview`, as a browser's URL parser reads them. */
const paramsBesidePreview = (url: URL) =>
  [...url.searchParams].filter(([name]) => name !== 'preview')

oracleProperty({
  id: 'redirects: Studio in one hop',
  law: {
    statement:
      'For every /studio path, with or without extra leading or trailing slashes, the decision is one 307 to the hosted Studio of the build’s dataset (guesthouseosaka for production, guesthouseosaka-dev for development), at the path after /studio without its trailing slashes and with the query kept, on the Studio’s host; the development Studio’s own root opens /presentation with `preview` set to the serving origin plus `/`.',
    authority:
      'app/start.ts at 94f176ce:9-31 (redirectToStudio: "deep links (`/studio/structure/faq`) carry over without the prefix", "opens on the build that sent the editor there"), now resolveStudioRedirect in lib/redirects.ts; lib/config.ts SANITY_STUDIO_HOSTS comment; e2e/routing.spec.ts:56-80. Decision by melkir (GitHub melkir), 2026-12-06: a /studio path with trailing slashes goes straight to the hosted Studio in one 307, as /studio does.',
    limits:
      'Locations are compared as the WHATWG URL parser resolves them. At the development root the request’s other query parameters are compared as parsed pairs, in order, not byte for byte. The middleware’s Response is not built.'
  },
  histories: urlSource,
  ...shared,
  owns: ['lib/redirects.ts#resolveStudioRedirect', 'lib/redirects.ts#resolveRedirect'],
  check: (_plan, trace, expected) => {
    const failed = threw(trace, LAW.studio)
    if (failed) return failed
    if (expected.kind !== 'studio' || !expected.redirect) return pass
    const actual = redirectOf(trace)
    if (!actual) return violation('decision', 'a Studio path got no redirect', LAW.studio)
    const header =
      differs('decision', LAW.studio, actual.status, 307) ??
      differs('decision', LAW.studio, actual.headers, STUDIO_HEADERS)
    if (header) return header
    let got: URL
    try {
      got = new URL(actual.location)
    } catch {
      return violation('decision', `${JSON.stringify(actual.location)} is no URL`, LAW.studio)
    }
    const owed = new URL(expected.redirect.location)
    if (expected.preview === undefined)
      return differs('decision', LAW.studio, got.href, owed.href) ?? pass
    return (
      differs('decision', LAW.studio, got.origin + got.pathname, owed.origin + owed.pathname) ??
      differs('decision', LAW.studio, got.searchParams.getAll('preview'), [expected.preview]) ??
      differs('decision', LAW.studio, paramsBesidePreview(got), paramsBesidePreview(owed)) ??
      pass
    )
  },
  calibrations: [
    {
      name: '/studio/ to /studio first',
      law: LAW.studio,
      history: { constructed: '/studio/' },
      corrupt: (trace, plan) =>
        trace.map((o) =>
          o.checkpoint === 'decision'
            ? {
                ...o,
                value: { redirect: { location: `/studio${plan.search}`, status: 308, headers: {} } }
              }
            : o
        )
    },
    {
      name: 'a deep link sent off the Studio host',
      law: LAW.studio,
      history: { constructed: '/studio//faq' },
      corrupt: (trace, plan) =>
        trace.map((o) =>
          o.checkpoint === 'decision'
            ? {
                ...o,
                value: {
                  redirect: {
                    location: `https://faq/${plan.search}`,
                    status: 307,
                    headers: STUDIO_HEADERS
                  }
                }
              }
            : o
        )
    },
    {
      name: 'the development root without its preview',
      law: LAW.studio,
      history: { constructed: 'development /studio?a=1' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'decision'
            ? {
                ...o,
                value: {
                  redirect: {
                    location: 'https://guesthouseosaka-dev.sanity.studio/presentation?a=1&b',
                    status: 307,
                    headers: STUDIO_HEADERS
                  }
                }
              }
            : o
        )
    }
  ]
})

const ON_SITE_STATES: ReadonlyArray<State> = [
  'leaves the site',
  'old prefix',
  'slashes only',
  'trailing slash'
]

const anyConstructed: ReadonlyArray<{
  name: string
  enters: ReadonlyArray<State>
  build: (base: History) => History
}> = [
  ...constructed
    .filter((c) => c.name === '//favicon.ico/' || c.name === '//')
    .map((c) => ({ ...c, enters: c.enters.filter((s) => ON_SITE_STATES.includes(s)) })),
  {
    name: '/\\evil.com/',
    enters: ['leaves the site'],
    build: (b) => build(b, { prefix: at(''), rest: [], noise: '\\evil.com', trailing: 1 })
  },
  {
    name: '/<tab>/evil.com/',
    enters: ['leaves the site'],
    build: (b) => build(b, { prefix: at(''), rest: [], noise: '\t/evil.com', trailing: 1 })
  },
  {
    name: '/jp/\\evil.com/',
    enters: ['old prefix'],
    build: (b) => build(b, { prefix: at('jp'), rest: [], noise: '/\\evil.com', trailing: 1 })
  }
]

oracleProperty({
  id: 'redirects: stays on site',
  law: {
    statement:
      'For every path outside /studio, the decision returns, and any Location is a path on this host: it starts with one `/`, never with `//` or `/\\`, and a browser on the serving origin resolves it to that origin.',
    authority:
      'app/start.ts at 94f176ce:10, now RoutingRedirect in lib/redirects.ts ("a relative `Location`, which keeps whichever host served the request").',
    limits:
      'Any string after the first slash, lone surrogates, tabs and newlines included; the query, header and cookie stay URL-shaped.'
  },
  histories: {
    arbitrary: anyHistories,
    states: ON_SITE_STATES,
    measured: STATES.filter((s) => !ON_SITE_STATES.includes(s)),
    runs: 200,
    fixedSeeds: [1],
    constructed: anyConstructed
  },
  ...shared,
  resolve: resolveRaw,
  owns: [
    'lib/redirects.ts#resolveRedirect',
    'i18n/routing.ts#prefixToLocale',
    'i18n/routing.ts#localeToPrefix',
    'i18n/routing.ts#routing'
  ],
  check: (plan, trace, expected) => {
    const failed = threw(trace, LAW.onSite)
    if (failed) return failed
    const actual = redirectOf(trace)
    if (!actual || expected.kind === 'studio') return pass
    const location = actual.location
    // The spelling, and where a browser goes: it drops tabs and newlines first.
    const onSite =
      location.startsWith('/') &&
      !location.startsWith('//') &&
      !location.startsWith('/\\') &&
      !leavesSite(location, plan.origin)
    return (
      differs(
        'decision',
        LAW.onSite,
        onSite,
        true,
        `Location ${JSON.stringify(location)} leaves the site`
      ) ?? pass
    )
  },
  calibrations: [
    {
      name: 'a protocol-relative Location',
      law: LAW.onSite,
      history: { constructed: '//' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'decision'
            ? { ...o, value: { redirect: { location: '//evil.com', status: 308, headers: {} } } }
            : o
        )
    },
    {
      name: 'a Location a browser reads as //',
      law: LAW.onSite,
      history: { constructed: '//' },
      corrupt: () => [
        {
          checkpoint: 'decision',
          value: { redirect: { location: '/\t/evil.com', status: 308, headers: {} } }
        }
      ]
    },
    {
      name: 'a throw',
      law: LAW.onSite,
      history: { constructed: '//' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'decision' ? { ...o, value: { error: 'TypeError' } } : o
        )
    }
  ]
})
