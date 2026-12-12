import { OptionalLabel } from '@/components/forms/fields/fields'
import { TurnstileWidget } from '@/components/forms/turnstile'
import { useContactForm, type ContactFormProps } from '@/components/forms/use-contact-form'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { Field, FieldGroup, FieldSeparator } from '@/components/ui/field'
import { toRoomOptions } from '@/lib/rooms'
import { HouseIdentifierValues } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useSelector } from '@tanstack/react-form'
import {
  CakeIcon,
  GlobeIcon,
  Loader2Icon,
  MailIcon,
  PhoneIcon,
  UserIcon,
  type LucideIcon
} from 'lucide-react'
import { useTranslations } from 'use-intl'

const ACCOUNT_INPUTS: {
  name: 'name' | 'age' | 'nationality' | 'email' | 'phone'
  Icon: LucideIcon
  input: React.ComponentProps<'input'>
}[] = [
  { name: 'name', Icon: UserIcon, input: { required: true, type: 'text', autoComplete: 'name' } },
  {
    name: 'age',
    Icon: CakeIcon,
    input: { required: true, type: 'number', min: 1, inputMode: 'numeric', autoComplete: 'off' }
  },
  {
    name: 'nationality',
    Icon: GlobeIcon,
    input: { required: true, type: 'text', autoComplete: 'country-name' }
  },
  {
    name: 'email',
    Icon: MailIcon,
    input: { required: true, type: 'email', autoComplete: 'email', spellCheck: false }
  },
  { name: 'phone', Icon: PhoneIcon, input: { type: 'tel', autoComplete: 'tel' } }
]

type FormApi = ReturnType<typeof useContactForm>['form']

export function ContactForm(props: ContactFormProps) {
  const { kind, fields } = props
  const rooms =
    props.kind === 'move-in' && props.rooms !== null
      ? toRoomOptions(props.rooms, HouseIdentifierValues)
      : []
  const { form, turnstile } = useContactForm(
    props,
    rooms.flatMap((house) => house.rooms)
  )

  return (
    <ContactFormCard form={form} turnstile={turnstile} {...props}>
      <form.Field
        name="places"
        children={(field) => (
          <field.PlacesField {...fields.places} houseTitles={props.houseTitles} />
        )}
      />
      <RequestFields {...props} form={form} options={rooms} />
      <FieldSeparator />
      <AccountFields form={form} fields={fields} />
      <FieldSeparator />
      <form.Field
        name="message"
        children={(field) => <field.MessageField {...fields.message} required={kind === 'other'} />}
      />
      <form.Field name="privacyPolicy" children={(field) => <field.PrivacyPolicyField />} />
    </ContactFormCard>
  )
}

/** What the visit or move-in asks for: the rooms, the date, the hour or the stay. */
function RequestFields({
  form,
  options,
  kind,
  fields,
  houseTitles
}: ContactFormProps & { form: FormApi; options: ReturnType<typeof toRoomOptions> }) {
  const t = useTranslations('forms.fields.stay_duration.options')
  // The "Rooms" field offers the rooms of the houses selected so far.
  const places = useSelector(form.atom, (state) => state.values.places)
  const groups = houseTitles
    .filter((house) => places.includes(house.slug))
    .map((house) => ({
      house: house.slug,
      title: house.title ?? house.slug,
      pricesFrom: house.roomPricesFrom === true,
      rooms: options.find((option) => option.house === house.slug)?.rooms ?? []
    }))

  return (
    <>
      {kind === 'move-in' && (
        <form.Field name="rooms" children={(field) => <field.RoomsField groups={groups} />} />
      )}
      {kind !== 'other' && (
        <form.Field
          name="date"
          children={(field) => <field.InputField required type="date" {...fields.date} />}
        />
      )}
      {kind === 'tour' && (
        <form.Field
          name="hour"
          children={(field) => <field.InputField type="time" {...fields.hour} />}
        />
      )}
      {kind === 'move-in' && (
        <form.Field
          name="stayDuration"
          children={(field) => (
            <field.SelectField
              {...fields.stayDuration}
              options={[
                { value: '1-month', label: t('one_month') },
                { value: '3-months', label: t('three_month') },
                { value: 'long-term', label: t('long_term') }
              ]}
            />
          )}
        />
      )}
    </>
  )
}

/** Who is asking: gender, then the text inputs. */
function AccountFields({ form, fields }: Pick<ContactFormProps, 'fields'> & { form: FormApi }) {
  const t = useTranslations('forms.fields.gender.options')

  return (
    <>
      <form.Field
        name="account.gender"
        children={(field) => (
          <field.SelectField
            {...fields.gender}
            options={[
              { label: t('male'), value: 'male' },
              { label: t('female'), value: 'female' }
            ]}
          />
        )}
      />
      {ACCOUNT_INPUTS.map(({ name, Icon, input }) => (
        <form.Field
          key={name}
          name={`account.${name}`}
          children={(field) => (
            <field.InputField
              {...input}
              {...fields[name]}
              label={
                input.required === true ? (
                  fields[name].label
                ) : (
                  <OptionalLabel>{fields[name].label}</OptionalLabel>
                )
              }
              icon={<Icon />}
            />
          )}
        />
      ))}
    </>
  )
}

/** The card around a form: its title, the form with Turnstile's widget, and the submit button. */
function ContactFormCard({
  form,
  turnstile,
  kind,
  title,
  description,
  children
}: ReturnType<typeof useContactForm> &
  Pick<ContactFormProps, 'kind' | 'title' | 'description'> & { children: React.ReactNode }) {
  const t = useTranslations('SubmitButton')
  const isSubmitting = useSelector(form.atom, (state) => state.isSubmitting)
  const formId = `${kind}-form`

  return (
    <Card className="mx-auto w-full sm:max-w-2xl">
      {(title !== '' || description !== null) && (
        <CardHeader>
          {title !== '' && <CardTitle>{title}</CardTitle>}
          {description !== null && <CardDescription>{description}</CardDescription>}
        </CardHeader>
      )}
      <CardContent>
        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault()
            // The button stays pressable while sending, and Enter in a field submits too.
            if (!form.state.isSubmitting) void form.handleSubmit()
          }}
        >
          <FieldGroup>{children}</FieldGroup>
          <TurnstileWidget {...turnstile} />
        </form>
      </CardContent>
      <CardFooter>
        <Field orientation="horizontal">
          {/* Outside the <form>, so it submits through the native `form=` association. While
              sending it is `aria-disabled` rather than disabled, so it keeps the keyboard's focus. */}
          <Button
            type="submit"
            form={formId}
            disabled={isSubmitting}
            focusableWhenDisabled
            aria-busy={isSubmitting}
            className="relative aria-disabled:cursor-progress aria-disabled:opacity-50"
          >
            {/* Over the label, which stays in place (and named), so the button keeps its width while sending. */}
            {isSubmitting && (
              <span
                aria-hidden="true"
                className="absolute inset-0 flex items-center justify-center"
              >
                <Loader2Icon className="animate-spin" />
              </span>
            )}
            <span className={cn(isSubmitting && 'opacity-0')}>{t('label')}</span>
          </Button>
        </Field>
      </CardFooter>
    </Card>
  )
}
