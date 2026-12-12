import { FieldError } from '@/components/ui/field'
import { CONTACT_EMAIL } from '@/lib/config'
import { env } from '@/lib/env'
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'
import { useRef, useState } from 'react'
import { useLocale, useTranslations } from 'use-intl'

/** How long a visitor gets to tick Cloudflare's box before the submission gives up. */
const CHALLENGE_TIMEOUT_MS = 120_000

/**
 * Cloudflare Turnstile's bot check, run when a form is sent rather than when
 * its page loads: `token()` runs the challenge and gives the token a
 * submission spends, a new one each time (a token is good for one submission
 * and five minutes). It rejects when the check can't run or doesn't pass.
 * `widget` goes to `TurnstileWidget`, which the check is drawn into.
 */
export function useTurnstile() {
  const instance = useRef<TurnstileInstance>(null)
  // The challenge `token()` is waiting on.
  const pending = useRef<{ resolve: (token: string) => void; reject: () => void }>(undefined)
  // The widget is drawn once Cloudflare's script has loaded, which a press on submit may precede.
  const drawn = useRef(false)
  // Cloudflare's script didn't load, or the browser can't run the check.
  const [unavailable, setUnavailable] = useState(false)
  const isUnavailable = useRef(false)

  const run = () => {
    instance.current?.reset()
    instance.current?.execute()
  }

  const fail = () => {
    pending.current?.reject()
  }

  const token = () =>
    new Promise<string>((resolve, reject) => {
      const settle = () => {
        clearTimeout(timer)
        pending.current = undefined
      }
      const timer = setTimeout(fail, CHALLENGE_TIMEOUT_MS)
      pending.current = {
        resolve: (value) => {
          settle()
          resolve(value)
        },
        reject: () => {
          settle()
          reject(new Error('Turnstile issued no token'))
        }
      }
      if (isUnavailable.current) fail()
      else if (drawn.current) run()
    })

  return {
    token,
    widget: {
      instance,
      unavailable,
      onDrawn: () => {
        drawn.current = true
        if (pending.current) run()
      },
      onToken: (value: string) => pending.current?.resolve(value),
      onFail: fail,
      onUnavailable: () => {
        isUnavailable.current = true
        setUnavailable(true)
        fail()
      }
    }
  }
}

/**
 * Where Turnstile's check is drawn. It stays invisible unless Cloudflare wants
 * the visitor to tick a box, and then shows in the page's language. When the
 * check can't run at all, it says how else to reach us before the visitor
 * fills in the form.
 */
export function TurnstileWidget({
  instance,
  unavailable,
  onDrawn,
  onToken,
  onFail,
  onUnavailable
}: ReturnType<typeof useTurnstile>['widget']) {
  const t = useTranslations('forms')
  const locale = useLocale()
  // Takes space only once Cloudflare shows the checkbox; otherwise it's 0px tall.
  const [interactive, setInteractive] = useState(false)

  return (
    <>
      <Turnstile
        ref={instance}
        siteKey={env.VITE_TURNSTILE_SITE_KEY}
        options={{
          // Turnstile's codes are lowercase (`zh-cn`, `zh-tw`).
          language: locale.toLowerCase(),
          appearance: 'interaction-only',
          // Waits for `token()` instead of running as soon as it's drawn.
          execution: 'execute',
          // A token is spent as soon as it's issued, so there is nothing to renew.
          refreshExpired: 'never',
          // The token goes through `onToken`, not a hidden form input.
          responseField: false
        }}
        scriptOptions={{ onError: onUnavailable }}
        onWidgetLoad={onDrawn}
        onSuccess={onToken}
        onError={onFail}
        onTimeout={onFail}
        onUnsupported={onUnavailable}
        onBeforeInteractive={() => setInteractive(true)}
        // The field group's gap. The widget sits outside the group so it adds none while hidden.
        className={interactive ? 'mt-7' : undefined}
      />
      {unavailable && (
        <FieldError className="mt-7">
          {t('verification.unavailable', { email: CONTACT_EMAIL })}
        </FieldError>
      )}
    </>
  )
}
