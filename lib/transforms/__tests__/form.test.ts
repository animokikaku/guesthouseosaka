// @vitest-environment node

import { toContactFormConfig } from '../form'
import { createContactType, createContactTypeFields } from './mocks'

describe('toContactFormConfig fields', () => {
  it('transforms all fields from input', () => {
    const fields = createContactTypeFields()

    const result = toContactFormConfig(createContactType({ fields })).fields

    expect(Object.keys(result)).toHaveLength(11)
    // Verify each field is transformed with its label
    expect(result.places.label).toBe(fields.places?.label)
    expect(result.date.label).toBe(fields.date?.label)
    expect(result.stayDuration.label).toBe(fields.stayDuration?.label)
    expect(result.nationality.label).toBe(fields.nationality?.label)
  })

  it('preserves placeholder and description values', () => {
    const fields = createContactTypeFields()

    const result = toContactFormConfig(createContactType({ fields })).fields

    // Fields with placeholders should preserve them
    expect(result.stayDuration.placeholder).toBe(fields.stayDuration?.placeholder)
    expect(result.email.placeholder).toBe(fields.email?.placeholder)
    // Fields without placeholders should be undefined
    expect(result.places.placeholder).toBeUndefined()
    expect(result.date.placeholder).toBeUndefined()
  })

  it('falls back to an empty label when a field config is missing', () => {
    const fields = { ...createContactTypeFields(), hour: null }

    const result = toContactFormConfig(createContactType({ fields })).fields

    expect(result.hour).toEqual({ label: '', placeholder: undefined, description: undefined })
  })
})

describe('toContactFormConfig', () => {
  it('transforms contact type with title and description', () => {
    const contactType = createContactType()

    const result = toContactFormConfig(contactType)

    expect(result.title).toBe(contactType.title)
    expect(result.description).toBe(contactType.description)
    expect(result.fields.places.label).toBe(contactType.fields.places?.label)
  })

  it('handles contact type with null title', () => {
    const contactType = createContactType({ title: null })

    const result = toContactFormConfig(contactType)

    expect(result.title).toBe('')
    expect(result.description).toBe(contactType.description)
  })
})
