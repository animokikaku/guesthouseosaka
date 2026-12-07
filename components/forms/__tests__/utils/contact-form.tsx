import { ContactForm } from '@/components/forms/contact-form'
import type { ContactFormProps } from '@/components/forms/use-contact-form'
import { LegalNoticeContext } from '@/components/legal-notice-dialog'
import { Toaster } from '@/components/ui/toast'
import type { ContactFormConfig, HouseTitles } from '@/lib/types'
import { fireEvent, render, screen } from '@testing-library/react'

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

/**
 * Shared by the contact form suites, which are split so they run in parallel:
 * rendering the real forms is the slowest thing the unit suite does.
 */

const houseTitles: HouseTitles = [
  { slug: 'orange', title: 'Orange House' },
  { slug: 'apple', title: 'Apple House' },
  { slug: 'lemon', title: 'Lemon House' }
]

/** Labels as an editor would configure them in Sanity. */
const fields: ContactFormConfig['fields'] = {
  places: { label: 'Houses', description: 'Choose up to three.' },
  date: { label: 'Date' },
  hour: { label: 'Time' },
  stayDuration: { label: 'Length of stay', placeholder: 'Select a length' },
  name: { label: 'Name' },
  age: { label: 'Age' },
  gender: { label: 'Gender', placeholder: 'Select gender' },
  nationality: { label: 'Nationality' },
  email: { label: 'Email', description: 'We reply to this address.' },
  phone: { label: 'Phone' },
  message: { label: 'Message' }
}

export const account = {
  name: 'Jo Tanaka',
  age: '25',
  gender: 'male',
  nationality: 'Japan',
  email: 'jo@example.com',
  phone: ''
}

/** A form as its page renders it, with what the page's address asked for. */
export function renderForm(
  props: DistributiveOmit<ContactFormProps, keyof ContactFormConfig | 'houseTitles'>
) {
  return render(
    <LegalNoticeContext value={null}>
      <ContactForm
        title="Contact us"
        description={null}
        fields={fields}
        houseTitles={houseTitles}
        {...props}
      />
      <Toaster />
    </LegalNoticeContext>
  )
}

export function setInput(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

export function choose(label: string, option: RegExp) {
  fireEvent.click(screen.getByRole('combobox', { name: label }))
  // Base UI only selects the highlighted item, and jsdom has no pointer to hover it.
  const item = screen.getByRole('option', { name: option })
  fireEvent.mouseMove(item)
  fireEvent.click(item)
}

/** Everything the three forms share: a house, the account group, a message and consent. */
export function fillSharedFields() {
  fireEvent.click(screen.getByRole('button', { name: 'Orange House' }))
  choose('Gender', /\bmale\b/i)
  setInput('Name', account.name)
  setInput('Age', account.age)
  setInput('Nationality', account.nationality)
  setInput('Email', account.email)
  // Optional on the tour and move-in forms, which append that to its label.
  fireEvent.change(screen.getByRole('textbox', { name: /\bMessage\b/ }), {
    target: { value: 'Hello there' }
  })
  fireEvent.click(screen.getByRole('checkbox'))
}

export function submit() {
  fireEvent.click(screen.getByRole('button', { name: /\bsubmit\b/i }))
}

/** Submits past the browser's own `required` checks, so the form's validation runs. */
export function submitIncomplete() {
  const form = document.querySelector('form')
  if (form) form.noValidate = true
  submit()
}
