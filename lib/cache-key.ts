/**
 * Query parameters that ad, social and email platforms append to links. No
 * page reads them, so they are left out of the cache key: each visitor from a
 * campaign carries a different value, which would otherwise make every visit
 * a cache miss that renders the page again.
 */
const TRACKING_PARAMS = new Set([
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
])

/** Whether a raw `name=value` piece of a query is a tracking parameter, by its decoded name. */
function isTrackingParam(piece: string) {
  // The leading `&` keeps a leading `?` in the piece, which the constructor would drop.
  const [name = ''] = new URLSearchParams(`&${piece}`).keys()
  return name.startsWith('utm_') || TRACKING_PARAMS.has(name)
}

/**
 * `url` without its tracking parameters, and the parameters it had, in order,
 * as written. The query is split into its raw pieces rather than rebuilt from
 * `searchParams`, which would re-encode the others (`?flag` → `?flag=`,
 * `%20` → `+`, bytes that aren't UTF-8 → U+FFFD) and change the cache key.
 */
export function withoutTrackingParams(url: URL) {
  const pieces = url.search.slice(1).split('&')
  const tracking = pieces.filter(isTrackingParam)
  if (tracking.length === 0) return { url, tracking }

  const kept = pieces.filter((piece) => !isTrackingParam(piece))
  const stripped = new URL(url)
  stripped.search = kept.length === 0 ? '' : `?${kept.join('&')}`
  return { url: stripped, tracking }
}

/**
 * A redirect's `Location` with the tracking parameters added back, byte for
 * byte, so a campaign keeps its attribution through the site's own redirects
 * (legacy URLs, trailing slashes, the locale prefix). Other locations are kept
 * as is.
 */
export function withTrackingParams(location: string, tracking: readonly string[]) {
  if (tracking.length === 0 || !isSitePath(location)) return location
  // The parameters go before the hash, or before the trailing spaces and
  // control characters that browsers strip, which would otherwise end up
  // inside the path or query.
  const end = location.includes('#')
    ? location.indexOf('#')
    : location.replace(/[\0- ]+$/, '').length
  const head = location.slice(0, end)
  const separator = head.includes('?') ? '&' : '?'
  return head + separator + tracking.join('&') + location.slice(end)
}

/**
 * Whether a browser resolves `location` to a path on this site: it starts
 * with `/`, and no second `/` or `\` follows once the tabs and newlines that
 * browsers skip are removed (that would name another host, as in `/\t/evil.com`).
 */
function isSitePath(location: string) {
  return location.startsWith('/') && !/^.[/\\]/.test(location.replace(/[\t\n\r]/g, ''))
}

/** Whether the `Cookie` header sets `name`, whatever its value. */
export function hasCookie(cookieHeader: string | null, name: string) {
  // A cookie's name is what comes before its first `=`, with the spaces and
  // tabs on both sides trimmed (and nothing else), as the app's parser
  // (cookie-es) and RFC 6265 §5.2 read it.
  return (cookieHeader ?? '').split(';').some((pair) => {
    const equals = pair.indexOf('=')
    return equals !== -1 && pair.slice(0, equals).replace(/^[\t ]+|[\t ]+$/g, '') === name
  })
}
