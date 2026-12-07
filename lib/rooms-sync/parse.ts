/**
 * Reads the room table of a shares.house listing's Japanese page. The English
 * page has the same table, but its dates are typed by hand in any format
 * (`Nov 11th 2026`, `2027may17`), where the Japanese ones are numeric.
 */
import { parse, type HTMLElement } from 'node-html-parser'
import { ROOM_NUMBER, type Room, type RoomStatus } from './room'

/** The page doesn't have the layout this parser expects; nothing in it can be trusted. */
export class ParseError extends Error {
  override name = 'ParseError'
}

/** A row as the page shows it, before `validateRooms` checks it. */
export type ParsedRoom = Omit<Room, 'status'> & { status: RoomStatus | null; statusText: string }

// Both languages, as `normalizeStatus` reads them: folded, lowercased and without whitespace.
// A Map, so a label such as `constructor` finds nothing an object inherits.
const STATUSES = new Map<string, RoomStatus>([
  ['空室', 'available'],
  ['空室予定', 'upcoming'],
  ['入居中', 'occupied'],
  ['available', 'available'],
  ['vacancy', 'available'],
  ['availablesoon', 'upcoming'],
  ['n/a', 'occupied']
])

// The columns read, and a word their headers contain once whitespace is removed
// (listings order `管理費` and `共益費` differently).
const COLUMNS = { status: 0, roomNumber: 1, area: 4, rent: 7, fees: 8 } as const
const HEADERS: [column: number, word: string][] = [
  [COLUMNS.status, '空室情報'],
  [COLUMNS.roomNumber, '部屋番号'],
  [COLUMNS.area, '広さ'],
  [COLUMNS.rent, '賃料'],
  [COLUMNS.fees, '共益費']
]

/** A cell as plain lines, split where the page breaks them and with full-width characters folded (`１９㎡` → `19m2`). */
function cellLines(cell: HTMLElement): string[] {
  return cell.structuredText
    .normalize('NFKC')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line !== '')
}

/** The element's children with the given tag; nested tables keep their own rows and cells. */
const childrenNamed = (element: HTMLElement, tagName: string) =>
  element.children.filter((child) => child.tagName === tagName)

/**
 * Maps a Japanese or English status label to the shared enum, or null for one it doesn't know.
 * Whitespace and line breaks inside a label don't count (`空室 予定`, `Available  Soon`).
 */
export function normalizeStatus(label: string): RoomStatus | null {
  return STATUSES.get(label.normalize('NFKC').replace(/\s/g, '').toLowerCase()) ?? null
}

/** `2026/11/27`, `2026-11-27`, `2026年11月27日` or `20261127` as `2026-11-27`; null for anything else or an impossible date. */
export function parseDate(text: string): string | null {
  const match =
    /^(\d{4})[/.\-年](\d{1,2})[/.\-月](\d{1,2})日?$/.exec(text) ??
    /^(\d{4})(\d{2})(\d{2})$/.exec(text)
  if (!match) return null
  const [year, month, day] = match.slice(1).map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  // An impossible date (`2026/02/30`) rolls over into another, and `Date.UTC` reads a year below 100 as 19xx.
  const exists =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return exists ? date.toISOString().slice(0, 10) : null
}

/** `¥56,000`, `[30,000]` or `30,000円` in yen; null for text such as `[実費]` (at cost). */
function parseYen(text = ''): number | null {
  const match = /^¥?\s*(\d[\d,]*)\s*円?$/.exec(text.replace(/^\[(.*)\]$/, '$1'))
  return match ? Number(match[1].replaceAll(',', '')) : null
}

function parseArea(text: string, unit: RegExp): number | null {
  const match = new RegExp(String.raw`(\d+(?:\.\d+)?)\s*(?:${unit.source})`).exec(text)
  return match ? Number(match[1]) : null
}

/** Every room in the listing's "all rooms" (全て) table, in page order; throws when the layout isn't the expected one. */
export function parseListing(html: string, propertyId: string): ParsedRoom[] {
  // The page repeats the vacant rooms in a second panel; only the first has them all.
  // A page cut off mid-table finds none: the parser drops a table left unclosed.
  const table = parse(html).querySelector('#room_vacancy1 table')
  if (!table) throw new ParseError('Room table not found')
  // Parsing adds no <tbody>, but a page that writes one keeps its rows there.
  const rows = [table, ...childrenNamed(table, 'TBODY')].flatMap((parent) =>
    childrenNamed(parent, 'TR')
  )

  const headers = rows
    .flatMap((row) => childrenNamed(row, 'TH'))
    .map((cell) => cellLines(cell).join('').replace(/\s/g, ''))
  for (const [column, word] of HEADERS) {
    if (!(headers.at(column) ?? '').includes(word)) {
      throw new ParseError(
        `Column ${column} is "${headers.at(column)}", expected one with "${word}"`
      )
    }
  }

  return rows
    .filter((row) => childrenNamed(row, 'TH').length === 0)
    .map((row) => {
      const cells = childrenNamed(row, 'TD').map(cellLines)
      if (cells.length <= COLUMNS.fees) {
        throw new ParseError(`Row has ${cells.length} cells, expected more than ${COLUMNS.fees}`)
      }
      // The status cell holds the label and, for upcoming rooms, the date under it. A label
      // broken over lines (`空室<br>予定`) is read whole: it's the most leading lines that name one.
      const statusLines = cells[COLUMNS.status]
      const labelLines = Math.max(
        1,
        ...statusLines.map((_, i) =>
          normalizeStatus(statusLines.slice(0, i + 1).join(' ')) === null ? 0 : i + 1
        )
      )
      const statusText = statusLines.slice(0, labelLines).join(' ')
      const dateText = statusLines.at(labelLines)
      const area = cells[COLUMNS.area].join(' ')
      const [rent, deposit] = cells[COLUMNS.rent]
      return {
        propertyId,
        roomNumber: cells[COLUMNS.roomNumber].join(' '),
        status: normalizeStatus(statusText),
        statusText,
        availableFrom: dateText === undefined ? null : parseDate(dateText),
        areaM2: parseArea(area, /m2|平米/),
        areaTatami: parseArea(area, /畳|帖/),
        rent: parseYen(rent),
        deposit: parseYen(deposit),
        commonFee: parseYen(cells[COLUMNS.fees][0])
      }
    })
}

const MAX_YEN = 1_000_000
type Amount = 'rent' | 'deposit' | 'commonFee' | 'areaM2' | 'areaTatami'
// Each number's plausible range, and how a problem names it.
const RANGES: [field: Amount, min: number, max: number, name: string][] = [
  ['rent', 1000, MAX_YEN, 'rent %'],
  ['deposit', 0, MAX_YEN, 'deposit %'],
  ['commonFee', 0, MAX_YEN, 'common fee %'],
  ['areaM2', 1, 200, 'area % m²'],
  ['areaTatami', 1, 100, 'area % 畳']
]

/** A row's problems, but its status's, given the room numbers listed before it. */
function problemsOf(room: Omit<Room, 'status'>, seen: Set<string>): string[] {
  const checks: [failed: boolean, problem: string][] = [
    [!ROOM_NUMBER.test(room.roomNumber), 'invalid room number'],
    [seen.has(room.roomNumber), 'listed twice'],
    ...RANGES.map(([field, min, max, name]): [boolean, string] => {
      const value = room[field]
      const inRange = value === null || (Number.isFinite(value) && value >= min && value <= max)
      return [!inRange, `${name.replace('%', String(value))} out of range`]
    })
  ]
  return checks.filter(([failed]) => failed).map(([, problem]) => problem)
}

/**
 * Checks a listing's rooms before they reach the database. Any problem rejects
 * the whole listing, so a layout change can't write half-read rooms.
 */
export function validateRooms(parsed: ParsedRoom[]): { rooms: Room[]; problems: string[] } {
  const problems = parsed.length === 0 ? ['No rooms found'] : []
  const rooms: Room[] = []
  const seen = new Set<string>()
  for (const { status, statusText, ...room } of parsed) {
    const found = problemsOf(room, seen)
    seen.add(room.roomNumber)
    if (status === null) found.push(`unknown status "${statusText}"`)
    else rooms.push({ ...room, status })
    problems.push(...found.map((problem) => `Room "${room.roomNumber}": ${problem}`))
  }
  return { rooms, problems }
}
