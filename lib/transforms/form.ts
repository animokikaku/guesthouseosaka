import type { ContactFormConfig, FormFieldConfig } from '@/lib/types'
import type { ContactTypeQueryResult } from '@/sanity.types'

type ContactType = NonNullable<ContactTypeQueryResult>

/** An absent or empty text is no text at all: the fields render nothing for it. */
const text = (value: string | null | undefined) =>
  value === null || value === undefined || value === '' ? undefined : value

/** A field config missing from the document gets an empty label. */
const toField = (
  field: { label: string | null; placeholder: string | null; description: string | null } | null
): FormFieldConfig => ({
  label: field?.label ?? '',
  placeholder: text(field?.placeholder),
  description: text(field?.description)
})

/** The query's nulls as the empty label and absent props the form fields expect. */
export function toContactFormConfig({
  title,
  description,
  fields
}: ContactType): ContactFormConfig {
  return {
    // Required by the schema: the fallback is only a safety net.
    title: title ?? '',
    description,
    fields: {
      places: toField(fields.places),
      date: toField(fields.date),
      hour: toField(fields.hour),
      stayDuration: toField(fields.stayDuration),
      name: toField(fields.name),
      age: toField(fields.age),
      gender: toField(fields.gender),
      nationality: toField(fields.nationality),
      email: toField(fields.email),
      phone: toField(fields.phone),
      message: toField(fields.message)
    }
  }
}
