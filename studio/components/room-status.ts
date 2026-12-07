/**
 * What a house's row says in Site Settings' Room Availability field (see
 * `room-availability-input.tsx`).
 */
import type { HouseStatus, SyncResponse, SyncResult } from '@/lib/rooms-sync/api'
import { isFresh } from '@/lib/rooms-sync/room'

export function describeError(error: string) {
  // shares.house refuses requests that don't come from Japan.
  return error.includes('HTTP 403')
    ? `shares.house refused the request (${error}). It only answers from Japan; the hourly sync will try again.`
    : error
}

/** A row's dot: green or red, what it's labelled, and when that happened. */
export interface SyncDot {
  ok: boolean
  label: string
  at: Date | null
}

/** The sync this editor ran, once it's done. */
export type FinishedSync = SyncResponse & { finishedAt: Date }

/**
 * What a house's row says: its listed rooms (with what changed, or why it
 * failed, when this editor just synced), and its dot.
 */
export function describeHouse(
  status: HouseStatus,
  sync: FinishedSync | undefined
): { subtitle: string; dot: SyncDot } {
  const result = sync?.results.find(({ house }) => house === status.house)
  const syncedAt = status.syncedAt === null ? null : new Date(status.syncedAt)
  if (result?.ok === false && sync && !superseded(syncedAt, sync)) {
    return {
      subtitle: describeError(result.error),
      dot: { ok: false, label: 'Failed', at: sync.finishedAt }
    }
  }
  if (syncedAt === null) {
    return { subtitle: 'Not synced yet', dot: { ok: false, label: 'Never synced', at: null } }
  }
  const fresh = isFresh(status.syncedAt)
  return {
    subtitle: `${status.rooms} ${status.rooms === 1 ? 'room' : 'rooms'}${changes(result)}`,
    dot: { ok: fresh, label: fresh ? 'Synced' : 'Out of date, hidden on the site', at: syncedAt }
  }
}

function changes(result: SyncResult | undefined) {
  if (result?.ok !== true) return ''
  return result.changed === 0 ? ', no changes' : `, ${result.changed} changed`
}

/** A failure that a later sync (the schedule's) superseded no longer applies. */
const superseded = (syncedAt: Date | null, sync: FinishedSync) =>
  syncedAt !== null && syncedAt > sync.finishedAt
