import { expect, test } from './fixtures/test'

// Old URLs still carry links and search ranking, so each legacy pattern must
// keep answering with a permanent redirect to its current page.
const redirects = [
  ['/jp', '/ja'],
  ['/jp/faq', '/ja/faq'],
  ['/zh', '/zh-cn'],
  ['/zh-hant/contact', '/zh-tw/contact'],
  ['/ko', '/en'],
  ['/en/orange-house', '/en/orange'],
  ['/fr/apple/access', '/fr/apple'],
  ['/en/banana', '/en'],
  ['/ja/melon/gallery', '/ja'],
  ['/en/blog', '/en'],
  ['/en/reservation', '/en/contact'],
  // The router collapses repeated slashes, so the one redirect does it too.
  ['/JP//orange-house/', '/ja/orange']
] as const

test.describe('legacy URLs', () => {
  for (const [from, to] of redirects) {
    test(`${from} redirects permanently to ${to}`, async ({ request }) => {
      const response = await request.get(from, { maxRedirects: 0 })

      expect(response.status()).toBe(308)
      expect(response.headers().location).toBe(to)
    })
  }
})

// The visitor's browser keeps the redirect to their language, never a shared cache.
test.describe('unprefixed paths', () => {
  test('/ redirects to the visitor language, cached only by their browser', async ({ request }) => {
    const response = await request.get('/?utm_source=test', {
      maxRedirects: 0,
      headers: { 'Accept-Language': 'fr-CA,fr;q=0.9' }
    })

    expect(response.status()).toBe(307)
    expect(response.headers().location).toBe('/fr?utm_source=test')
    expect(response.headers()['cache-control']).toBe('private, max-age=86400')
    expect(response.headers().vary).toBe('Accept-Language, Cookie')
  })

  test('the remembered language wins over Accept-Language', async ({ request }) => {
    const response = await request.get('/faq', {
      maxRedirects: 0,
      headers: { 'Accept-Language': 'en', Cookie: 'NEXT_LOCALE=ja' }
    })

    expect(response.status()).toBe(307)
    expect(response.headers().location).toBe('/ja/faq')
  })
})

// Local builds read the development dataset, so they send editors to its Studio.
test.describe('studio', () => {
  const studio = 'https://guesthouseosaka-dev.sanity.studio'

  test('/studio opens the Studio previewing this build, out of search engines', async ({
    request,
    baseURL
  }) => {
    const response = await request.get('/studio', { maxRedirects: 0 })

    expect(response.status()).toBe(307)
    const location = new URL(response.headers().location)
    expect(location.origin + location.pathname).toBe(`${studio}/presentation`)
    expect(location.searchParams.get('preview')).toBe(`${new URL(baseURL!).origin}/`)
    expect(response.headers()['x-robots-tag']).toBe('noindex, nofollow')
  })

  test('/studio deep links keep their path in the Studio', async ({ request }) => {
    const response = await request.get('/studio/structure/faq?perspective=drafts', {
      maxRedirects: 0
    })

    expect(response.status()).toBe(307)
    expect(response.headers().location).toBe(`${studio}/structure/faq?perspective=drafts`)
    expect(response.headers()['x-robots-tag']).toBe('noindex, nofollow')
  })
})

test.describe('missing pages', () => {
  // The old WordPress blog is gone rather than redirected (see lib/redirects.ts).
  for (const path of [
    '/en/pear',
    '/en/pear/gallery',
    '/en/contact/visit',
    '/fr/no-such-page',
    '/en/column/old-post'
  ]) {
    test(`${path} answers 404 with the localized not-found page`, async ({ page }) => {
      const response = await page.goto(path)

      expect(response?.status()).toBe(404)
      if (path.startsWith('/en')) {
        await expect(page.getByRole('link', { name: /\bhome\b/i })).toBeVisible()
      }
    })
  }
})

test('serves a sitemap with every locale of each page', async ({ request }) => {
  const response = await request.get('/sitemap.xml')
  const xml = await response.text()

  expect(response.ok()).toBe(true)
  for (const hreflang of ['en', 'ja', 'fr', 'zh-CN', 'zh-TW']) {
    expect(xml).toContain(`hreflang="${hreflang}"`)
  }
  expect(xml).toContain('/zh-tw/orange/gallery')
})
