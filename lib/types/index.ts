export const HouseIdentifierValues = ['orange', 'apple', 'lemon'] as const
export type HouseIdentifier = (typeof HouseIdentifierValues)[number]

export function isHouseIdentifier(value: unknown): value is HouseIdentifier {
  return typeof value === 'string' && HouseIdentifierValues.some((house) => house === value)
}

export const ContactTypeValues = ['tour', 'move-in', 'other'] as const
export type ContactType = (typeof ContactTypeValues)[number]

/**
 * The houses' titles in the page's locale, in their navigation order (see the
 * locale layout's loader), each with whether its rooms' prices are starting
 * prices, for the move-in form's rooms.
 */
export type HouseTitles = Array<{
  slug: HouseIdentifier
  title: string | null
  roomPricesFrom?: boolean
}>

export function isContactType(value: unknown): value is ContactType {
  return typeof value === 'string' && ContactTypeValues.some((type) => type === value)
}

/** Builds a Visual Editing `data-sanity` value for a path in the current document. */
export type DataAttributeFn = (path: string) => string

/**
 * A contact form field's copy: `label` is required in the schema and falls
 * back to English in the query.
 */
export interface FormFieldConfig {
  label: string
  placeholder?: string
  description?: string
}

/** A contact type's form copy; the query lists every field explicitly. */
export interface ContactFormConfig {
  title: string
  description: string | null
  fields: Record<
    | 'places'
    | 'date'
    | 'hour'
    | 'stayDuration'
    | 'name'
    | 'age'
    | 'gender'
    | 'nationality'
    | 'email'
    | 'phone'
    | 'message',
    FormFieldConfig
  >
}

export interface ContactNavItem {
  id: string
  slug: ContactType
  title: string
}
