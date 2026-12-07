// @vitest-environment node

import {
  createContactFormSchema,
  type ContactFormPayload,
  type ValidationMessages
} from '../contact-form'

type ValidationKey = keyof ValidationMessages

// Reports which message each rule asks for; the copy itself lives in the catalogs.
const t = new Proxy({}, { get: (_, key) => key }) as ValidationMessages

const account = {
  name: 'Jo Tanaka',
  age: '25',
  gender: 'male',
  nationality: 'Japan',
  email: 'jo@example.com',
  phone: ''
} as const

const inquiry = {
  places: ['orange'],
  account,
  message: 'Hello, I have a question.',
  privacyPolicy: true
} as const

// Far enough ahead that "today or later" never depends on the clock.
const tour = { ...inquiry, date: '2099-01-15', hour: '14:00' } as const
const moveIn = { ...inquiry, rooms: [], date: '2099-01-15', stayDuration: '3-months' } as const

const contactFormSchema = createContactFormSchema(t)

/** Parses a form's data as its submission, `{ type, data }`. */
const formSchema = (type: ContactFormPayload['type']) => ({
  safeParse: (data: unknown) => contactFormSchema.safeParse({ type, data })
})

const forms = [
  { name: 'tour', schema: formSchema('tour'), valid: tour },
  { name: 'move-in', schema: formSchema('move-in'), valid: moveIn },
  { name: 'general inquiry', schema: formSchema('other'), valid: inquiry }
]

/** The submitted value with one part replaced, e.g. `{ account: { age: '0' } }`. */
function withPatch<T extends { account: object }>(
  valid: T,
  { account: accountPatch, ...patch }: Record<string, unknown> & { account?: object }
) {
  return { ...valid, ...patch, account: { ...valid.account, ...accountPatch } }
}

/** The localized message the user sees for each failing field, keyed by its path. */
function errorsOf(result: {
  success: boolean
  error?: { issues: { path: PropertyKey[]; message: string }[] }
}) {
  return Object.fromEntries(
    // Without the submission's leading `data`, as the form's fields are named.
    (result.error?.issues ?? []).map((issue) => [issue.path.slice(1).join('.'), issue.message])
  )
}

describe.each(forms)('$name form', ({ schema, valid }) => {
  it('accepts a complete submission', () => {
    expect(schema.safeParse(valid).success).toBe(true)
  })

  it.each<[string, Record<string, unknown>]>([
    ['three houses', { places: ['orange', 'apple', 'lemon'] }],
    ['a two-letter name', { account: { name: 'Jo' } }],
    ['an international phone number', { account: { phone: '+81 90 1234 5678' } }]
  ])('accepts %s', (_name, patch) => {
    expect(schema.safeParse(withPatch(valid, patch)).success).toBe(true)
  })

  // Every form shares these rules, so each runs against all three schemas.
  it.each<{ name: string; patch: Record<string, unknown>; path: string; key: ValidationKey }>([
    { name: 'no house', patch: { places: [] }, path: 'places', key: 'places_min' },
    {
      name: 'four houses',
      patch: { places: ['orange', 'apple', 'lemon', 'orange'] },
      path: 'places',
      key: 'places_max'
    },
    {
      name: 'a one-letter name',
      patch: { account: { name: 'J' } },
      path: 'account.name',
      key: 'name_min'
    },
    {
      name: 'a 101-letter name',
      patch: { account: { name: 'a'.repeat(101) } },
      path: 'account.name',
      key: 'name_max'
    },
    {
      name: 'an age of zero',
      patch: { account: { age: '0' } },
      path: 'account.age',
      key: 'age_positive'
    },
    {
      name: 'an age in words',
      patch: { account: { age: 'twenty' } },
      path: 'account.age',
      key: 'age_positive'
    },
    {
      name: 'no gender',
      patch: { account: { gender: '' } },
      path: 'account.gender',
      key: 'gender_required'
    },
    {
      name: 'no nationality',
      patch: { account: { nationality: '' } },
      path: 'account.nationality',
      key: 'nationality_required'
    },
    {
      name: 'a malformed email',
      patch: { account: { email: 'jo@' } },
      path: 'account.email',
      key: 'email'
    },
    {
      name: 'a malformed phone',
      patch: { account: { phone: 'call me' } },
      path: 'account.phone',
      key: 'phone'
    },
    {
      name: 'an unchecked privacy policy',
      patch: { privacyPolicy: false },
      path: 'privacyPolicy',
      key: 'privacy_policy'
    },
    {
      name: 'a 3001-character message',
      patch: { message: 'a'.repeat(3001) },
      path: 'message',
      key: 'message_max'
    }
  ])('rejects $name with its message', ({ patch, path, key }) => {
    const result = schema.safeParse(withPatch(valid, patch))

    expect(errorsOf(result)).toEqual({ [path]: key })
  })

  it('rejects a house that does not exist', () => {
    expect(schema.safeParse(withPatch(valid, { places: ['banana'] })).success).toBe(false)
  })
})

describe('tour form', () => {
  const schema = formSchema('tour')

  it.each(['10:00', '20:00', '14:30'])('accepts a %s visit', (hour) => {
    expect(schema.safeParse({ ...tour, hour }).success).toBe(true)
  })

  it.each(['09:59', '20:01'])('rejects a %s visit outside contact hours', (hour) => {
    expect(errorsOf(schema.safeParse({ ...tour, hour }))).toEqual({ hour: 'time_range' })
  })

  describe('date', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    // 20:00 on Jan 14 in New York is already 10:00 on Jan 15 in Osaka, where the
    // visit happens; the browser and the server must agree on "today".
    it('compares against the current date in Osaka, not the local one', () => {
      vi.useFakeTimers({ now: new Date('2026-01-15T01:00:00Z') })

      expect(schema.safeParse({ ...tour, date: '2026-01-15' }).success).toBe(true)
      expect(errorsOf(schema.safeParse({ ...tour, date: '2026-01-14' }))).toEqual({
        date: 'date_future'
      })
    })
  })
})

describe('move-in form', () => {
  const schema = formSchema('move-in')

  it('keeps the rooms of the selected houses, and drops the others', () => {
    const rooms = ['orange-208', 'apple-402', 'orange-10A']

    const sent = (data: object) => {
      const parsed = contactFormSchema.parse({ type: 'move-in', data })
      return parsed.type === 'move-in' ? parsed.data.rooms : undefined
    }

    expect(sent({ ...moveIn, rooms })).toEqual(['orange-208', 'orange-10A'])
    expect(sent({ ...moveIn, places: ['orange', 'apple'], rooms })).toEqual(rooms)
  })

  it.each([
    ['of an unknown house', 'mango-208'],
    ['without a room number', 'orange-'],
    ['with anything but a room number', 'orange-<b>208</b>'],
    ['with a room number too long', 'orange-12345678901']
  ])('rejects a room %s', (_name, room) => {
    expect(schema.safeParse({ ...moveIn, rooms: [room] }).success).toBe(false)
  })

  it.each(['1-month', '3-months', 'long-term'])('accepts a %s stay', (stayDuration) => {
    expect(schema.safeParse({ ...moveIn, stayDuration }).success).toBe(true)
  })

  it('requires a stay duration', () => {
    expect(errorsOf(schema.safeParse({ ...moveIn, stayDuration: '' }))).toEqual({
      stayDuration: 'stay_duration'
    })
  })
})

describe('general inquiry form', () => {
  const schema = formSchema('other')

  it('requires a message of at least five characters', () => {
    expect(schema.safeParse({ ...inquiry, message: 'Hello' }).success).toBe(true)
    expect(errorsOf(schema.safeParse({ ...inquiry, message: 'Hi' }))).toEqual({
      message: 'message_min'
    })
  })

  it('does not ask for a date', () => {
    expect(schema.safeParse(inquiry).success).toBe(true)
  })
})

describe('a submission', () => {
  // The server re-validates against the schema the type names, so a request
  // can't skip the date or hour by claiming a different form.
  it('rejects data that does not match its form type', () => {
    expect(contactFormSchema.safeParse({ type: 'tour', data: inquiry }).success).toBe(false)
  })

  it('rejects an unknown form type', () => {
    expect(contactFormSchema.safeParse({ type: 'job', data: inquiry }).success).toBe(false)
  })
})
