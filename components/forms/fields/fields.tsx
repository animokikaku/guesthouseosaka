import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea
} from '@/components/ui/input-group'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { MESSAGE_MAX_LENGTH } from '@/lib/schemas/contact-form'
import type { FieldWithValue } from '@tanstack/react-form'
import { useId, type ComponentProps, type ReactNode } from 'react'
import { useTranslations } from 'use-intl'

/** What every field shows around its control, from the contact type's field config. */
interface FieldText {
  label: ReactNode
  description?: string
}

/** Control props a field sets itself. */
type OwnedProps = 'onChange' | 'onBlur' | 'value' | 'id' | 'name'

/** Fixed control width once the field group is wide enough to lay fields out in a row. */
const CONTROL_WIDTH =
  'w-full min-w-0 @md/field-group:w-55 @md/field-group:min-w-55 @md/field-group:max-w-55'

/**
 * Ids and ARIA wiring tying a control to its description and error. Spread
 * `controlProps` after any caller props so the generated relationships win.
 */
export function useFieldControl<T>(field: FieldWithValue<T>, description?: string) {
  const isInvalid = field.meta.isInvalid
  const control = `form-${useId()}-${field.name}`
  const ids = { control, description: `${control}-description`, error: `${control}-error` }
  const describedBy = [
    ...(description === undefined ? [] : [ids.description]),
    ...(isInvalid ? [ids.error] : [])
  ].join(' ')

  return {
    ids,
    isInvalid,
    errors: field.errors,
    description,
    controlProps: {
      id: control,
      'aria-invalid': isInvalid,
      'aria-describedby': describedBy === '' ? undefined : describedBy,
      'aria-errormessage': isInvalid ? ids.error : undefined
    }
  }
}

type FieldControl = ReturnType<typeof useFieldControl>

/** The field's description, then its error once it has one. */
function FieldNotes({
  control: { ids, description, isInvalid, errors }
}: {
  control: FieldControl
}) {
  return (
    <>
      {description !== undefined && (
        <FieldDescription id={ids.description}>{description}</FieldDescription>
      )}
      {isInvalid && <FieldError id={ids.error} errors={errors} />}
    </>
  )
}

/** The label, description and error beside or above a control. */
export function FieldHeader({ control, label }: { control: FieldControl; label: ReactNode }) {
  return (
    <FieldContent>
      <FieldLabel htmlFor={control.ids.control}>{label}</FieldLabel>
      <FieldNotes control={control} />
    </FieldContent>
  )
}

/** A label followed by "(optional)". */
export function OptionalLabel({ children }: { children: ReactNode }) {
  const t = useTranslations('forms.fields')
  return (
    <span>
      {children} <span className="text-muted-foreground text-xs">{t('optional')}</span>
    </span>
  )
}

type InputFieldProps = FieldText &
  Omit<ComponentProps<'input'>, OwnedProps> & {
    field: FieldWithValue<string>
    icon?: ReactNode
  }

/** A text, date or time input, with its icon at the end when it has one. */
export function InputField({ field, label, description, icon, ...props }: InputFieldProps) {
  const control = useFieldControl(field, description)
  const { controlProps } = control
  const input = {
    ...props,
    ...controlProps,
    name: field.name,
    value: field.value,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      field.handleChange(event.target.value),
    onBlur: () => field.handleBlur()
  }

  return (
    <Field orientation="responsive" data-invalid={field.meta.isInvalid}>
      <FieldHeader control={control} label={label} />
      {icon === undefined ? (
        <Input {...input} className={CONTROL_WIDTH} />
      ) : (
        <InputGroup className={CONTROL_WIDTH}>
          <InputGroupInput {...input} />
          <InputGroupAddon>{icon}</InputGroupAddon>
        </InputGroup>
      )}
    </Field>
  )
}

interface SelectFieldProps extends FieldText {
  field: FieldWithValue<string>
  options: { value: string; label: string }[]
  placeholder?: string
}

export function SelectField({ field, label, description, options, placeholder }: SelectFieldProps) {
  const control = useFieldControl(field, description)
  const { controlProps } = control

  return (
    <Field orientation="responsive" data-invalid={field.meta.isInvalid}>
      <FieldHeader control={control} label={label} />
      <Select
        required
        items={options}
        name={field.name}
        value={field.value}
        onValueChange={(value) => field.handleChange(value ?? '')}
      >
        <SelectTrigger {...controlProps} className={CONTROL_WIDTH}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  )
}

interface MessageFieldProps extends FieldText {
  field: FieldWithValue<string>
  required: boolean
  placeholder?: string
}

/** A textarea counting down to the longest message, its description and error under it. */
export function MessageField({
  field,
  label,
  description,
  required,
  placeholder
}: MessageFieldProps) {
  const control = useFieldControl(field, description)
  const { ids, controlProps } = control
  const t = useTranslations('MessageField')

  return (
    <Field data-invalid={field.meta.isInvalid}>
      <FieldContent>
        <FieldLabel htmlFor={ids.control}>
          {required ? label : <OptionalLabel>{label}</OptionalLabel>}
        </FieldLabel>
      </FieldContent>
      <InputGroup>
        <InputGroupTextarea
          {...controlProps}
          placeholder={placeholder}
          rows={6}
          className="min-h-24 resize-none"
          maxLength={MESSAGE_MAX_LENGTH}
          name={field.name}
          value={field.value}
          onBlur={() => field.handleBlur()}
          onChange={(event) => field.handleChange(event.target.value)}
        />
        <InputGroupAddon align="block-end">
          <InputGroupText className="tabular-nums" aria-live="polite">
            {t('character_counter', {
              count: `${field.value.length}`,
              max: `${MESSAGE_MAX_LENGTH}`
            })}
          </InputGroupText>
        </InputGroupAddon>
      </InputGroup>
      <FieldNotes control={control} />
    </Field>
  )
}
