import { CONTACT_EMAIL } from '@/lib/config'
import { routerState } from '@/lib/__tests__/utils/router'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import {
  fillSharedFields,
  renderForm,
  setInput,
  submit,
  submitIncomplete
} from './utils/contact-form'
import { blockTurnstile, failTurnstile, holdTurnstile, TURNSTILE_TOKEN } from './utils/turnstile'

// The server function and the router are the forms' only way out of the browser. Turnstile's
// widget is mocked for every test in vitest.setup.ts.
const { submitContactForm } = vi.hoisted(() => ({ submitContactForm: vi.fn() }))

vi.mock('@/app/actions/contact.functions', () => ({ submitContactForm }))

const other = { kind: 'other', house: undefined } as const

beforeEach(() => {
  submitContactForm.mockReset().mockResolvedValue({ ok: true })
})

describe('form validation and feedback', () => {
  it('moves focus to the first invalid control', async () => {
    renderForm(other)

    submitIncomplete()

    await waitFor(() => expect(document.activeElement).toHaveAttribute('aria-invalid', 'true'))
  })

  it('describes a field with both its description and its error', async () => {
    renderForm(other)

    setInput('Email', 'jo@')
    submitIncomplete()

    const email = screen.getByLabelText('Email')
    await waitFor(() => expect(email).toHaveAttribute('aria-invalid', 'true'))
    // The editor's description first, then the error.
    expect(email).toHaveAccessibleDescription(/^We reply to this address\. \S/)
  })

  it('clears a field’s error once it is corrected, leaving the others', async () => {
    renderForm(other)

    setInput('Email', 'jo@')
    submitIncomplete()

    const email = screen.getByLabelText('Email')
    await waitFor(() => expect(email).toHaveAttribute('aria-invalid', 'true'))

    setInput('Email', 'someone@example.com')

    await waitFor(() => expect(email).toHaveAttribute('aria-invalid', 'false'))
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true')
  })

  it('marks the message optional only where it is', () => {
    const { unmount } = renderForm({ kind: 'tour' })
    expect(screen.getByRole('textbox', { name: /^Message \(optional\)$/ })).toBeInTheDocument()
    unmount()

    renderForm(other)
    expect(screen.getByRole('textbox', { name: 'Message' })).toBeInTheDocument()
  })

  it('counts message characters against the limit', () => {
    renderForm(other)

    setInput('Message', 'Hello')

    expect(screen.getByText(/^5 \/ 3000\b/)).toBeInTheDocument()
  })

  it('ignores a second submit while the first is in flight, and keeps the button focusable', async () => {
    let settle!: (result: { ok: true }) => void
    submitContactForm.mockReturnValueOnce(new Promise((resolve) => (settle = resolve)))
    renderForm(other)

    fillSharedFields()
    submit()

    const button = screen.getByRole('button', { name: /\bsubmit\b/i })
    await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'true'))
    expect(button).toHaveAttribute('aria-busy', 'true')
    // Disabled to assistive technology only: a disabled button would drop the keyboard's focus.
    expect(button).not.toBeDisabled()

    submit()
    // Enter in a field submits without the button.
    fireEvent.submit(document.querySelector('form')!)
    settle({ ok: true })

    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled', 'true'))
    expect(submitContactForm).toHaveBeenCalledTimes(1)
  })

  it('runs the bot check on submit, and sends once it passes', async () => {
    const pass = holdTurnstile()
    renderForm(other)

    // Nothing to wait for before the visitor can press submit.
    expect(screen.getByRole('button', { name: /\bsubmit\b/i })).toBeEnabled()

    fillSharedFields()
    submit()
    expect(await screen.findByText(/\bsending\b/i)).toBeInTheDocument()
    expect(submitContactForm).not.toHaveBeenCalled()

    act(() => pass())
    await waitFor(() =>
      expect(submitContactForm).toHaveBeenCalledWith({
        data: expect.objectContaining({ turnstileToken: TURNSTILE_TOKEN })
      })
    )
  })

  it('runs a new bot check for each submission', async () => {
    submitContactForm.mockResolvedValueOnce({ ok: false, code: 'delivery_failed' })
    renderForm(other)

    fillSharedFields()
    submit()
    await screen.findByText(/failed/i)

    const pass = holdTurnstile()
    submit()
    await screen.findByText(/\bsending\b/i)
    expect(submitContactForm).toHaveBeenCalledTimes(1)

    act(() => pass())
    await waitFor(() => expect(submitContactForm).toHaveBeenCalledTimes(2))
  })

  it('says how else to reach us when the bot check cannot load', async () => {
    blockTurnstile()
    renderForm(other)

    const fallback = await screen.findByRole('alert')
    expect(fallback).toHaveTextContent(/\bcouldn’t load the verification\b/i)
    expect(fallback).toHaveTextContent(CONTACT_EMAIL)

    // The button still answers: it says the message didn't go, instead of doing nothing.
    fillSharedFields()
    submit()

    expect(
      await screen.findByText(/couldn’t confirm this was sent by a person/i)
    ).toBeInTheDocument()
    expect(submitContactForm).not.toHaveBeenCalled()
  })

  it('sends nothing when the bot check fails', async () => {
    failTurnstile()
    renderForm(other)

    fillSharedFields()
    submit()

    expect(
      await screen.findByText(/couldn’t confirm this was sent by a person/i)
    ).toBeInTheDocument()
    expect(screen.getByText((text) => text.includes(CONTACT_EMAIL))).toBeInTheDocument()
    expect(submitContactForm).not.toHaveBeenCalled()
    expect(routerState.navigate).not.toHaveBeenCalled()
  })

  it('keeps the visitor on the form when delivery fails', async () => {
    submitContactForm.mockResolvedValueOnce({ ok: false, code: 'delivery_failed' })
    renderForm(other)

    fillSharedFields()
    submit()

    expect(await screen.findByText(/failed/i)).toBeInTheDocument()
    // Tells the visitor where to write instead.
    expect(screen.getByText((text) => text.includes(CONTACT_EMAIL))).toBeInTheDocument()
    expect(routerState.navigate).not.toHaveBeenCalled()
  })

  it('asks the visitor to retry when the bot check rejects them', async () => {
    submitContactForm.mockResolvedValueOnce({ ok: false, code: 'verification_failed' })
    renderForm(other)

    fillSharedFields()
    submit()

    expect(
      await screen.findByText(/couldn’t confirm this was sent by a person/i)
    ).toBeInTheDocument()
    expect(screen.getByText((text) => text.includes(CONTACT_EMAIL))).toBeInTheDocument()
    expect(submitContactForm).toHaveBeenCalledWith({
      data: expect.objectContaining({ turnstileToken: TURNSTILE_TOKEN })
    })
    expect(routerState.navigate).not.toHaveBeenCalled()
  })
})
