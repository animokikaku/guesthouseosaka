import { submitContactForm } from '@/app/actions/contact.functions'
import { useAppForm } from '@/components/forms/app-form'
import { useTurnstile } from '@/components/forms/turnstile'
import { CONTACT_EMAIL } from '@/lib/config'
import {
  createContactFormSchema,
  type ContactFormPayload,
  type ValidationMessages
} from '@/lib/schemas/contact-form'
import type { RoomOption, RoomsByHouse } from '@/lib/rooms'
import type { ContactFormConfig, HouseIdentifier, HouseTitles } from '@/lib/types'
import { useNavigate } from '@tanstack/react-router'
import { useLocale, useTranslations } from 'use-intl'

/**
 * Every form's fields as the visitor edits them, wider than what the schema
 * accepts (no gender yet, an unticked box). Each form sends only its own.
 */
interface ContactFormDraft {
  places: HouseIdentifier[]
  rooms: string[]
  date: string
  hour: string
  stayDuration: string
  account: Record<'name' | 'age' | 'gender' | 'nationality' | 'email' | 'phone', string>
  message: string
  privacyPolicy: boolean
}

const EMPTY_DRAFT: ContactFormDraft = {
  places: [],
  rooms: [],
  date: '',
  hour: '',
  stayDuration: '',
  account: { name: '', age: '', gender: '', nationality: '', email: '', phone: '' },
  message: '',
  privacyPolicy: false
}

/** A contact type's form, with what its page's address asks to start from. */
export type ContactFormProps = ContactFormConfig & { houseTitles: HouseTitles } & (
    | { kind: 'tour' }
    /** The rooms on offer (none: no "Rooms" field), and the one a house page's link asks for (see `roomKey`). */
    | { kind: 'move-in'; rooms: RoomsByHouse | null; room: string | undefined }
    /** The house a fully booked house's page asks about. */
    | { kind: 'other'; house: HouseIdentifier | undefined }
  )

function initialValues(props: ContactFormProps, rooms: RoomOption[]): ContactFormDraft {
  switch (props.kind) {
    case 'tour':
      return EMPTY_DRAFT
    case 'other':
      return { ...EMPTY_DRAFT, places: props.house === undefined ? [] : [props.house] }
    case 'move-in': {
      // An address anyone can edit: only a room on offer counts.
      const asked = rooms.find(({ key }) => key === props.room)
      if (asked === undefined) return EMPTY_DRAFT
      // A room that isn't free yet can't be moved into before its date.
      const date = asked.free ? '' : (asked.availableFrom ?? '')
      return { ...EMPTY_DRAFT, places: [asked.house], rooms: [asked.key], date }
    }
  }
}

/**
 * The validation copy in the page's language. Each key is read with its own
 * literal `t()` call so `eloqnt lint` can see it is used, and the
 * `ValidationMessages` type makes leaving one out a type error.
 */
function useValidationMessages(): ValidationMessages {
  const t = useTranslations('forms.validation')
  return {
    places_min: t('places_min'),
    places_max: t('places_max'),
    name_min: t('name_min'),
    name_max: t('name_max'),
    age_positive: t('age_positive'),
    gender_required: t('gender_required'),
    nationality_required: t('nationality_required'),
    nationality_max: t('nationality_max'),
    email: t('email'),
    phone: t('phone'),
    message_min: t('message_min'),
    message_max: t('message_max'),
    date_future: t('date_future'),
    privacy_policy: t('privacy_policy'),
    stay_duration: t('stay_duration'),
    time_range: t('time_range')
  }
}

/**
 * A contact form validated against its type's schema on submit, which sends
 * the parsed payload with a Turnstile token and reports how it went.
 */
export function useContactForm(props: ContactFormProps, rooms: RoomOption[]) {
  const type = props.kind
  const t = useTranslations('forms.status')
  const navigate = useNavigate()
  const locale = useLocale()
  const turnstile = useTurnstile()
  const schema = createContactFormSchema(useValidationMessages())

  const send = async (payload: ContactFormPayload) => {
    // The bot check runs now, so the visitor may have to tick Cloudflare's box first.
    const turnstileToken = await turnstile.token().catch(() => {
      throw new Error('verification_failed')
    })
    const result = await submitContactForm({ data: { payload, turnstileToken } })
    if (!result.ok) throw new Error(result.code)
    void navigate({ to: '/$locale/contact', params: { locale } })
  }

  const form = useAppForm({
    defaultValues: initialValues(props, rooms),
    validators: [
      {
        triggers: [],
        run: ({ parseWithSchema, createOutput }) => {
          const result = parseWithSchema<ContactFormPayload>({
            '~standard': {
              version: 1,
              vendor: 'guesthouseosaka',
              validate(value) {
                const parsed = schema.safeParse({ type, data: value })
                if (parsed.success) return { value: parsed.data }
                // Field paths are relative to the payload's data.
                return {
                  issues: parsed.error.issues.map(({ message, path }) => ({
                    message,
                    path: path.slice(1)
                  }))
                }
              }
            }
          })
          return result.success ? createOutput(result.value) : result.errors
        }
      }
    ],
    onSubmitInvalid: () => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
    onSubmit: async ({ validatorOutputs: [payload], createValidationError }) => {
      // Submission only runs once the validator has produced the payload.
      if (payload === undefined) throw new Error(`The ${type} form submitted without its payload.`)
      // Loaded here, like the layout's Toaster, so no page preloads the toast code.
      const { toast } = await import('@/components/ui/toast')
      return await toast
        .promise(send(payload), {
          loading: { title: t('sending') },
          success: {
            title: t('success.message'),
            description: t('success.description', { name: payload.data.account.name })
          },
          error: (error: unknown) => ({
            title: t('error.message'),
            description:
              error instanceof Error && error.message === 'verification_failed'
                ? t('error.verification', { email: CONTACT_EMAIL })
                : t('error.description', { email: CONTACT_EMAIL })
          })
        })
        .catch(() => createValidationError(t('error.message')))
    }
  })

  return { form, turnstile: turnstile.widget }
}
