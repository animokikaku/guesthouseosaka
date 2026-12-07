/**
 * The `lucide-icon` type: an icon's name in `iconMap`, picked by searching.
 * A field limits the choice with `options.allowedIcons`.
 */
import { iconMap } from '@/lib/icons'
import type { IconComponent } from '@/lib/icons/brand'
import { EllipsisHorizontalIcon } from '@sanity/icons/EllipsisHorizontal'
import { SyncIcon } from '@sanity/icons/Sync'
import { TrashIcon } from '@sanity/icons/Trash'
import { Button, Card, Flex, Text } from '@sanity/ui'
import { Autocomplete } from '@sanity/ui/autocomplete'
import { Menu, MenuItem } from '@sanity/ui/menu'
import { Popover } from '@sanity/ui/popover'
import { useId, useState, type MouseEvent } from 'react'
import { defineType, set, unset, type FormPatch, type StringInputProps } from 'sanity'

interface IconOption {
  value: string
  icon: IconComponent
  tags: string[]
}

const OPTIONS: IconOption[] = Object.entries(iconMap).map(([value, icon]) => ({
  value,
  icon,
  tags: [value, ...value.split('-')]
}))

function allowedOptions(options: StringInputProps['schemaType']['options']) {
  const allowed: unknown =
    options !== undefined && 'allowedIcons' in options ? options.allowedIcons : undefined
  return Array.isArray(allowed) ? OPTIONS.filter(({ value }) => allowed.includes(value)) : OPTIONS
}

const LABELS = { option: { gap: 3, size: '1.5em' }, chosen: { gap: 2, size: '1.25rem' } } as const

function IconLabel({ option, variant }: { option: IconOption; variant: keyof typeof LABELS }) {
  const { gap, size } = LABELS[variant]
  return (
    <Flex align="center" gap={gap}>
      <option.icon aria-hidden width={size} height={size} />
      <Text size={1} weight="medium">
        {option.value}
      </Text>
    </Flex>
  )
}

/** The chosen icon (or its name, when `iconMap` no longer has it), with a menu to clear or replace it. */
function ChosenIcon(props: {
  value: string
  option: IconOption | undefined
  readOnly: boolean
  onClear: () => void
  onReplace: () => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const run = (action: () => void) => (event: MouseEvent) => {
    event.stopPropagation()
    setMenuOpen(false)
    action()
  }
  const menu = (
    <Menu>
      <MenuItem icon={TrashIcon} text="Clear" tone="critical" onClick={run(props.onClear)} />
      <MenuItem icon={SyncIcon} text="Replace" onClick={run(props.onReplace)} />
    </Menu>
  )
  return (
    <Card
      border
      padding={1}
      radius={2}
      tone={props.option ? 'default' : 'caution'}
      onClick={props.readOnly ? undefined : props.onReplace}
    >
      <Flex align="center" justify="space-between">
        <Flex padding={2}>
          {props.option ? (
            <IconLabel option={props.option} variant="chosen" />
          ) : (
            <Text size={1} weight="medium">
              {props.value} — not found
            </Text>
          )}
        </Flex>
        {!props.readOnly && (
          <Popover constrainSize content={menu} open={menuOpen} portal>
            <Button
              aria-label="Icon actions"
              icon={EllipsisHorizontalIcon}
              mode="bleed"
              padding={2}
              title="Icon actions"
              onClick={run(() => setMenuOpen(!menuOpen))}
            />
          </Popover>
        )}
      </Flex>
    </Card>
  )
}

function LucideIconInput({ schemaType, value = '', readOnly = false, onChange }: StringInputProps) {
  const id = useId()
  const [replacing, setReplacing] = useState(false)
  const options = allowedOptions(schemaType.options)
  const chosen = options.find((option) => option.value === value)
  const change = (patch: FormPatch) => {
    onChange(patch)
    setReplacing(false)
  }

  if (value !== '' && !replacing) {
    return (
      <ChosenIcon
        value={value}
        option={chosen}
        readOnly={readOnly}
        onClear={() => change(unset())}
        onReplace={() => setReplacing(true)}
      />
    )
  }
  return (
    <Autocomplete<IconOption>
      id={id}
      disabled={readOnly}
      filterOption={(query, option) =>
        option.tags.some((tag) => tag.includes(query.trim().toLowerCase()))
      }
      openButton
      options={options}
      placeholder={replacing ? 'Replace icon…' : 'Search for an icon…'}
      renderOption={(option) => (
        <Card as="button" padding={2} radius={2} tone="inherit" type="button">
          <IconLabel option={option} variant="option" />
        </Card>
      )}
      value={replacing ? chosen?.value : undefined}
      onBlur={() => setReplacing(false)}
      onChange={(name) => change(set(name))}
    />
  )
}

export const lucideIcon = defineType({
  name: 'lucide-icon',
  type: 'string',
  components: { input: LucideIconInput }
})
