import { inquiryEmail } from '@/components/email-template'
import { env as serverEnv } from '@/env'
import { CONTACT_EMAIL, CONTACT_EMAIL_DOMAIN } from '@/lib/config'
import { createContactFormSchema, type ContactFormPayload } from '@/lib/schemas/contact-form'
import type { HouseIdentifier } from '@/lib/types'
import { Resend } from 'resend'
import { verifyTurnstileToken } from './turnstile.server'

export type ContactSubmissionResult =
  | { ok: true }
  | { ok: false; code: 'delivery_failed' | 'invalid_submission' | 'verification_failed' }

/** What the browser and the request say about who sent the submission. */
export interface SubmissionOrigin {
  turnstileToken?: unknown
  remoteIp?: string
}

const contactFormSchema = createContactFormSchema()

/**
 * Only the production Worker reaches the houses' inboxes: one house's own, or
 * the shared one for several. A local preview is a production build too, so the
 * build mode can't decide.
 */
function recipient(places: HouseIdentifier[]) {
  const [house, ...others] = places
  switch (__DEPLOY_ENV__) {
    case 'production':
      return others.length === 0 ? `${house}@${CONTACT_EMAIL_DOMAIN}` : CONTACT_EMAIL
    case 'preview':
      return 'delivered+guesthouseosaka@resend.dev'
    case 'development':
      return `dev@${CONTACT_EMAIL_DOMAIN}`
  }
}

export async function submitContactForm(
  payload: ContactFormPayload,
  { turnstileToken, remoteIp }: SubmissionOrigin = {}
): Promise<ContactSubmissionResult> {
  const parsed = contactFormSchema.safeParse(payload)
  if (!parsed.success) return { ok: false, code: 'invalid_submission' }
  if (!(await verifyTurnstileToken(turnstileToken, remoteIp))) {
    return { ok: false, code: 'verification_failed' }
  }

  const { places, account } = parsed.data.data
  // Created per call: `env` can only be read while handling a request.
  const { error } = await new Resend(serverEnv.RESEND_API_KEY).emails.send({
    from: `Guest House Osaka <${CONTACT_EMAIL}>`,
    to: recipient(places),
    replyTo: account.email,
    ...inquiryEmail(parsed.data)
  })
  if (error) {
    console.error('Failed to send contact form email', error)
    return { ok: false, code: 'delivery_failed' }
  }
  return { ok: true }
}
