import { useSyncExternalStore } from 'react'

const MOBILE_QUERY = '(max-width: 767px)'

// Read from the media query list on every render rather than `innerWidth`,
// which forces a reflow, and so the snapshot matches the subscription and the
// CSS breakpoint the layout uses.
function subscribe(callback: () => void) {
  const mql = window.matchMedia(MOBILE_QUERY)
  mql.addEventListener('change', callback)
  return () => mql.removeEventListener('change', callback)
}

export function getServerSnapshot() {
  return false
}

export function useIsMobile() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(MOBILE_QUERY).matches,
    getServerSnapshot
  )
}
