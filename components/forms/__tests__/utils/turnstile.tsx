import { useEffect, useImperativeHandle, type Ref } from 'react'

export const TURNSTILE_TOKEN = 'turnstile-token'

let held: ((token: string) => void)[] | undefined
let failing = false
let blocked = false

/** Keeps the next challenges from passing until the returned function is called. */
export function holdTurnstile() {
  held = []
  return () => {
    const waiting = held
    held = undefined
    waiting?.forEach((pass) => pass(TURNSTILE_TOKEN))
  }
}

/** Makes the next challenge fail, as when Cloudflare takes the visitor for a bot. */
export function failTurnstile() {
  failing = true
}

/** Keeps the next widget from being drawn, as when a blocker stops Cloudflare's script. */
export function blockTurnstile() {
  blocked = true
}

/**
 * Stands in for `@marsidev/react-turnstile`, whose Cloudflare script jsdom
 * never loads: the widget is drawn as soon as it mounts, and its challenge
 * passes as soon as it is run.
 */
export function Turnstile({
  ref,
  scriptOptions,
  onWidgetLoad,
  onSuccess,
  onError
}: {
  ref?: Ref<{ reset: () => void; execute: () => void }>
  scriptOptions?: { onError?: () => void }
  onWidgetLoad?: (widgetId: string) => void
  onSuccess?: (token: string) => void
  onError?: () => void
}) {
  useImperativeHandle(ref, () => ({
    reset: () => {},
    execute: () => {
      if (failing) {
        failing = false
        onError?.()
      } else if (held) {
        if (onSuccess) held.push(onSuccess)
      } else onSuccess?.(TURNSTILE_TOKEN)
    }
  }))

  useEffect(() => {
    if (blocked) {
      blocked = false
      scriptOptions?.onError?.()
    } else onWidgetLoad?.('widget')
    // Like the real widget, it is drawn once per mount.
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies
  }, [])
  return null
}
