// @vitest-environment node

import { getGoogleMapsUrl } from '../google-maps-url'

describe('getGoogleMapsUrl', () => {
  it.each(['https://maps.google.com/?q=Guest+House+Osaka', 'https://maps.app.goo.gl/example'])(
    'keeps the Google Maps link %s',
    (url) => {
      expect(getGoogleMapsUrl(url)).toBe(url)
    }
  )

  // The URL is CMS content opened from the map's marker.
  it.each([
    '',
    'javascript:alert(document.domain)',
    'data:text/html,<script>alert(document.domain)</script>',
    '//maps.app.goo.gl/example',
    'http://maps.app.goo.gl/example',
    'https://example.com/maps',
    'https://maps.app.goo.gl.example.com/x',
    'https://user:password@maps.app.goo.gl/example',
    'https://maps.app.goo.gl:8443/example'
  ])('drops the unsafe link %j', (url) => {
    expect(getGoogleMapsUrl(url)).toBeUndefined()
  })
})
