/**
 * Site Settings' Room Availability field: headed as the Studio heads other
 * fields, with its "…" menu (see `room-availability-actions.ts`) to show or
 * hide the rooms and sync them now. A card lists each house's sync status,
 * on or off (see docs/rooms.md).
 */
import { SANITY_API_VERSION } from '@/lib/config'
import type { HouseStatus } from '@/lib/rooms-sync/api'
import { DotIcon } from '@sanity/icons/Dot'
import { HomeIcon } from '@sanity/icons/Home'
import { Box, Card, Flex, Stack, Text } from '@sanity/ui'
import { Tooltip } from '@sanity/ui/tooltip'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useIntentLink } from 'sanity/router'
import { DefaultPreview, useClient, type BooleanInputProps } from 'sanity'
import { useRelativeTime } from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver'
import {
  FormField,
  PreviewCard,
  useFieldActions
} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'
import { describeError, describeHouse, type FinishedSync } from './room-status'
import { loadStatuses, useRoomSync, type SyncState } from './room-sync'

/** Each house's document ID, English title and hero image (a thumbnail URL). */
interface HousePreview {
  _id: string
  title: string | null
  image: string | null
}

const housesQuery = `*[_type == "house"]{
  _id,
  slug,
  "title": coalesce(title[language == "en"][0].value, title[0].value),
  "image": image.asset->url + "?w=66&h=66&fit=crop&auto=format"
}`

interface Houses {
  /** From the site; undefined when it can't say. */
  statuses: HouseStatus[] | undefined
  /** By house ID (`orange`…), from the dataset; undefined when it fails, and the rows show the IDs. */
  previews: Record<string, HousePreview> | undefined
}

/**
 * The houses, loaded again once a sync this editor started finishes, and when
 * the editor comes back to the tab, as the hourly sync may have run since.
 * The titles and images rarely change: they load once, the statuses each time.
 */
function useHouses(syncedAt: Date | undefined) {
  const client = useClient({ apiVersion: SANITY_API_VERSION })
  const [houses, setHouses] = useState<Houses>()
  // Only the latest load sets the houses: an older one may finish after it.
  const latest = useRef(0)
  const load = useEffectEvent(() => {
    const id = ++latest.current
    const previews =
      houses?.previews ??
      client
        .withConfig({ perspective: 'published' })
        .fetch<Array<HousePreview & { slug: string }>>(housesQuery)
        .then((rows) => Object.fromEntries(rows.map(({ slug, ...preview }) => [slug, preview])))
        .catch(() => undefined)
    void Promise.all([loadStatuses(), previews]).then(([statuses, loaded]) => {
      if (id === latest.current) setHouses({ statuses, previews: loaded })
    })
  })
  useEffect(() => {
    load()
    const onVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])
  useEffect(() => {
    if (syncedAt) load()
  }, [syncedAt])
  return houses
}

/** Renders again every minute, so a dot turns red when its sync gets too old while the Studio is open. */
function useMinuteTick() {
  const [, setTick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setTick((tick) => tick + 1), 60_000)
    return () => clearInterval(timer)
  }, [])
}

const houseName = (house: string) => house.charAt(0).toUpperCase() + house.slice(1)

/**
 * A green or red dot, drawn as the Studio draws a document's state: its dot
 * icon at small text size. `label` names it for screen readers; without, it's
 * hidden from them.
 */
function StatusDot({ ok, label }: { ok: boolean; label?: string }) {
  const color = ok ? 'positive' : 'critical'
  return (
    <Text size={1}>
      <DotIcon
        role={label === undefined ? undefined : 'img'}
        aria-label={label}
        aria-hidden={label === undefined ? true : undefined}
        style={{ color: `var(--card-badge-${color}-dot-color)` }}
      />
    </Text>
  )
}

/** "5 minutes ago", "2 hours ago", "yesterday"…, as the Studio words it, current while it shows. */
function TimeAgo({ at }: { at: Date }) {
  const ago = useRelativeTime(at, { useTemporalPhrase: true })
  return <span style={{ color: 'var(--card-muted-fg-color)' }}>{ago}</span>
}

/**
 * A house's row, as the Studio lists documents: image, title, subtitle and
 * state (a dot, and on hover, the state and when), opening the house when
 * clicked (once its document is known).
 */
function HouseRow(props: { status: HouseStatus; preview?: HousePreview; sync?: FinishedSync }) {
  const { status, preview } = props
  const { href, onClick } = useIntentLink({
    intent: 'edit',
    params: { id: preview?._id ?? '', type: 'house' }
  })
  const { subtitle, dot } = describeHouse(status, props.sync)
  const state = (
    // The Studio's own tooltip spacing: the card's and the content's, 4px each.
    <Tooltip
      portal
      padding={1}
      placement="left"
      content={
        <Flex align="center" gap={2} padding={1}>
          <StatusDot ok={dot.ok} />
          <Text size={1}>
            {dot.label}
            {dot.at && (
              <>
                {' - '}
                <TimeAgo at={dot.at} />
              </>
            )}
          </Text>
        </Flex>
      }
    >
      <Flex>
        <StatusDot ok={dot.ok} label={dot.label} />
      </Flex>
    </Tooltip>
  )
  const row = (
    <DefaultPreview
      title={preview?.title ?? houseName(status.house)}
      subtitle={subtitle}
      // The house documents' icon when there's no image, as the Studio does.
      media={typeof preview?.image === 'string' ? <img src={preview.image} alt="" /> : <HomeIcon />}
      status={state}
    />
  )
  if (!preview) return row
  return (
    // No padding of its own: the preview has it, as in the Studio's lists.
    <PreviewCard __unstable_focusRing as="a" href={href} onClick={onClick} radius={2}>
      {row}
    </PreviewCard>
  )
}

/** What went wrong in the sync this editor ran; without the statuses, the failed houses too. */
function syncErrors(sync: SyncState, statusesShown: boolean) {
  const failed = sync.status === 'done' && !statusesShown ? sync.results : []
  return [
    ...failed.flatMap((result) =>
      result.ok ? [] : [`${houseName(result.house)}: ${describeError(result.error)}`]
    ),
    ...(sync.status === 'error' ? [sync.message] : [])
  ]
}

function SyncErrors({ errors, borderTop }: { errors: string[]; borderTop: boolean }) {
  if (errors.length === 0) return null
  return (
    <Card borderTop={borderTop} padding={3} tone="critical">
      <Stack gap={3}>
        {errors.map((error) => (
          <Text key={error} size={1}>
            {error}
          </Text>
        ))}
      </Stack>
    </Card>
  )
}

/** Each house's sync status, and what went wrong, if anything. */
function SyncCard({ focused, houses }: { focused: boolean; houses: Houses | undefined }) {
  const sync = useRoomSync()
  const done = sync.status === 'done' ? sync : undefined
  const statuses = houses?.statuses
  const errors = syncErrors(sync, statuses !== undefined)
  const purgeFailed = done?.purge === 'failed'
  if (!statuses && errors.length === 0 && !purgeFailed) return null
  return (
    <Card
      border
      radius={2}
      // The field has focus: the card shows the focus ring, as an array's
      // does. An outline paints over the sections' backgrounds.
      style={
        focused
          ? { outline: '1px solid var(--card-focus-ring-color)', outlineOffset: -1 }
          : undefined
      }
    >
      {statuses && (
        <Stack gap={1} padding={1}>
          {statuses.map((status) => (
            <HouseRow
              key={status.house}
              status={status}
              preview={houses.previews?.[status.house]}
              sync={done}
            />
          ))}
        </Stack>
      )}
      <SyncErrors errors={errors} borderTop={statuses !== undefined} />
      {purgeFailed && (
        <Card borderTop padding={3} tone="caution">
          <Text size={1}>The house pages couldn’t be refreshed; the next sync will try again.</Text>
        </Card>
      )}
    </Card>
  )
}

export function RoomAvailabilityInput(props: BooleanInputProps) {
  const { ref, onFocus, onBlur } = props.elementProps
  const sync = useRoomSync()
  const houses = useHouses(sync.status === 'done' ? sync.finishedAt : undefined)
  useMinuteTick()
  const field = useFieldActions()
  return (
    // The Studio's own header, with presence, comments and the "…" menu.
    <FormField
      __unstable_headerActions={field.actions}
      __unstable_presence={props.presence}
      __internal_comments={field.__internal_comments}
      __internal_slot={field.__internal_slot}
      inputId={props.id}
      path={props.path}
      title={props.schemaType.title}
      description={props.schemaType.description}
      validation={props.validation}
    >
      {/*
       * What the Studio focuses, as when Presentation opens this field: there's
       * no switch, only the menu's actions.
       */}
      <Box
        ref={ref}
        id={props.id}
        tabIndex={-1}
        onFocus={onFocus}
        onBlur={onBlur}
        style={{ outline: 'none' }}
      >
        <SyncCard focused={field.focused === true} houses={houses} />
      </Box>
    </FormField>
  )
}
