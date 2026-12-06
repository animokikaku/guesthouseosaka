import { LOCALE_COOKIE } from '@/i18n/routing'
import { env } from '@/lib/env'
import { resolveRedirect, resolveStudioRedirect } from '@/lib/redirects'
import { withSecurityHeaders } from '@/lib/security-headers'
import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { getCookie } from '@tanstack/react-start/server'

/**
 * Answers legacy URLs, trailing slashes, `/studio` and unprefixed paths with a
 * redirect before routing (see `resolveRedirect` and `resolveStudioRedirect`).
 */
const routingMiddleware = createMiddleware().server(({ request, next }) => {
  const { pathname, search, origin } = new URL(request.url)
  const redirect =
    resolveRedirect({
      pathname,
      search,
      acceptLanguage: request.headers.get('accept-language'),
      cookieLocale: getCookie(LOCALE_COOKIE)
    }) ?? resolveStudioRedirect({ pathname, search, origin, dataset: env.VITE_SANITY_DATASET })
  if (!redirect) return next()
  return new Response(null, {
    status: redirect.status,
    headers: { ...redirect.headers, Location: redirect.location }
  })
})

const securityHeadersMiddleware = createMiddleware().server(async ({ next }) =>
  withSecurityHeaders((await next()).response)
)

export const startInstance = createStart(() => ({
  requestMiddleware: [
    securityHeadersMiddleware,
    createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' }),
    routingMiddleware
  ]
}))
