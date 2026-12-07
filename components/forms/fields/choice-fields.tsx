import { useFieldControl } from '@/components/forms/fields/fields'
import { HouseIcon } from '@/components/house-icon'
import { LegalNoticeDialog } from '@/components/legal-notice-dialog'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet
} from '@/components/ui/field'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { HouseIdentifier, HouseTitles } from '@/lib/types'
import { cn } from '@/lib/utils'
import type { FieldWithValue } from '@tanstack/react-form'
import type { ReactNode } from 'react'
import { useTranslations } from 'use-intl'

/** A pressed house's icon, filled in its color. */
const PRESSED_ICON: Record<HouseIdentifier, string> = {
  apple: 'data-pressed:*:[svg]:fill-red-500 data-pressed:*:[svg]:stroke-red-500',
  lemon: 'data-pressed:*:[svg]:fill-yellow-500 data-pressed:*:[svg]:stroke-yellow-500',
  orange: 'data-pressed:*:[svg]:fill-orange-500 data-pressed:*:[svg]:stroke-orange-500'
}

function renderPolicyLink(chunks: ReactNode, onAgree: () => void) {
  return <LegalNoticeDialog onAgree={onAgree}>{chunks}</LegalNoticeDialog>
}

/** The consent checkbox, whose link opens the privacy policy. */
export function PrivacyPolicyField({ field }: { field: FieldWithValue<boolean> }) {
  const { ids, controlProps } = useFieldControl(field)
  const labelId = `${ids.control}-label`
  const t = useTranslations('forms.fields')

  return (
    <FieldSet data-invalid={field.meta.isInvalid}>
      <FieldGroup data-slot="checkbox-group">
        <Field orientation="horizontal" data-invalid={field.meta.isInvalid}>
          <Checkbox
            {...controlProps}
            name={field.name}
            nativeButton
            render={<button type="button" aria-labelledby={labelId} />}
            checked={field.value}
            onCheckedChange={(checked) => field.handleChange(checked)}
            onBlur={() => field.handleBlur()}
          />
          <FieldLabel
            id={labelId}
            htmlFor={ids.control}
            className="text-muted-foreground font-normal"
          >
            <span className="text-muted-foreground">
              {t.rich('privacy_policy_agreement', {
                link: (chunks) => renderPolicyLink(chunks, () => field.handleChange(true))
              })}
            </span>
          </FieldLabel>
        </Field>
      </FieldGroup>
      {field.meta.isInvalid && <FieldError id={ids.error} errors={field.errors} />}
    </FieldSet>
  )
}

/** The houses to ask about, as toggle buttons with each house's icon. */
export function PlacesField({
  field,
  label,
  description,
  houseTitles
}: {
  field: FieldWithValue<string[]>
  label: string
  description?: string
  houseTitles: HouseTitles
}) {
  return (
    <FieldSet data-invalid={field.meta.isInvalid}>
      <FieldLegend variant="label">{label}</FieldLegend>
      {description !== undefined && <FieldDescription>{description}</FieldDescription>}
      <ToggleGroup
        multiple
        data-slot="checkbox-group"
        variant="outline"
        className="grid w-full max-w-88 grid-cols-3 items-stretch sm:flex sm:w-fit sm:max-w-none sm:flex-row sm:items-center"
        spacing={2}
        value={field.value}
        onValueChange={(value) => field.handleChange(value)}
        onBlur={() => field.handleBlur()}
      >
        {houseTitles.map(({ slug, title }) => (
          <ToggleGroupItem
            key={slug}
            name={field.name}
            value={slug}
            aria-invalid={field.meta.isInvalid}
            className={cn(
              'h-auto w-full min-w-0 flex-col gap-2 rounded-xl px-3 py-3 text-center text-[11px] leading-none whitespace-nowrap max-[360px]:text-[10px] sm:h-9 sm:w-auto sm:min-w-9 sm:flex-row sm:rounded-md sm:px-2.5 sm:py-0 sm:text-left sm:text-sm sm:leading-normal [&_svg:not([class*=size-])]:size-7 sm:[&_svg:not([class*=size-])]:size-4',
              'data-pressed:bg-transparent',
              PRESSED_ICON[slug]
            )}
          >
            <HouseIcon name={slug} strokeWidth={1.25} />
            <span className="text-muted-foreground sm:text-inherit">{title ?? slug}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {field.meta.isInvalid && <FieldError errors={field.errors} />}
    </FieldSet>
  )
}
