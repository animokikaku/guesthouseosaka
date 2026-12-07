import { db } from '@/db'
import { properties, rooms } from '@/db/schema'
import { toRoomAvailability, type RoomsByHouse } from '@/lib/rooms'
import { dateInJapan, isFresh } from '@/lib/rooms-sync/room'
import { HouseIdentifierValues, type HouseIdentifier } from '@/lib/types'
import { and, eq, inArray, ne } from 'drizzle-orm'

/**
 * Each house's shares.house property ID, whose listing the room sync reads
 * (see docs/rooms.md). Add a house here to sync it.
 */
export const PROPERTY_IDS: Record<HouseIdentifier, string> = {
  orange: '10336',
  apple: '10698',
  lemon: '10333'
}

/**
 * Every house's free and upcoming rooms (the site doesn't show occupied ones),
 * each null when they aren't known: never synced, last synced too long ago, or
 * D1 failed. Null hides the badge and the section rather than showing a wrong
 * "Fully booked".
 */
export async function getRoomsByHouse(
  houses: readonly HouseIdentifier[] = HouseIdentifierValues
): Promise<RoomsByHouse> {
  const propertyIds = houses.map((house) => PROPERTY_IDS[house])
  try {
    // One batch, so both tables are read as a sync's batch left them: never the
    // rooms from before it with the listing's date from after.
    const [synced, listed] = await db.batch([
      db
        .select({
          propertyId: properties.propertyId,
          checkedAt: properties.checkedAt
        })
        .from(properties)
        .where(inArray(properties.propertyId, propertyIds)),
      db
        .select({
          propertyId: rooms.propertyId,
          roomNumber: rooms.roomNumber,
          status: rooms.status,
          availableFrom: rooms.availableFrom,
          rent: rooms.rent,
          commonFee: rooms.commonFee
        })
        .from(rooms)
        .where(
          and(
            inArray(rooms.propertyId, propertyIds),
            eq(rooms.listed, 1),
            ne(rooms.status, 'occupied')
          )
        )
    ])
    const today = dateInJapan()
    const of = (house: HouseIdentifier) => {
      const property = synced.find((row) => row.propertyId === PROPERTY_IDS[house])
      if (!property || !isFresh(property.checkedAt)) return null
      const ofHouse = listed.filter((room) => room.propertyId === PROPERTY_IDS[house])
      return toRoomAvailability(ofHouse, today)
    }
    return { orange: of('orange'), apple: of('apple'), lemon: of('lemon') }
  } catch (error) {
    console.error('Failed to read room availability', error)
    return { orange: null, apple: null, lemon: null }
  }
}

/** A house's rooms (see `getRoomsByHouse`), reading only its own rows. */
export async function getRoomAvailability(house: HouseIdentifier) {
  return (await getRoomsByHouse([house]))[house]
}
