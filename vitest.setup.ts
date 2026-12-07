import '@testing-library/jest-dom/vitest'
import * as webStreams from 'node:stream/web'

// The vmThreads pool runs each file in a VM context whose globals come from jsdom,
// which has no web streams. The Sanity client (via undici) reads them at import time.
for (const [name, value] of Object.entries(webStreams)) {
  if (!(name in globalThis)) Object.assign(globalThis, { [name]: value })
}

// Tests that never touch the DOM opt out of jsdom with `// @vitest-environment
// node`, which makes creating the environment the suite's largest single cost only
// where it buys something. This file still runs for them, so DOM setup is guarded.
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (media: string): MediaQueryList => ({
      matches: false,
      media,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    })
  })
}

// Base UI ScrollArea measures overflow after render, which causes act() warnings in
// consumer tests. The wrapper itself is covered by browser behavior, so unit tests
// use a static DOM equivalent.
vi.mock('@/components/ui/scroll-area', async () => {
  const { createElement } = await vi.importActual<typeof import('react')>('react')
  type Props = React.ComponentProps<'div'> & { orientation?: 'horizontal' | 'vertical' }
  return {
    ScrollArea: (props: Props) => createElement('div', { 'data-slot': 'scroll-area', ...props }),
    ScrollBar: ({ orientation = 'vertical', ...props }: Props) =>
      createElement('div', {
        'data-slot': 'scroll-area-scrollbar',
        'data-orientation': orientation,
        ...props
      })
  }
})

// Lazy loading and scroll-spy components see every observed element as on screen.
vi.stubGlobal(
  'IntersectionObserver',
  class implements IntersectionObserver {
    readonly root = null
    readonly rootMargin = ''
    readonly scrollMargin = ''
    readonly thresholds = []
    constructor(private callback: IntersectionObserverCallback) {}
    observe(target: Element) {
      const entry = { target, isIntersecting: true, intersectionRatio: 1, time: Date.now() }
      this.callback([entry as IntersectionObserverEntry], this)
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  }
)

// Translations resolve against the real English catalog, so assertions read
// as the copy users see and a broken key or ICU message fails the test. Bound
// here rather than through a provider so components render without one.
vi.mock('use-intl', async (importOriginal) => {
  const actual = await importOriginal<typeof import('use-intl')>()
  const { bindTestIntl } = await import('@/lib/__tests__/utils/intl')
  const { getTranslator, getFormatter } = bindTestIntl(actual)

  return {
    ...actual,
    useTranslations: getTranslator,
    useFormatter: getFormatter,
    useLocale: () => 'en'
  }
})

// Components render without a router; see the double for what it provides.
vi.mock('@tanstack/react-router', async () => {
  const { routerMock } = await import('@/lib/__tests__/utils/router')
  return routerMock
})

// jsdom never loads Cloudflare's script, so a form's submit button would never enable.
// The stand-in passes the challenge at once; see it for the controls tests can use.
vi.mock('@marsidev/react-turnstile', () => import('@/components/forms/__tests__/utils/turnstile'))

beforeEach(async () => {
  const { createRouterHistory, routerState } = await import('@/lib/__tests__/utils/router')
  Object.assign(routerState, { params: {}, pathname: '/en', history: createRouterHistory() })
  routerState.navigate.mockReset()
  routerState.invalidate.mockReset()
})
