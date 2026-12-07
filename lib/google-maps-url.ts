const HOSTNAMES = new Set(['maps.app.goo.gl', 'maps.google.com'])

/** The URL when it's a plain HTTPS Google Maps link, safe to open from the CMS; otherwise undefined. */
export function getGoogleMapsUrl(value: string) {
  try {
    const url = new URL(value)
    const plain = url.username === '' && url.password === '' && url.port === ''
    return url.protocol === 'https:' && HOSTNAMES.has(url.hostname) && plain ? url.href : undefined
  } catch {
    return undefined
  }
}
