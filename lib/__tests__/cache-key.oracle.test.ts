// @vitest-environment node

/*
This oracle owns the gateway's promise that campaign parameters change neither
the cached page nor where a redirect goes: the URL `withoutTrackingParams`
hands to the site, the `Location` that `withTrackingParams` rebuilds, and
whether `hasCookie` sends a draft-mode visitor past the cache. It owns
`lib/cache-key.ts`, as `app/worker.ts` calls it.

```ts
withoutTrackingParams(new URL('https://guesthouseosaka.com/en?flag&q=a%20b&utm_source=ig#top'))
// → url 'https://guesthouseosaka.com/en?flag&q=a%20b#top': the URL without the campaign param
// → tracking: the campaign params it had, in order, with duplicates
withTrackingParams('/ja/orange?photo=2#map', tracking) // → '/ja/orange?photo=2&utm_campaign=%93%FA#map'
withTrackingParams('//evil.com', tracking) // → '//evil.com': unchanged, and never off-site
hasCookie('NEXT_LOCALE=ja; __sanity_draft_mode=1.sig', '__sanity_draft_mode') // → true when cookie-es finds it
hasCookie('__sanity_draft_mode\t=1', '__sanity_draft_mode') // → true: spaces and tabs around the name are trimmed
```

Why can't the gateway rebuild the query from `url.searchParams`? Because a
`URLSearchParams` round trip is not the identity: `?flag&utm_source=x` comes
back as `?flag=`, `q=a%20b` as `q=a+b`, and a Shift_JIS campaign value
`%93%FA` as `%EF%BF%BD`, so a campaign visit would miss the cached page and a
redirect would lose its attribution.

Three parts make the behavior necessary. The pieces: a query is an ordered
list of raw `name=value` pieces between `&`, and a piece is a campaign param
when its name, form-decoded, starts with `utm_` or is one of the listed click
ids. The site path: a `Location` a browser resolves to a path on this site
without naming a host. The draft cookie: the one cookie-es, the app's cookie
parser, finds under `__sanity_draft_mode`.

The laws. Same key: for every URL and every set of campaign pieces inserted
anywhere in its query, the URL handed to the site is byte for byte the one
handed over for the URL without them ("left out of the cache key",
lib/cache-key.ts:2-5). Exact strip: for every URL, `tracking` holds exactly
its campaign params as written, in order and with duplicates, and every other
piece, the path and the hash are kept as written. Attribution survives: for every site
path and every list the strip returns, the redirect goes to the same path,
query and hash, with the campaign pieces appended byte for byte, before the hash and before
any trailing control characters a browser drops (`'/en\x01'` must not
become `/en%01?…`). Other
Locations unchanged: everything else (`https://…`, `//host`, `/\host`,
`/\t/host`, `/\[`, relative) comes back as given, and a site path never comes
back off-site (`/en/..//evil.com` resolves to `//evil.com` on this site, and
must not become the protocol-relative `//evil.com?…`). Draft mode skips the
cache: `hasCookie` is true exactly when cookie-es finds the draft cookie,
spaces and tabs on both sides of the name trimmed as RFC 6265 §5.2 does
(Decision by melkir (GitHub melkir), 2026-12-06), but not a no-break space,
`\v` or `\f`. No
throw: all three return for every input of their types; a throw in the
gateway is a 500.

How the oracle knows. The model splits the query into pieces and decodes names
with its own form decoder; it never calls `URLSearchParams`. Places are
compared through the WHATWG URL parser, the browser's own resolution, against
two unrelated bases, so a location that names a host cannot pass as a path;
a place keeps whether it has a fragment, since `/en#` drops the request's
fragment and `/en` inherits it. Bytes the parser would re-encode are compared
raw: the tracking entries, and the campaign pieces a Location ends with (`a b`
and `a%20b` are one place).
The histories insert campaign pieces, their names percent-encoded in places
(`%67clid`), between pieces that `URLSearchParams` rewrites, near-miss names
(`UTM_source`, `gclid+`, `?utm_source`, a UTF-8 BOM before `utm_`), and
Locations that reach another host by slashes, backslashes, tabs, dot segments
or an unparseable host. The drivers call the three exports
as `app/worker.ts` composes them and record a throw as an observation.

Limits. The worker's own `Request` and `Response` plumbing is not run, since
`cloudflare:workers` does not load in Vitest. Names are case-sensitive. Campaign
pieces move to the end of a redirect's query. Location grammars leave out a
leading tab, space or backslash before the first `/` (`\t/en`, `\en`): a
browser resolves those to site paths, and whether they count as plain paths is
not settled.
*/

import { DRAFT_MODE_COOKIE } from '@/sanity/lib/draft-mode.server'
import { differs, oracleProperty, pass, violation, type Observation } from '@tanstack/oracles'
import * as fc from 'fast-check'
import { vi } from 'vitest'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { hasCookie, withoutTrackingParams, withTrackingParams } from '../cache-key'

// sanity/lib/draft-mode.server.ts gives the draft cookie's name; its `@/env`
// import reads `cloudflare:workers`, which only workerd provides, and the name
// needs nothing from it.
vi.mock('@/env', () => ({ env: {} }))

// ---------------------------------------------------------------------------
// The model's vocabulary. Nothing here reads production.
// ---------------------------------------------------------------------------

/**
 * The campaign parameters: every `utm_*` name (docs/architecture.md, Workers
 * Cache) and the click ids lib/cache-key.ts lists. The list is the contract,
 * so it is written out again here rather than imported.
 */
const CLICK_IDS = [
  '_gl',
  'dclid',
  'fbclid',
  'gad_campaignid',
  'gad_source',
  'gbraid',
  'gclid',
  'igshid',
  'li_fat_id',
  'mc_cid',
  'mc_eid',
  'msclkid',
  'srsltid',
  'ttclid',
  'twclid',
  'wbraid',
  'yclid'
]
const isCampaignName = (name: string) => name.startsWith('utm_') || CLICK_IDS.includes(name)

/**
 * application/x-www-form-urlencoded decoding of one name or value, written
 * from the WHATWG URL standard (§5.1) rather than borrowed from
 * `URLSearchParams`: `+` is a space, `%XX` is a byte, and the bytes are UTF-8
 * decoded without stripping a BOM, invalid sequences becoming U+FFFD.
 */
function formDecode(raw: string) {
  const bytes: number[] = []
  const encoder = new TextEncoder()
  for (let index = 0; index < raw.length;) {
    const hex = raw.slice(index + 1, index + 3)
    if (raw[index] === '%' && /^[\da-f]{2}$/i.test(hex)) {
      bytes.push(Number.parseInt(hex, 16))
      index += 3
      continue
    }
    const char = String.fromCodePoint(raw.codePointAt(index)!)
    bytes.push(...encoder.encode(char === '+' ? ' ' : char))
    index += char.length
  }
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(new Uint8Array(bytes))
}

/** The pieces: a piece's name is what comes before its first `=`. */
const pieceName = (piece: string) => formDecode(piece.split('=', 1)[0])
const pieceValue = (piece: string) =>
  piece.includes('=') ? formDecode(piece.slice(piece.indexOf('=') + 1)) : ''
const isCampaignPiece = (piece: string) => isCampaignName(pieceName(piece))

/** A query's pieces as written, without the empty ones that `&&` or `?&` leave. */
const queryPieces = (search: string) => search.replace(/^\?/, '').split('&').filter(Boolean)

/**
 * The site path. A browser resolves a `Location` against the page; it is a
 * path on this site when it starts with `/` and resolves to the page's own
 * origin. Resolving against two unrelated bases keeps a location that names a
 * host (`//a.invalid/x`) from passing as a path when it happens to name one
 * of them. A location the parser rejects goes nowhere on this site.
 */
const BASES = ['https://a.invalid', 'http://b.invalid:8080']
function isSitePath(location: string) {
  return (
    location.startsWith('/') &&
    BASES.every((base) => {
      try {
        return new URL(location, base).origin === new URL(base).origin
      } catch {
        return false
      }
    })
  )
}

/**
 * Where a site path goes: its path, its non-empty query pieces, and its
 * fragment with the `#`, or `null` when it has none. `URL.hash` is `''` for
 * both `/en#` and `/en`, yet a browser that follows a redirect to `/en` keeps
 * the request's fragment and one to `/en#` drops it (Fetch, HTTP-redirect
 * fetch: "If locationURL's fragment is null, set locationURL's fragment to
 * request's current URL's fragment"), so the fragment is read from `href`.
 */
function placeOf(location: string) {
  const { pathname, search, href } = new URL(location, BASES[0])
  const hash = href.indexOf('#')
  return { pathname, pieces: queryPieces(search), fragment: hash === -1 ? null : href.slice(hash) }
}

/**
 * The last `count` query pieces of a Location as the browser sends them,
 * read from its raw text: leading and trailing C0 controls and spaces
 * stripped and tabs and newlines dropped, as the URL parser does first, but
 * nothing percent-encoded yet. Through the parser a raw space and `%20` are
 * the same place; only the raw text shows whether a campaign value kept its
 * bytes.
 */
function lastRawPieces(location: string, count: number) {
  const text = location.replace(/^[\0- ]+|[\0- ]+$/g, '').replace(/[\t\n\r]/g, '')
  const query = text.split('#', 1)[0]
  const pieces = query.includes('?') ? queryPieces(query.slice(query.indexOf('?'))) : []
  return pieces.slice(pieces.length - count)
}

// ---------------------------------------------------------------------------
// Shared history grammar. Every piece and path below is made only of
// characters the URL parser leaves as written in a query, path or fragment
// (no space, `"`, `'`, `<`, `>`, `#` in a piece, no raw non-ASCII), so the
// string a history builds is the `href` the parser returns.
// ---------------------------------------------------------------------------

type Piece = { name: string; value: string | null }
const pieceText = ({ name, value }: Piece) => (value === null ? name : `${name}=${value}`)

const VALUE_UNITS = [
  'a',
  'b',
  '1',
  '~',
  '!',
  '$',
  '(',
  ')',
  '*',
  ',',
  '-',
  '.',
  '/',
  ':',
  ';',
  '=',
  '?',
  '@',
  '[',
  ']',
  '^',
  '_',
  '`',
  '{',
  '|',
  '}',
  '\\',
  '+',
  '%',
  '%20',
  '%2B',
  '%26',
  '%3D',
  '%zz',
  '%E3%81%82',
  '%93%FA%96%7B',
  '%FF',
  '%EF%BB%BF'
]
const NAME_UNITS = VALUE_UNITS.filter((unit) => unit !== '=')
const value = fc.string({ unit: fc.constantFrom(...VALUE_UNITS), maxLength: 6 })

/** Names a page may read: near misses of campaign names, and free names after `x`. */
const NEAR_MISSES = [
  'q',
  'photo',
  'payload',
  'flag',
  '',
  'UTM_source',
  'Utm_medium',
  'utm',
  'utm-source',
  'gclid2',
  'gclid+',
  '_gl_',
  'xfbclid',
  'fbclid%00',
  '%75tm',
  '?utm_source',
  '%EF%BB%BFutm_source'
]
const keptName = fc.oneof(
  fc.constantFrom(...NEAR_MISSES),
  fc.string({ unit: fc.constantFrom(...NAME_UNITS), maxLength: 4 }).map(
    (rest) => `x${rest}`,
    (name) => {
      if (typeof name !== 'string' || !name.startsWith('x')) throw new Error('not a free name')
      return name.slice(1)
    }
  )
)
const keptPiece: fc.Arbitrary<Piece> = fc.record({
  name: keptName,
  value: fc.option(value, { nil: null })
})

/**
 * Campaign names as a visitor's link may spell them: written out, or with any
 * of their letters, digits and `_` percent-encoded (`%67clid`, `utm%5fsource`),
 * which the form decoding reads as the same name. Bit `i` of the mask encodes
 * character `i`; `LOWER_HEX` writes the escapes' hex digits in lower case.
 */
const CAMPAIGN_NAMES = [
  ...CLICK_IDS,
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_',
  'utm_id',
  'utm_+a'
]
const LOWER_HEX = 1 << 14
const ESCAPABLE = /^\w$/
function spell([name, mask]: [string, number]) {
  // The names are ASCII, so a character's index is its position.
  return name.replace(/./g, (char, index: number) => {
    if (!(mask & (1 << index)) || !ESCAPABLE.test(char)) return char
    const hex = char.charCodeAt(0).toString(16).toUpperCase()
    return `%${mask & LOWER_HEX ? hex.toLowerCase() : hex}`
  })
}
function unspell(spelled: unknown): [string, number] {
  if (typeof spelled !== 'string') throw new Error('not a campaign name')
  let name = ''
  let mask = 0
  for (let index = 0; index < spelled.length;) {
    const escape = /^%([\da-f]{2})/i.exec(spelled.slice(index))
    const char = escape ? String.fromCharCode(Number.parseInt(escape[1], 16)) : spelled[index]
    if (escape) {
      if (!ESCAPABLE.test(char)) throw new Error(`not a spelling: ${spelled}`)
      mask |= 1 << name.length
      if (/[a-f]/.test(escape[1])) mask |= LOWER_HEX
    }
    name += char
    index += escape ? 3 : 1
  }
  if (!CAMPAIGN_NAMES.includes(name) || spell([name, mask]) !== spelled)
    throw new Error(`not a campaign spelling: ${spelled}`)
  return [name, mask]
}
const campaignName = fc
  .tuple(
    fc.constantFrom(...CAMPAIGN_NAMES),
    fc.oneof(
      { arbitrary: fc.constant(0), weight: 2 },
      { arbitrary: fc.nat({ max: 0x7fff }), weight: 1 }
    )
  )
  .map(spell, unspell)
const campaignPiece: fc.Arbitrary<Piece> = fc.record({
  name: campaignName,
  value: fc.option(value, { nil: null })
})

/** Run a production call, recording a throw as data. */
function attempt<T>(call: () => T): T | { threw: string } {
  try {
    return call()
  } catch (error) {
    return { threw: String(error) }
  }
}

const valueAt = (trace: ReadonlyArray<Observation>, checkpoint: string) =>
  trace.find((observation) => observation.checkpoint === checkpoint)?.value

// ---------------------------------------------------------------------------
// Laws 1 and 2: the URL handed to the site.
// ---------------------------------------------------------------------------

/** A request URL: a base query that pages read, and campaign pieces to insert. */
type QueryHistory = {
  origin: string
  path: string
  query: Piece[] | null
  campaign: Array<Piece & { at: number }>
  hash: string | null
}

const queryHistory: fc.Arbitrary<QueryHistory> = fc.record({
  origin: fc.constantFrom('https://guesthouseosaka.com', 'http://localhost:3000'),
  path: fc.constantFrom(
    '/',
    '/en',
    '/ja/orange/gallery',
    '/_serverFn/abc',
    '//en',
    '/%E3%81%82',
    '/a;b=c'
  ),
  query: fc.option(fc.array(keptPiece, { minLength: 1, maxLength: 4 }), { nil: null }),
  campaign: fc.array(
    fc.record({
      name: campaignName,
      value: fc.option(value, { nil: null }),
      at: fc.nat({ max: 8 })
    }),
    { maxLength: 4 }
  ),
  hash: fc.option(
    fc.string({
      unit: fc.constantFrom('a', '?', '&', '#', '=', 'utm_source=x', '%20', '/', "'"),
      maxLength: 4
    }),
    { nil: null }
  )
})

/** The plan: the URL with the campaign pieces (`href`), and without them (`baseHref`). */
type QueryPlan = {
  head: string
  pieces: string[] | null
  tail: string
  href: string
  baseHref: string
}

function resolveQuery(history: QueryHistory): QueryPlan {
  const base = history.query?.map(pieceText) ?? null
  const pieces = base === null && history.campaign.length === 0 ? null : [...(base ?? [])]
  for (const piece of history.campaign)
    pieces!.splice(piece.at % (pieces!.length + 1), 0, pieceText(piece))
  const head = history.origin + history.path
  const tail = history.hash === null ? '' : `#${history.hash}`
  const withQuery = (list: string[] | null) => (list === null ? '' : `?${list.join('&')}`)
  return {
    head,
    pieces,
    tail,
    href: head + withQuery(pieces) + tail,
    baseHref: head + withQuery(base) + tail
  }
}

/** Reach: the shapes of query where a rebuilt query differs from the written one. */
function queryStates(plan: QueryPlan) {
  const pieces = plan.pieces ?? []
  const kept = pieces.filter((piece) => !isCampaignPiece(piece))
  const campaign = pieces.filter(isCampaignPiece)
  const names = campaign.map(pieceName)
  const states: string[] = []
  if (campaign.length === 0) states.push('no campaign params')
  else {
    if (kept.length === 0) states.push('only campaign params')
    if (kept.some((piece) => piece !== '' && !piece.includes('=')))
      states.push('flag beside a campaign param')
    if (kept.some((piece) => piece.includes('%')))
      states.push('percent-encoded piece beside a campaign param')
    if (kept.includes('')) states.push('empty piece beside a campaign param')
    if (new Set(names).size < names.length) states.push('repeated campaign param')
    if (kept.some((piece) => pieceName(piece).startsWith('?')))
      states.push('leading ? in a kept name')
    if (
      campaign.some(
        (piece) => piece.split('=', 1)[0].includes('%') && CLICK_IDS.includes(pieceName(piece))
      )
    )
      states.push('percent-encoded click id')
  }
  return states
}

const queryConstructed = [
  {
    name: 'flag beside a campaign param',
    enters: ['flag beside a campaign param'],
    build: (base: QueryHistory): QueryHistory => ({
      ...base,
      query: [...(base.query ?? []).slice(0, 3), { name: 'flag', value: null }],
      campaign: [{ name: 'utm_source', value: 'a', at: 0 }, ...base.campaign.slice(0, 3)]
    })
  },
  {
    name: 'percent-encoded piece beside a campaign param',
    enters: ['percent-encoded piece beside a campaign param'],
    build: (base: QueryHistory): QueryHistory => ({
      ...base,
      query: [{ name: 'q', value: 'a%20b+a' }, ...(base.query ?? []).slice(0, 3)],
      campaign: [...base.campaign.slice(0, 3), { name: 'gclid', value: '1', at: 8 }]
    })
  },
  {
    name: 'only campaign params',
    enters: ['only campaign params'],
    build: (base: QueryHistory): QueryHistory => ({
      ...base,
      query: null,
      campaign: [{ name: 'fbclid', value: null, at: 0 }, ...base.campaign.slice(0, 3)]
    })
  },
  {
    name: 'empty piece beside a campaign param',
    enters: ['empty piece beside a campaign param'],
    build: (base: QueryHistory): QueryHistory => ({
      ...base,
      query: [{ name: '', value: null }],
      campaign: [{ name: 'utm_medium', value: 'a', at: 1 }, ...base.campaign.slice(0, 3)]
    })
  },
  {
    name: 'repeated campaign param',
    enters: ['repeated campaign param'],
    build: (base: QueryHistory): QueryHistory => ({
      ...base,
      campaign: [
        ...base.campaign.slice(0, 2),
        { name: 'utm_source', value: 'a', at: 0 },
        { name: 'utm_source', value: 'b', at: 8 }
      ]
    })
  },
  {
    name: 'no campaign params',
    enters: ['no campaign params'],
    build: (base: QueryHistory): QueryHistory => ({ ...base, campaign: [] })
  },
  {
    name: 'leading ? in a kept name',
    enters: ['leading ? in a kept name'],
    build: (base: QueryHistory): QueryHistory => ({
      ...base,
      query: [{ name: '?utm_source', value: 'a' }, ...(base.query ?? []).slice(0, 3)],
      campaign: [{ name: 'utm_medium', value: 'b', at: 1 }, ...base.campaign.slice(0, 3)]
    })
  },
  {
    // A literal `gclid` beside the encoded one is the control, and the `%2B`
    // in both a kept and a campaign value lets a calibration change only the
    // campaign's escape.
    name: 'percent-encoded click id',
    enters: ['percent-encoded click id'],
    build: (base: QueryHistory): QueryHistory => ({
      ...base,
      query: [
        { name: 'flag', value: null },
        { name: 'q', value: 'a%2B' }
      ],
      campaign: [
        { name: '%67clid', value: 'b', at: 1 },
        { name: 'gclid', value: 'a%2B', at: 8 },
        ...base.campaign.slice(0, 2)
      ]
    })
  }
]

const QUERY_STATES = queryConstructed.map((history) => history.name)

const SAME_KEY = 'same key'
oracleProperty({
  id: 'cache-key.same-key',
  owns: ['lib/cache-key.ts#withoutTrackingParams'],
  law: {
    statement:
      'For every request URL and every set of campaign params inserted anywhere in its query, withoutTrackingParams(url).url is byte for byte the URL it returns for the same URL without them.',
    authority:
      'lib/cache-key.ts:2-5 ("left out of the cache key"); docs/architecture.md:113-114; Decision by melkir (GitHub melkir), 2026-12-05: re-encoding the other params when a campaign param is present (`?flag&utm_source=x` → `?flag=`, `q=a%20b` → `q=a+b`) is a bug.',
    limits:
      'A relation between two production calls, so it holds whatever the URL without campaign params becomes; exact strip states what that is. Request URLs are http(s) with parser-stable pieces.'
  },
  histories: {
    arbitrary: queryHistory,
    states: QUERY_STATES,
    runs: 100,
    fixedSeeds: [1],
    constructed: queryConstructed
  },
  resolve: resolveQuery,
  // A relation, not a prediction: the check compares two production runs.
  model: () => null,
  reached: (plan) => queryStates(plan),
  // The site receives `url` for the visitor's URL, and for the same URL
  // without its campaign pieces.
  driver: (plan, observe) => {
    observe(
      'with',
      attempt(() => withoutTrackingParams(new URL(plan.href)).url.href)
    )
    observe(
      'without',
      attempt(() => withoutTrackingParams(new URL(plan.baseHref)).url.href)
    )
  },
  check: (_plan, trace) =>
    differs('with', SAME_KEY, valueAt(trace, 'with'), valueAt(trace, 'without')) ?? pass,
  calibrations: [
    {
      name: 'a flag gains an `=`',
      law: SAME_KEY,
      history: { constructed: 'flag beside a campaign param' },
      corrupt: (trace) =>
        trace.map((observation) =>
          observation.checkpoint === 'with'
            ? { ...observation, value: String(observation.value).replace('flag', 'flag=') }
            : observation
        )
    }
  ]
})

const EXACT_STRIP = 'exact strip'
oracleProperty({
  id: 'cache-key.exact-strip',
  owns: ['lib/cache-key.ts#withoutTrackingParams'],
  law: {
    statement:
      'For every URL, withoutTrackingParams returns in tracking exactly its campaign params as written, in order and with duplicates, and a url that keeps the path, the hash and every other query piece as written.',
    authority:
      'lib/cache-key.ts:35-36 ("the parameters it had, in order, as written"); app/worker.ts:30 and 43, which hand the entries to withTrackingParams unchanged.',
    limits:
      'Names are case-sensitive. A `?` with nothing after it stays when no campaign param is present.'
  },
  histories: {
    arbitrary: queryHistory,
    states: QUERY_STATES,
    runs: 100,
    fixedSeeds: [1],
    constructed: queryConstructed
  },
  resolve: resolveQuery,
  // The pieces: drop the campaign pieces, keep the rest as written, and drop
  // the `?` only when no piece is left.
  model: (plan) => {
    const pieces = plan.pieces ?? []
    const kept = pieces.filter((piece) => !isCampaignPiece(piece))
    return {
      url: plan.head + (kept.length === 0 ? '' : `?${kept.join('&')}`) + plan.tail,
      tracking: pieces.filter(isCampaignPiece)
    }
  },
  reached: (plan) => queryStates(plan),
  driver: (plan, observe) => {
    const result = attempt(() => withoutTrackingParams(new URL(plan.href)))
    if ('threw' in result) return observe('url', result)
    observe('url', result.url.href)
    // The raw entries, as app/worker.ts hands them to withTrackingParams.
    observe('tracking', [...result.tracking])
  },
  check: (_plan, trace, expected) =>
    differs('url', EXACT_STRIP, valueAt(trace, 'url'), expected.url) ??
    differs('tracking', EXACT_STRIP, valueAt(trace, 'tracking'), expected.tracking) ??
    pass,
  calibrations: [
    {
      name: 'a repeated campaign param is kept once',
      law: EXACT_STRIP,
      history: { constructed: 'repeated campaign param' },
      corrupt: (trace) =>
        trace.map((observation) =>
          observation.checkpoint === 'tracking'
            ? { ...observation, value: (observation.value as unknown[]).slice(0, -1) }
            : observation
        )
    },
    {
      name: "a campaign value's escape changes case",
      law: EXACT_STRIP,
      history: { constructed: 'percent-encoded click id' },
      corrupt: (trace) =>
        trace.map((observation) =>
          observation.checkpoint === 'tracking'
            ? {
                ...observation,
                value: (observation.value as string[]).map((entry) => entry.replace('%2B', '%2b'))
              }
            : observation
        )
    }
  ]
})

// ---------------------------------------------------------------------------
// Laws 3 and 4: the redirect's Location.
// ---------------------------------------------------------------------------

/** Units a Location may hold after its first character. */
const LOCATION_UNITS = [
  'en',
  'orange',
  '/',
  '//',
  '\\',
  '.',
  '..',
  '%2e',
  '?',
  '#',
  '&',
  '=',
  'a',
  '\t',
  '\n',
  '%',
  '%93%FA',
  'é',
  ' ',
  '"',
  '<',
  '[',
  ':',
  '@',
  'evil.com',
  'utm_source=x',
  // Browsers strip trailing C0 controls but keep a trailing NBSP.
  '\u0001',
  '\u00A0'
]
const locationRest = fc.string({ unit: fc.constantFrom(...LOCATION_UNITS), maxLength: 6 })

/**
 * The site path: `/` and a head that cannot start an authority (no `/`, `\`,
 * or a tab or newline before one), then anything. An empty head is the root.
 */
type SitePathHistory = { head: string; rest: string; campaign: Piece[] }
const sitePathHistory: fc.Arbitrary<SitePathHistory> = fc.record({
  head: fc.constantFrom(
    '',
    'en',
    '.',
    '..',
    '%2e%2e',
    '?',
    '#',
    'a',
    '%',
    ' ',
    'é',
    '[',
    ':',
    '@',
    '~',
    '\ten'
  ),
  rest: locationRest,
  campaign: fc.array(campaignPiece, { maxLength: 4 })
})

/** A redirect: the visitor's URL, which yields the tracking list, and the site's Location. */
type RedirectPlan = { location: string; url: string }
const visitorUrl = (campaign: Piece[]) =>
  `https://guesthouseosaka.com/en${campaign.length === 0 ? '' : `?${campaign.map(pieceText).join('&')}`}`
const sitePathLocation = ({ head, rest }: SitePathHistory) =>
  head === '' ? '/' : `/${head}${rest}`

/** Run the redirect the way app/worker.ts does: strip, then add back. */
function redirect(plan: RedirectPlan, observe: (checkpoint: string, value: unknown) => void) {
  const { tracking } = withoutTrackingParams(new URL(plan.url))
  observe(
    'location',
    attempt(() => withTrackingParams(plan.location, tracking))
  )
}

const nonUtf8 = (piece: string) => pieceValue(piece).includes('�')

const ATTRIBUTION = 'attribution survives'
oracleProperty({
  id: 'cache-key.attribution-survives',
  owns: ['lib/cache-key.ts#withTrackingParams', 'lib/cache-key.ts#withoutTrackingParams'],
  law: {
    statement:
      'For every site path and every tracking list withoutTrackingParams returns, withTrackingParams(location, tracking) goes to the same path, query and hash, with the campaign params appended exactly as the visitor sent them.',
    authority:
      'lib/cache-key.ts:52-56 ("added back, byte for byte, so a campaign keeps its attribution"); Decision by melkir (GitHub melkir), 2026-12-05: Shift_JIS campaign values turned into U+FFFD (`utm_campaign=%93%FA%96%7B` → `%EF%BF%BD…`) is a bug.',
    limits:
      'Same place is judged after the browser resolves both: empty query pieces may come or go, and the campaign params move to the end of the query. The appended pieces are also compared as raw text, since the parser encodes a raw space into the same place as `%20`. Tracking lists come from withoutTrackingParams, the only producer. A leading tab, space or backslash before the first `/` is left out (not settled).'
  },
  histories: {
    arbitrary: sitePathHistory,
    states: [
      'non-UTF-8 campaign value',
      'site path through dot segments to //',
      'location with query and hash',
      'second # in the hash',
      'empty fragment',
      'no campaign params'
    ],
    measured: ['root'],
    runs: 100,
    fixedSeeds: [1],
    constructed: [
      {
        name: 'non-UTF-8 campaign value',
        enters: ['non-UTF-8 campaign value'],
        build: (base: SitePathHistory): SitePathHistory => ({
          ...base,
          campaign: [{ name: 'utm_campaign', value: '%93%FA%96%7B' }, ...base.campaign.slice(0, 3)]
        })
      },
      {
        name: 'site path through dot segments to //',
        enters: ['site path through dot segments to //'],
        build: (base: SitePathHistory): SitePathHistory => ({
          head: 'en',
          rest: '/..//evil.com',
          campaign: [{ name: 'utm_source', value: 'a' }, ...base.campaign.slice(0, 3)]
        })
      },
      {
        name: 'location with query and hash',
        enters: ['location with query and hash'],
        build: (base: SitePathHistory): SitePathHistory => ({
          head: 'en',
          rest: '?a=a#?',
          campaign: [{ name: 'gclid', value: 'a%20b' }, ...base.campaign.slice(0, 3)]
        })
      },
      {
        name: 'second # in the hash',
        enters: ['second # in the hash'],
        build: (base: SitePathHistory): SitePathHistory => ({
          head: 'en',
          rest: '#a#a',
          campaign: [{ name: 'utm_source', value: 'a' }, ...base.campaign.slice(0, 3)]
        })
      },
      {
        name: 'empty fragment',
        enters: ['empty fragment'],
        build: (base: SitePathHistory): SitePathHistory => ({
          head: 'en',
          rest: '#',
          campaign: [{ name: 'utm_source', value: 'a' }, ...base.campaign.slice(0, 3)]
        })
      },
      {
        name: 'no campaign params',
        enters: ['no campaign params'],
        build: (base: SitePathHistory): SitePathHistory => ({ ...base, campaign: [] })
      }
    ]
  },
  resolve: (history): RedirectPlan => ({
    location: sitePathLocation(history),
    url: visitorUrl(history.campaign)
  }),
  // Same place, with the campaign pieces of the visitor's URL appended raw.
  model: (plan) => {
    if (!isSitePath(plan.location))
      throw new Error(`the grammar made a non-site path: ${plan.location}`)
    const place = placeOf(plan.location)
    const campaign = queryPieces(new URL(plan.url).search).filter(isCampaignPiece)
    return { place: { ...place, pieces: [...place.pieces, ...campaign] }, appended: campaign }
  },
  reached: (plan) => {
    const campaign = queryPieces(new URL(plan.url).search)
    const states: string[] = []
    if (campaign.some(nonUtf8)) states.push('non-UTF-8 campaign value')
    if (placeOf(plan.location).pathname.startsWith('//'))
      states.push('site path through dot segments to //')
    if (/^[^#]*\?.*#/.test(plan.location)) states.push('location with query and hash')
    if (/#.*#/.test(plan.location)) states.push('second # in the hash')
    if (placeOf(plan.location).fragment === '#') states.push('empty fragment')
    if (campaign.length === 0) states.push('no campaign params')
    if (plan.location === '/') states.push('root')
    return states
  },
  driver: redirect,
  // The checkpoint is the rebuilt Location: it must stay a site path, resolve
  // to the owed place, and end its query with the visitor's campaign pieces
  // as raw text.
  check: (_plan, trace, expected) => {
    const location = valueAt(trace, 'location')
    if (typeof location !== 'string' || !isSitePath(location))
      return violation('location', 'the redirect does not stay on this site', ATTRIBUTION, {
        actual: location,
        expected
      })
    return (
      differs('location', ATTRIBUTION, placeOf(location), expected.place) ??
      differs(
        'location',
        ATTRIBUTION,
        lastRawPieces(location, expected.appended.length),
        expected.appended
      ) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'a Shift_JIS value becomes U+FFFD',
      law: ATTRIBUTION,
      history: { constructed: 'non-UTF-8 campaign value' },
      corrupt: (trace) =>
        trace.map((observation) =>
          observation.checkpoint === 'location'
            ? { ...observation, value: String(observation.value).replace('%93', '%EF%BF%BD') }
            : observation
        )
    },
    {
      name: 'an empty fragment is dropped',
      law: ATTRIBUTION,
      history: { constructed: 'empty fragment' },
      corrupt: (trace) =>
        trace.map((observation) =>
          observation.checkpoint === 'location'
            ? { ...observation, value: String(observation.value).replace(/#$/, '') }
            : observation
        )
    },
    {
      // `a b` resolves to the same place as `a%20b`; only the raw text differs.
      name: "a campaign value's %20 arrives as a space",
      law: ATTRIBUTION,
      history: { constructed: 'location with query and hash' },
      corrupt: (trace) =>
        trace.map((observation) =>
          observation.checkpoint === 'location'
            ? { ...observation, value: String(observation.value).replace('a%20b', 'a b') }
            : observation
        )
    }
  ]
})

/** Any Location: a lead (an authority, a scheme, a relative start, or `/`), then anything. */
type LocationHistory = { lead: string; rest: string; campaign: Piece[] }
const LEADS = [
  '/',
  '//',
  '/\\',
  '/\t/',
  '/\n/',
  '/\r/',
  '/\t\t/',
  '///',
  '/en/..//',
  '/%2e%2e//',
  'https://',
  'http:',
  'HTTPS://',
  'javascript:',
  'mailto:',
  'en/',
  '?',
  '#',
  '.'
]
const locationHistory: fc.Arbitrary<LocationHistory> = fc.record({
  lead: fc.constantFrom(...LEADS),
  rest: locationRest,
  campaign: fc.array(campaignPiece, { minLength: 1, maxLength: 4 })
})

const hasScheme = (location: string) => /^[a-z][\d+.a-z-]*:/i.test(location)
const parses = (location: string) => URL.canParse(location, BASES[0])

const OTHER_LOCATIONS = 'other Locations unchanged'
oracleProperty({
  id: 'cache-key.other-locations-unchanged',
  owns: ['lib/cache-key.ts#withTrackingParams'],
  law: {
    statement:
      'For every Location that is not a site path (an absolute URL, //host, /\\host, /\\t/host, one the parser rejects, a relative one), withTrackingParams returns it unchanged; and for every site path it returns a site path.',
    authority:
      'lib/cache-key.ts:46 ("Other locations are kept as is"); app/start.ts:10; Decision by melkir (GitHub melkir), 2026-12-05: follow best practice, never throw and never produce an off-site Location.',
    limits:
      'A Location that starts with a tab, space or backslash before its first `/` is left out of the grammar (not settled whether it is a plain path). Where a site path goes is judged by attribution survives.'
  },
  histories: {
    arbitrary: locationHistory,
    states: [
      'protocol-relative location',
      'backslash authority',
      'tab authority',
      'unparseable location',
      'site path through dot segments to //',
      'absolute location',
      'relative location',
      'site path'
    ],
    runs: 100,
    fixedSeeds: [1],
    constructed: [
      ['protocol-relative location', '//', 'evil.com'],
      ['backslash authority', '/\\', 'evil.com'],
      ['tab authority', '/\t/', 'evil.com'],
      ['unparseable location', '/\\', '['],
      ['site path through dot segments to //', '/en/..//', 'evil.com'],
      ['absolute location', 'https://', 'evil.com'],
      ['relative location', 'en/', 'a'],
      ['site path', '/', 'en']
    ].map(([name, lead, rest]) => ({
      name,
      enters: [name],
      build: (base: LocationHistory): LocationHistory => ({ ...base, lead, rest })
    }))
  },
  resolve: (history): RedirectPlan => ({
    location: history.lead + history.rest,
    url: visitorUrl(history.campaign)
  }),
  // The site path decides: a path stays on the site, anything else is kept.
  model: (plan) => ({ sitePath: isSitePath(plan.location) }),
  reached: (plan) => {
    const { location } = plan
    const stripped = location.replace(/[\t\n\r]/g, '')
    if (isSitePath(location))
      return [
        placeOf(location).pathname.startsWith('//')
          ? 'site path through dot segments to //'
          : 'site path'
      ]
    if (!location.startsWith('/'))
      return [hasScheme(location) ? 'absolute location' : 'relative location']
    if (!parses(location)) return ['unparseable location']
    if (location.startsWith('//')) return ['protocol-relative location']
    if (stripped.startsWith('/\\')) return ['backslash authority']
    return ['tab authority']
  },
  driver: redirect,
  check: (plan, trace, expected) => {
    const location = valueAt(trace, 'location')
    if (!expected.sitePath)
      return differs('location', OTHER_LOCATIONS, location, plan.location) ?? pass
    return typeof location === 'string' && isSitePath(location)
      ? pass
      : violation('location', 'a site path became a Location off this site', OTHER_LOCATIONS, {
          actual: location,
          expected: 'a path on this site'
        })
  },
  calibrations: [
    {
      name: 'campaign params appended to //host',
      law: OTHER_LOCATIONS,
      history: { constructed: 'protocol-relative location' },
      corrupt: (trace) =>
        trace.map((observation) =>
          observation.checkpoint === 'location'
            ? { ...observation, value: `${String(observation.value)}?utm_source=a` }
            : observation
        )
    }
  ]
})

// ---------------------------------------------------------------------------
// Law 5: the draft cookie.
// ---------------------------------------------------------------------------

/**
 * The draft cookie: cookie-es is the parser `getCookie` uses
 * (@tanstack/start-server-core, `getCookies` → `parseCookie`). It is not a
 * direct dependency, so it is loaded from where Start resolves it, the same
 * copy the app runs.
 */
async function loadCookieParser() {
  let from = import.meta.url
  for (const name of [
    '@tanstack/react-start',
    '@tanstack/react-start-server',
    '@tanstack/start-server-core'
  ]) {
    from = createRequire(from).resolve(`${name}/package.json`)
  }
  const { parseCookie } = (await import(
    pathToFileURL(createRequire(from).resolve('cookie-es')).href
  )) as { parseCookie: (header: string) => Record<string, string | undefined> }
  return parseCookie
}
const parseCookie = await loadCookieParser()

type CookiePiece = { lead: string; name: string; value: string | null }
type CookieHistory = { pieces: CookiePiece[] | null }
type CookiePlan = { header: string | null; name: string }

/**
 * Cookie headers: pieces after an optional whitespace lead, named the draft
 * cookie or a near miss, with or without `=`. Some names end in spaces or
 * tabs, which both parsers trim, so the draft name meets its `=` across them;
 * one ends in a no-break space, which neither trims.
 */
const COOKIE_NAMES = [
  DRAFT_MODE_COOKIE,
  `x${DRAFT_MODE_COOKIE}`,
  `${DRAFT_MODE_COOKIE}2`,
  DRAFT_MODE_COOKIE.toUpperCase(),
  DRAFT_MODE_COOKIE.slice(0, -1),
  `${DRAFT_MODE_COOKIE} `,
  `${DRAFT_MODE_COOKIE} `,
  `${DRAFT_MODE_COOKIE}\t`,
  `${DRAFT_MODE_COOKIE} \t `,
  `"${DRAFT_MODE_COOKIE}`,
  'NEXT_LOCALE',
  'sanity-preview-perspective',
  ''
]
const cookieHistory: fc.Arbitrary<CookieHistory> = fc.record({
  pieces: fc.option(
    fc.array(
      fc.record({
        lead: fc.constantFrom('', ' ', '\t', '  ', ' \t', ' ', '\v', '\f'),
        name: fc.constantFrom(...COOKIE_NAMES),
        value: fc.option(
          fc.string({
            unit: fc.constantFrom(
              '1.sig',
              '=',
              ' ',
              'a b',
              '%zz',
              '%20',
              '"',
              ' ',
              ',',
              '\t',
              `${DRAFT_MODE_COOKIE}=1`
            ),
            maxLength: 3
          }),
          { nil: null }
        )
      }),
      { maxLength: 4 }
    ),
    { nil: null }
  )
})

const cookiePieceText = (piece: CookiePiece) =>
  piece.lead + piece.name + (piece.value === null ? '' : `=${piece.value}`)

const DRAFT_MODE = 'draft mode skips the cache'
oracleProperty({
  id: 'cache-key.draft-mode-skips-the-cache',
  owns: ['lib/cache-key.ts#hasCookie'],
  law: {
    statement:
      "For every Cookie header, hasCookie(header, '__sanity_draft_mode') is true exactly when cookie-es, the app's cookie parser, finds a cookie with that name, spaces and tabs on both sides of the name trimmed.",
    authority:
      "app/worker.ts:33-36; lib/cache-control.ts:55-60; lib/__tests__/cache-key.test.ts:51-59; sanity/lib/draft-mode.server.ts:25 (the app reads the cookie through getCookie). Decision by melkir (GitHub melkir), 2026-12-06: hasCookie trims spaces and tabs on both sides of a cookie's name, as cookie-es and RFC 6265 §5.2 do, so the gateway and the app agree on draft mode.",
    limits: 'Checked for the draft cookie name only. The worker composition itself is not run.'
  },
  histories: {
    arbitrary: cookieHistory,
    states: [
      'draft cookie set',
      'draft cookie absent',
      'draft name after non-ASCII whitespace',
      'draft name spaced before its =',
      'no Cookie header',
      'draft name without a value',
      'name containing the draft name'
    ],
    runs: 100,
    fixedSeeds: [1],
    constructed: [
      {
        name: 'draft cookie set',
        enters: ['draft cookie set'],
        build: (base: CookieHistory): CookieHistory => ({
          pieces: [
            ...(base.pieces ?? []).slice(0, 3),
            { lead: ' ', name: DRAFT_MODE_COOKIE, value: '1.sig' }
          ]
        })
      },
      {
        name: 'draft cookie absent',
        enters: ['draft cookie absent'],
        build: (base: CookieHistory): CookieHistory => ({
          pieces: (base.pieces ?? []).filter(
            (piece) =>
              piece.name.replace(/[\t ]+$/, '') !== DRAFT_MODE_COOKIE &&
              piece.value?.includes(DRAFT_MODE_COOKIE) !== true
          )
        })
      },
      {
        name: 'draft name after non-ASCII whitespace',
        enters: ['draft name after non-ASCII whitespace'],
        build: (): CookieHistory => ({
          pieces: [
            { lead: '', name: 'NEXT_LOCALE', value: null },
            { lead: ' ', name: DRAFT_MODE_COOKIE, value: '1.sig' }
          ]
        })
      },
      {
        name: 'draft name spaced before its =',
        enters: ['draft name spaced before its =', 'draft cookie set'],
        build: (): CookieHistory => ({
          pieces: [
            { lead: '', name: 'NEXT_LOCALE', value: 'a b' },
            { lead: ' \t', name: `${DRAFT_MODE_COOKIE} \t `, value: '1.sig' }
          ]
        })
      },
      {
        name: 'no Cookie header',
        enters: ['no Cookie header'],
        build: (): CookieHistory => ({ pieces: null })
      },
      {
        name: 'draft name without a value',
        enters: ['draft name without a value'],
        build: (): CookieHistory => ({
          pieces: [
            { lead: '', name: DRAFT_MODE_COOKIE, value: null },
            { lead: ' ', name: 'NEXT_LOCALE', value: '1.sig' }
          ]
        })
      },
      {
        name: 'name containing the draft name',
        enters: ['name containing the draft name'],
        build: (): CookieHistory => ({
          pieces: [{ lead: '', name: `x${DRAFT_MODE_COOKIE}`, value: '1.sig' }]
        })
      }
    ]
  },
  resolve: (history): CookiePlan => ({
    header: history.pieces === null ? null : history.pieces.map(cookiePieceText).join(';'),
    name: DRAFT_MODE_COOKIE
  }),
  // The draft cookie: whatever the app's parser finds is what the app reads.
  model: (plan) => parseCookie(plan.header ?? '')[plan.name] !== undefined,
  reached: (plan, _trace, expected) => {
    const header = plan.header
    const states = [expected ? 'draft cookie set' : 'draft cookie absent']
    if (header === null) states.push('no Cookie header')
    else {
      if ([' ', '\v', '\f'].some((space) => header.includes(space + plan.name))) {
        states.push('draft name after non-ASCII whitespace')
      }
      if (
        header.split(';').some((piece) => {
          const name = piece.split('=')[0] ?? ''
          return (
            piece.includes('=') &&
            /[\t ]$/.test(name) &&
            name.replace(/^[\t ]+|[\t ]+$/g, '') === plan.name
          )
        })
      ) {
        states.push('draft name spaced before its =')
      }
      if (header.split(';').some((piece) => piece.trim() === plan.name))
        states.push('draft name without a value')
      if (header.includes(`x${plan.name}`)) states.push('name containing the draft name')
    }
    return states
  },
  driver: (plan, observe) => {
    observe(
      'hasCookie',
      attempt(() => hasCookie(plan.header, plan.name))
    )
  },
  check: (_plan, trace, expected) =>
    differs('hasCookie', DRAFT_MODE, valueAt(trace, 'hasCookie'), expected) ?? pass,
  calibrations: [
    {
      name: 'a draft visitor gets the cached page',
      law: DRAFT_MODE,
      history: { constructed: 'draft cookie set' },
      corrupt: (trace) =>
        trace.map((observation) =>
          observation.checkpoint === 'hasCookie' ? { ...observation, value: false } : observation
        )
    },
    {
      name: 'the gateway misses a draft cookie spaced before its =',
      law: DRAFT_MODE,
      history: { constructed: 'draft name spaced before its =' },
      corrupt: (trace) =>
        trace.map((observation) =>
          observation.checkpoint === 'hasCookie' ? { ...observation, value: false } : observation
        )
    }
  ]
})

// ---------------------------------------------------------------------------
// Law 6: no throw.
// ---------------------------------------------------------------------------

/** Any string, lone surrogates and control characters included. */
const anyString = fc.string({
  unit: fc.oneof(
    fc.string({ unit: 'binary', minLength: 1, maxLength: 1 }),
    fc.constantFrom('\uD800', '\uDFFF')
  ),
  maxLength: 8
})

type AnyInputHistory = {
  prefix: string
  query: Array<Piece | string>
  hash: string | null
  location: string
  header: string | null
  cookieName: string
}
const anyInputHistory: fc.Arbitrary<AnyInputHistory> = fc.record({
  // Every prefix ends past any host, so any tail parses.
  prefix: fc.constantFrom(
    'https://guesthouseosaka.com/',
    'http://localhost:3000/en',
    'foo://h/p',
    'foo:',
    'mailto:a',
    'data:text/plain,',
    'javascript:',
    'file:///x',
    'blob:https://g.com/',
    'ws://g.com/'
  ),
  query: fc.array(fc.oneof(campaignPiece, anyString), { maxLength: 4 }),
  hash: fc.option(anyString, { nil: null }),
  location: fc.oneof(
    anyString,
    fc.string({ unit: fc.constantFrom(...LEADS, ...LOCATION_UNITS), maxLength: 6 })
  ),
  header: fc.option(anyString, { nil: null }),
  cookieName: fc.oneof(fc.constant(DRAFT_MODE_COOKIE), anyString)
})

type AnyInputPlan = Omit<AnyInputHistory, 'prefix' | 'query' | 'hash'> & { url: string }

const NO_THROW = 'no throw'
oracleProperty({
  id: 'cache-key.no-throw',
  owns: ['lib/cache-key.ts'],
  law: {
    statement:
      'withoutTrackingParams, withTrackingParams and hasCookie return, without throwing, for every input of their types.',
    authority:
      'Decision by melkir (GitHub melkir), 2026-12-05: follow best practice, never throw (a throw in the app/worker.ts gateway is a 500).',
    limits:
      'withTrackingParams is called with the tracking lists withoutTrackingParams returns, the only producer. URLs are any the parser accepts after a fixed prefix.'
  },
  histories: {
    arbitrary: anyInputHistory,
    states: ['unparseable location'],
    measured: ['campaign param in a non-http URL'],
    runs: 100,
    fixedSeeds: [1],
    constructed: [
      {
        name: 'unparseable location',
        enters: ['unparseable location'],
        build: (base: AnyInputHistory): AnyInputHistory => ({
          ...base,
          query: [{ name: 'utm_source', value: 'a' }],
          location: '/\\['
        })
      }
    ]
  },
  resolve: ({ prefix, query, hash, ...rest }): AnyInputPlan => ({
    ...rest,
    url: `${prefix}?${query.map((piece) => (typeof piece === 'string' ? piece : pieceText(piece))).join('&')}${hash === null ? '' : `#${hash}`}`
  }),
  model: () => ({
    withoutTrackingParams: 'returned',
    withTrackingParams: 'returned',
    hasCookie: 'returned'
  }),
  reached: (plan) => {
    const states: string[] = []
    if (plan.location.startsWith('/') && !parses(plan.location)) states.push('unparseable location')
    if (!/^https?:/.test(plan.url) && /[?&]utm_/.test(plan.url))
      states.push('campaign param in a non-http URL')
    return states
  },
  driver: (plan, observe) => {
    const stripped = attempt(() => withoutTrackingParams(new URL(plan.url)))
    observe('withoutTrackingParams', 'threw' in stripped ? stripped : 'returned')
    const tracking = 'threw' in stripped ? [] : stripped.tracking
    const located = attempt(() => withTrackingParams(plan.location, tracking))
    observe('withTrackingParams', typeof located === 'string' ? 'returned' : located)
    const found = attempt(() => hasCookie(plan.header, plan.cookieName))
    observe('hasCookie', typeof found === 'boolean' ? 'returned' : found)
  },
  check: (_plan, trace, expected) =>
    differs(
      'withoutTrackingParams',
      NO_THROW,
      valueAt(trace, 'withoutTrackingParams'),
      expected.withoutTrackingParams
    ) ??
    differs(
      'withTrackingParams',
      NO_THROW,
      valueAt(trace, 'withTrackingParams'),
      expected.withTrackingParams
    ) ??
    differs('hasCookie', NO_THROW, valueAt(trace, 'hasCookie'), expected.hasCookie) ??
    pass,
  calibrations: [
    {
      name: 'an unparseable Location throws',
      law: NO_THROW,
      history: { constructed: 'unparseable location' },
      corrupt: (trace) =>
        trace.map((observation) =>
          observation.checkpoint === 'withTrackingParams'
            ? { ...observation, value: { threw: 'TypeError: Invalid URL' } }
            : observation
        )
    }
  ]
})
