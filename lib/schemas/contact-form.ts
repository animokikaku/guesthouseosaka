import { timeZone } from '@/i18n/formats'
import { HouseIdentifierValues } from '@/lib/types'
import { z } from '@/lib/zod'
import type { Messages } from 'use-intl'
// The one validator, as an ES module: the package's entry is CommonJS, which
// would bundle every validator it has with the contact forms.
import isMobilePhone from 'validator/es/lib/isMobilePhone'

/**
 * The copy for every validation rule. The server parses without it and falls
 * back to zod's English defaults.
 */
export type ValidationMessages = Record<keyof Messages['forms']['validation'], string>

/** The longest message the forms accept, which the message field counts down from. */
export const MESSAGE_MAX_LENGTH = 3000

// `en-CA` formats dates as YYYY-MM-DD, matching the date input's value. Osaka's
// "today", where the visit happens: the browser and the server (UTC) disagree on
// the local one for part of the day.
const tokyoDateFormat = new Intl.DateTimeFormat('en-CA', { timeZone })

function isContactHour(value: string) {
  const [hour, minute] = value.split(':').map(Number)
  const minutes = hour * 60 + minute
  return minutes >= 10 * 60 && minutes <= 20 * 60
}

/** A room as the move-in form holds it (see `roomKey`): a house, then a room number as the listings write them. */
const ROOM_KEY = new RegExp(`^(${HouseIdentifierValues.join('|')})-[\\dA-Za-z-]{1,10}$`)

/**
 * Every form's submission, `{ type, data }`, with its messages in the page's
 * language when given. Unknown keys are stripped, so a form can hold fields
 * its type doesn't send.
 */
export function createContactFormSchema(messages?: ValidationMessages) {
  const m: Partial<ValidationMessages> = messages ?? {}
  const error = (message: string | undefined) => ({ error: message })
  const fields = z.object({
    places: z
      .array(z.enum(HouseIdentifierValues))
      .check(z.minLength(1, m.places_min), z.maxLength(3, m.places_max)),
    // No messages: the field only offers valid rooms. The limit is over every
    // house's rooms, as the form also holds those of houses unselected since.
    rooms: z.array(z.string().check(z.regex(ROOM_KEY))).check(z.maxLength(100)),
    account: z.object({
      name: z.string().check(z.minLength(2, m.name_min), z.maxLength(100, m.name_max)),
      age: z.string().check(z.refine((age) => Number(age) > 0, error(m.age_positive))),
      gender: z.enum(['male', 'female'], error(m.gender_required)),
      nationality: z
        .string()
        .check(z.minLength(1, m.nationality_required), z.maxLength(100, m.nationality_max)),
      email: z.email(m.email),
      phone: z
        .string()
        .check(z.refine((phone) => phone === '' || isMobilePhone(phone, 'any'), error(m.phone)))
    }),
    message: z.string().check(z.maxLength(MESSAGE_MAX_LENGTH, m.message_max)),
    date: z.iso
      .date()
      .check(z.refine((date) => date >= tokyoDateFormat.format(new Date()), error(m.date_future))),
    privacyPolicy: z.literal(true, error(m.privacy_policy)),
    stayDuration: z.enum(['1-month', '3-months', 'long-term'], error(m.stay_duration)),
    hour: z.iso.time().check(z.refine(isContactHour, error(m.time_range)))
  })
  const shared = { places: true, account: true, message: true, privacyPolicy: true } as const

  return z.discriminatedUnion('type', [
    z.object({
      type: z.literal('tour'),
      data: z.pick(fields, { ...shared, date: true, hour: true })
    }),
    z.object({
      type: z.literal('move-in'),
      // The form keeps the rooms of a house the visitor unselects, in case they
      // select it again, and shows them only while it is selected. They aren't sent.
      data: z.pipe(
        z.pick(fields, { ...shared, rooms: true, date: true, stayDuration: true }),
        z.transform(({ rooms, ...data }) => ({
          ...data,
          rooms: rooms.filter((key) => data.places.some((house) => key.startsWith(`${house}-`)))
        }))
      )
    }),
    z.object({
      type: z.literal('other'),
      data: z.extend(z.pick(fields, shared), {
        message: fields.shape.message.check(z.minLength(5, m.message_min))
      })
    })
  ])
}

export type ContactFormPayload = z.output<ReturnType<typeof createContactFormSchema>>
export type ContactFormData<T extends ContactFormPayload['type']> = Extract<
  ContactFormPayload,
  { type: T }
>['data']
