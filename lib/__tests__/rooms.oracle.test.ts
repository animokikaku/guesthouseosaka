// @vitest-environment node

/*
 * This oracle owns how a shares.house listing page becomes the rooms the site
 * shows: the statuses, dates and amounts that `parseListing` reads from the
 * page, the pages it refuses, the listing that `validateRooms` keeps or
 * rejects, and how `toRoomAvailability`, `hasRooms`, the room keys and the
 * move-in form's options present those rooms. It owns `lib/rooms-sync/parse.ts`
 * and `lib/rooms.ts`'s `toRoomAvailability`, `hasRooms`, `roomKey`,
 * `parseRoomKey` and `toRoomOptions`.
 *
 * ```ts
 * parseListing(page).map((r) => r.status)  // → each row's label as a status: 空室 予定 is upcoming
 * parseListing(page).map((r) => r.availableFrom) // → '2026-12-20' under 空室<br>予定<br>2026/12/20
 * parseListing(page).map((r) => r.rent)    // → 56000 for ￥56,000, null for [実費]
 * parseListing(pageWithoutItsTable)        // → throws ParseError
 * validateRooms(parseListing(page))        // → problems when any row is bad or none is listed, else every row
 * toRoomAvailability(rooms, today)         // → available by number, upcoming by date; price rent + fee
 * toRoomOptions(rooms, ['lemon', 'orange']) // → lemon's rooms free now, then later, then orange's
 * parseRoomKey('orange-2-08')              // → { house: 'orange', roomNumber: '2-08' }; null for orange-#
 * ```
 *
 * Staff type the status cell by hand. Why does `空室<br>予定<br>2026/12/20`
 * become an upcoming room from 2026-12-20, when the cell's first line, 空室,
 * is itself a label (available)? Because a label is read whole, across the
 * lines and spaces it was typed with, before the date under it is read.
 *
 * Three parts carry the promise. The row as intended is what staff meant to
 * say about a room: its label, date, amounts, area and number. The spelling is
 * how the page writes it: label case and width, whitespace and <br> inside the
 * label, date and yen formats, wrappers, an optional <tbody> and the second
 * panel that repeats the vacant rooms. The split is how a set of rooms and a
 * day divide into rooms free now and rooms free later.
 *
 * The laws, each a property below: (status) every known label, Japanese
 * 空室/空室予定/入居中 or English available/vacancy/available soon/n/a, in
 * any width or case, with any whitespace or line breaks inside it, gives its
 * status. (date) a real day written YYYY/M/D, YYYY-M-D, YYYY年M月D日 or
 * YYYYMMDD under an upcoming label is its availableFrom; an impossible day or
 * other text is null. (amounts) digits in comma groups, with ¥/￥, 円 or
 * brackets, are that many yen; other text is null. (whole listing) any bad row
 * (unknown status, a room number outside /^[\dA-Za-z-]{1,10}$/, a room listed
 * twice, an amount or area out of range) gives problems; otherwise every row is
 * kept as intended, in page order. (malformed page) a page with no room table,
 * a header that doesn't name a read column, or a row short of nine cells
 * throws ParseError. (empty listing) a table with no rooms is rejected, "No
 * rooms found": zero rows means the layout changed. (split and price) each
 * non-occupied room appears once, free now exactly when available or dated on
 * or before today, priced rent + commonFee or null. (order) available by room
 * number as a number, upcoming by date then number, undated last. (today) the
 * day passed is the day returned. (fully booked) hasRooms exactly when a room
 * is free now or later. (move-in options) each chosen house in order, its rooms
 * free now then later, keyed `house-number` with its house's day; none where
 * rooms are null. (room key round trip), and (no throw): parseRoomKey gives
 * null unless the room number is valid. A broken law shows on the site as a
 * room with the wrong badge or date, a house that loses its rooms for a day, or
 * a move-in form that drops or invents the room a visitor chose.
 *
 * How the oracle knows: the model reads only the row as intended (never the
 * HTML) and states each law as a formula over it. The histories render that
 * row in every spelling the laws allow, unknown labels among them the names
 * every object inherits (`Constructor`, `__pro<br>to__`), and break the page's shape for
 * (malformed page); constructed histories put each edge (a label broken over
 * lines, an impossible day, an amount at its bound, a row one cell short) in
 * every campaign. The driver calls `parseListing` and `validateRooms` on the
 * rendered page and records the rows, the problems or the error; the checks
 * compare them per law.
 *
 * Limits: years before 0100, ungrouped or wrongly grouped digits, English
 * labels with whitespace added or removed inside a word, availableFrom under a
 * label that is not upcoming, the order of room numbers equal as numbers ('1'
 * and '01') or holding letters, pages with several shape defects at once, and
 * the storage side (sync.server.ts). The other date spellings `parseDate`
 * accepts (2026.11.27, 2026年11月27) stay out of the histories: either answer
 * is allowed (`DATE_SPELLINGS_DECISION`).
 */
import { differs, oracleProperty, pass, violation, type Observation } from '@tanstack/oracles'
import * as fc from 'fast-check'
import type { Room, RoomStatus } from '@/lib/rooms-sync/room'
import { ParseError, parseListing, validateRooms, type ParsedRoom } from '@/lib/rooms-sync/parse'
import {
  hasRooms,
  parseRoomKey,
  roomKey,
  toRoomAvailability,
  toRoomOptions,
  type ListedRoom,
  type RoomAvailability,
  type RoomOption,
  type RoomsByHouse
} from '@/lib/rooms'
import type { HouseIdentifier } from '@/lib/types'

const AUTHORITY_DECISION =
  'Decision by melkir (GitHub melkir), 2026-12-05: a label broken over lines (`空室<br>予定<br>2026/12/20`) is read as the whole label (upcoming from 2026-12-20), and whitespace inside Japanese labels is folded away (`空室 予定`, `空室　予定` are upcoming).'
const ROOM_KEY_DECISION =
  "Decision by melkir (GitHub melkir), 2026-12-06: a room key's room number must match /^[\\dA-Za-z-]{1,10}$/; otherwise parseRoomKey gives null."
const DATE_SPELLINGS_DECISION =
  'Decision by melkir (GitHub melkir), 2026-12-06: the date spellings parseDate also accepts beyond the four documented ones (2026.11.27, 2026年11月27) may be kept or dropped; neither is a bug.'

// ---------------------------------------------------------------------------
// The row as intended, and its spelling
// ---------------------------------------------------------------------------

// Labels named after a property every object inherits, so a lookup that reads
// inherited properties finds one for them. They name no status. Two have
// whitespace inside a word, which the reading folds away like any other.
const PROTOTYPE_LABELS = [
  'constructor',
  '__proto__',
  'toString',
  'toLocaleString',
  'valueOf',
  'hasOwnProperty',
  'isPrototypeOf',
  'propertyIsEnumerable',
  '__defineGetter__',
  '__defineSetter__',
  '__lookupGetter__',
  '__lookupSetter__',
  'con structor',
  '__pro to__'
] as const

// The laws' own list of labels (docs/rooms.md, Statuses), and labels that name
// no status. An unknown label is one that no reading of the law makes known:
// 'availablesoon' or 'avail able' are left out (see limits). The model reads
// this table by own property only, so '__proto__' is a computed key.
const LABELS = {
  空室: 'available',
  空室予定: 'upcoming',
  入居中: 'occupied',
  available: 'available',
  vacancy: 'available',
  'available soon': 'upcoming',
  'n/a': 'occupied',
  '': 'unknown',
  募集停止: 'unknown',
  満室: 'unknown',
  予定: 'unknown',
  reserved: 'unknown',
  soon: 'unknown',
  constructor: 'unknown',
  ['__proto__']: 'unknown',
  toString: 'unknown',
  toLocaleString: 'unknown',
  valueOf: 'unknown',
  hasOwnProperty: 'unknown',
  isPrototypeOf: 'unknown',
  propertyIsEnumerable: 'unknown',
  __defineGetter__: 'unknown',
  __defineSetter__: 'unknown',
  __lookupGetter__: 'unknown',
  __lookupSetter__: 'unknown',
  'con structor': 'unknown',
  '__pro to__': 'unknown'
} as const satisfies Record<string, RoomStatus | 'unknown'>
type Label = keyof typeof LABELS
const KNOWN_LABELS = [
  '空室',
  '空室予定',
  '入居中',
  'available',
  'vacancy',
  'available soon',
  'n/a'
] as const
const UNKNOWN_LABELS = [
  '',
  '募集停止',
  '満室',
  '予定',
  'reserved',
  'soon',
  ...PROTOTYPE_LABELS
] as const
// English labels, and the property names above, are spelled word by word.
const isEnglishLabel = (label: Label) => /^[A-Za-z_ /]*$/.test(label)

// What may sit between two characters of a Japanese label, or between the
// words of 'available soon' (every one but the first). Raw newlines and <br>
// break the cell into lines; the rest is whitespace on one line.
const SEPARATORS = [
  '',
  ' ',
  '  ',
  '　',
  '\t',
  '&nbsp;',
  '\n',
  '<br>',
  '<br />',
  ' <br>\n '
] as const
const LINE_BREAKS: ReadonlySet<string> = new Set(['\n', '<br>', '<br />', ' <br>\n '])
const PADDING = ['', ' ', '\n\t\t\t', '　'] as const

const DATE_FORMATS = ['slash', 'dash', 'kanji', 'compact'] as const
// Text under an upcoming label that is no date. None of it, joined to a label,
// makes another label.
const DATE_TEXTS = [
  '11月上旬',
  'Nov 11th 2026',
  '未定',
  '2026/11',
  '2027517',
  '2026 11 27',
  '2026/11/27頃',
  '即入居可'
] as const

const YEN_PREFIXES = ['', '¥', '￥', '&yen;', '&#xFFE5;'] as const
const YEN_SUFFIXES = ['', '円'] as const
const AMOUNT_TEXTS = ['実費', '[実費]', '応相談', '-', 'なし', ''] as const
const AREA_UNITS = ['m²', '㎡', 'm2', '平米', '畳', '帖'] as const
const AREA_TEXTS = ['', '-', '不明'] as const
const ROOM_CHARS = '0123456789ABCabz-'.split('')
const ROOM_DEFECTS = ['none', 'empty', 'long', 'hash', 'kanji', 'space'] as const

interface AmountSpec {
  kind: 'yen' | 'text'
  value: number
  prefix: (typeof YEN_PREFIXES)[number]
  suffix: (typeof YEN_SUFFIXES)[number]
  brackets: boolean
  text: (typeof AMOUNT_TEXTS)[number]
}

interface RowSpec {
  label: Label
  /** Separators between the label's characters (Japanese) or words (English), as SEPARATORS indexes. */
  seps: readonly [number, number, number]
  /** 0 lower, 1 upper, 2 title, 3 alternating: English labels only. */
  caseMode: number
  wide: boolean
  pad: number
  layout: number
  dateKind: 'none' | 'day' | 'text'
  year: number
  month: number
  day: number
  dateFormat: (typeof DATE_FORMATS)[number]
  padMonth: boolean
  padDay: boolean
  dateWide: boolean
  dateText: (typeof DATE_TEXTS)[number]
  rent: AmountSpec
  /** A missing deposit leaves the rent cell's second line out. */
  deposit: AmountSpec | null
  fee: AmountSpec
  areaKind: 'value' | 'text'
  /** The area in tenths, so 75 with 畳 is `7.5畳`. */
  areaTenths: number
  areaUnit: (typeof AREA_UNITS)[number]
  areaText: (typeof AREA_TEXTS)[number]
  room: string
  roomDefect: (typeof ROOM_DEFECTS)[number]
  /** The index of an earlier row whose room number this one repeats, or -1. */
  dupOf: number
}

interface ListingHistory {
  propertyId: number
  tbody: boolean
  secondPanel: boolean
  rows: readonly RowSpec[]
}

const weighted = <T>(common: fc.Arbitrary<T>, rare: fc.Arbitrary<T>, ratio = 8) =>
  fc.oneof({ arbitrary: common, weight: ratio }, { arbitrary: rare, weight: 1 })

// Most amounts are plausible; the rest reach both sides of every range bound.
const amountValue = weighted(
  fc.integer({ min: 1_000, max: 200_000 }),
  fc.oneof(
    fc.integer({ min: 0, max: 999 }),
    fc.integer({ min: 1_000_001, max: 2_147_483_647 }),
    fc.constantFrom(0, 999, 1_000, 1_000_000, 1_000_001)
  ),
  6
)
const amount = (texts: readonly (typeof AMOUNT_TEXTS)[number][]): fc.Arbitrary<AmountSpec> =>
  fc.record({
    kind: weighted(fc.constant('yen' as const), fc.constant('text' as const), 5),
    value: amountValue,
    prefix: fc.constantFrom(...YEN_PREFIXES),
    suffix: fc.constantFrom(...YEN_SUFFIXES),
    brackets: fc.boolean(),
    text: fc.constantFrom(...texts)
  })
// An empty rent cell would move the deposit up into the rent's line.
const RENT_TEXTS = AMOUNT_TEXTS.filter((text) => text !== '')

const rowSpec: fc.Arbitrary<RowSpec> = fc.record({
  label: weighted(fc.constantFrom(...KNOWN_LABELS), fc.constantFrom(...UNKNOWN_LABELS), 10),
  seps: fc.tuple(
    fc.nat({ max: SEPARATORS.length - 1 }),
    fc.nat({ max: SEPARATORS.length - 1 }),
    fc.nat({ max: SEPARATORS.length - 1 })
  ),
  caseMode: fc.nat({ max: 3 }),
  wide: fc.boolean(),
  pad: fc.nat({ max: PADDING.length - 1 }),
  layout: fc.nat({ max: 3 }),
  dateKind: fc.constantFrom('none', 'day', 'text'),
  year: weighted(fc.integer({ min: 2024, max: 2030 }), fc.integer({ min: 100, max: 9999 }), 3),
  month: weighted(fc.integer({ min: 1, max: 12 }), fc.constantFrom(0, 13), 6),
  day: fc.integer({ min: 0, max: 31 }),
  dateFormat: fc.constantFrom(...DATE_FORMATS),
  padMonth: fc.boolean(),
  padDay: fc.boolean(),
  dateWide: fc.boolean(),
  dateText: fc.constantFrom(...DATE_TEXTS),
  rent: amount(RENT_TEXTS),
  deposit: fc.option(amount(AMOUNT_TEXTS), { nil: null }),
  fee: amount(AMOUNT_TEXTS),
  areaKind: weighted(fc.constant('value' as const), fc.constant('text' as const), 5),
  areaTenths: weighted(fc.integer({ min: 50, max: 400 }), fc.integer({ min: 0, max: 3000 }), 6),
  areaUnit: fc.constantFrom(...AREA_UNITS),
  areaText: fc.constantFrom(...AREA_TEXTS),
  room: fc.string({
    unit: fc.constantFrom(...ROOM_CHARS),
    minLength: 1,
    maxLength: 10
  }),
  roomDefect: weighted(fc.constant('none' as const), fc.constantFrom(...ROOM_DEFECTS), 12),
  dupOf: weighted(fc.constant(-1), fc.nat({ max: 5 }), 10)
})

const listingHistory: fc.Arbitrary<ListingHistory> = fc.record({
  propertyId: fc.integer({ min: 1, max: 99_999 }),
  tbody: fc.boolean(),
  secondPanel: fc.boolean(),
  rows: fc.array(rowSpec, { minLength: 1, maxLength: 6 })
})

// --- Spelling: how the page writes a row (resolve only; the model never reads it)

const toWide = (text: string) =>
  text.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0)).replace(/ /g, '　')

function spellCase(word: string, mode: number) {
  if (mode === 1) return word.toUpperCase()
  if (mode === 2) return word.charAt(0).toUpperCase() + word.slice(1)
  if (mode === 3) return Array.from(word, (c, i) => (i % 2 ? c.toUpperCase() : c)).join('')
  return word
}

function spellLabel(row: RowSpec): string {
  if (!isEnglishLabel(row.label)) {
    const chars = Array.from(row.label)
    return chars.map((c, i) => (i === 0 ? c : SEPARATORS[row.seps[i - 1]] + c)).join('')
  }
  const words = row.label.split(' ').map((word) => {
    const cased = spellCase(word, row.caseMode)
    return row.wide ? toWide(cased) : cased
  })
  // 'available soon' needs whitespace between its words: never the empty separator.
  const between = SEPARATORS[1 + (row.seps[0] % (SEPARATORS.length - 1))]
  return words.join(between)
}

const pad2 = (n: number) => String(n).padStart(2, '0')

function spellDate(row: RowSpec): string | undefined {
  if (row.dateKind === 'none') return undefined
  if (row.dateKind === 'text') return row.dateText
  const y = String(row.year).padStart(4, '0')
  const m = row.padMonth ? pad2(row.month) : String(row.month)
  const d = row.padDay ? pad2(row.day) : String(row.day)
  const text = {
    slash: `${y}/${m}/${d}`,
    dash: `${y}-${m}-${d}`,
    kanji: `${y}年${m}月${d}日`,
    compact: `${y}${pad2(row.month)}${pad2(row.day)}`
  }[row.dateFormat]
  return row.dateWide ? toWide(text) : text
}

// The label and the date under it always sit on separate lines.
function statusCell(label: string, date: string | undefined, layout: number) {
  if (layout === 0)
    return `<p class="vacancy">${label}</p>${date === undefined ? '' : `\n\t\t\t<span>${date}</span>`}`
  if (layout === 1) return date === undefined ? label : `${label}<br>${date}`
  if (layout === 2) return `<p>${label}</p>${date ?? ''}`
  return `<div>${label}</div>${date === undefined ? '' : `<div>${date}</div>`}`
}

const grouped = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

function spellAmount(spec: AmountSpec) {
  if (spec.kind === 'text') return spec.text
  const text = `${spec.prefix}${grouped(spec.value)}${spec.suffix}`
  return spec.brackets ? `[${text}]` : text
}

function spellArea(row: RowSpec) {
  if (row.areaKind === 'text') return row.areaText
  const whole = Math.trunc(row.areaTenths / 10)
  const tenth = row.areaTenths % 10
  return `${whole}${tenth ? `.${tenth}` : ''}${row.areaUnit}`
}

/** The room number as written: the intended one, made invalid by its defect, or an earlier row's. */
function roomNumbers(rows: readonly RowSpec[]): string[] {
  const numbers: string[] = []
  rows.forEach((row, i) => {
    if (row.dupOf >= 0 && row.dupOf < i) {
      numbers.push(numbers[row.dupOf])
      return
    }
    numbers.push(
      {
        none: row.room,
        empty: '',
        long: row.room.padEnd(11, '9'),
        hash: `${row.room}#`,
        kanji: `${row.room}号`,
        space: `${row.room} 1`
      }[row.roomDefect]
    )
  })
  return numbers
}

// The table's header cells; `parseListing` checks columns 0, 1, 4, 7 and 8.
const HEADER_CELLS = [
  '<th class="em4">空室<br>情報</th>',
  '<th class="em4">部屋<br>番号</th>',
  '<th class="em4">部屋<br>タイプ</th>',
  '<th class="em4">写真</th>',
  '<th class="em4">広さ</th>',
  '<th class="em4">条件</th>',
  '<th class="em4">様式</th>',
  '<th>賃料/月<br>[保証金]</th>',
  '<th>管理費共益費/月<br>光熱費/月</th>',
  '<th class="wide">備考<br>部屋設備</th>',
  '<th class="wide">お問い合わせ</th>'
]
const headerRow = (cells: readonly string[]) => `<tr>\n  ${cells.join('\n  ')}\n</tr>`
const HEADER = headerRow(HEADER_CELLS)

function rowCells(row: RowSpec, roomNumber: string) {
  const padding = PADDING[row.pad]
  const status = statusCell(`${padding}${spellLabel(row)}${padding}`, spellDate(row), row.layout)
  const rent = spellAmount(row.rent) + (row.deposit ? `<br />${spellAmount(row.deposit)}` : '')
  return [
    `<td>${status}</td>`,
    `<td>${roomNumber}</td>`,
    '<td class="rmtype_private">個室</td>',
    '<td class="room_photo"></td>',
    `<td>${spellArea(row)}</td>`,
    '<td></td>',
    '<td>洋室</td>',
    `<td>${rent}</td>`,
    `<td>${spellAmount(row.fee)}<br />[実費]</td>`,
    '<td><hr />エアコン</td>',
    '<td></td>'
  ]
}
const rowOf = (cells: readonly string[]) => `<tr class="vacancy">${cells.join('\n  ')}\n</tr>`
const renderRow = (row: RowSpec, roomNumber: string) => rowOf(rowCells(row, roomNumber))

function renderPage(history: ListingHistory, numbers: string[]) {
  const rows = history.rows.map((row, i) => renderRow(row, numbers[i])).join('\n')
  const body = history.tbody ? `<tbody>${HEADER}${rows}</tbody>` : `${HEADER}${rows}`
  // The second panel repeats the vacant rooms; only the first table has them all.
  const vacant = history.rows
    .map((row, i) => (LABELS[row.label] === 'occupied' ? '' : renderRow(row, `${numbers[i]}0`)))
    .join('\n')
  const second = history.secondPanel
    ? `<div id="room_vacancy2" class="panel"><div class="room_situation"><table>${HEADER}${vacant}</table></div></div>`
    : ''
  return `<html><body><ul class="room_tab"><li><a href="#room_vacancy1">全て</a></li></ul>
<div id="room_vacancy1" class="panel"><div class="room_situation"><table>${body}</table></div></div>
${second}</body></html>`
}

interface ListingPlan {
  propertyId: string
  rows: readonly RowSpec[]
  /** The room number each row's cell holds, a duplicate's included. */
  roomNumbers: string[]
  html: string
}

const resolveListing = (history: ListingHistory): ListingPlan => {
  const numbers = roomNumbers(history.rows)
  return {
    propertyId: String(history.propertyId),
    rows: history.rows,
    roomNumbers: numbers,
    html: renderPage(history, numbers)
  }
}

// ---------------------------------------------------------------------------
// The model: expected rows from the row as intended
// ---------------------------------------------------------------------------

// Gregorian leap years (docs/rooms.md, dates as YYYY-MM-DD).
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
const daysIn = (y: number, m: number) =>
  m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31

/** (date) The real day the row writes, as YYYY-MM-DD, or null for an impossible day or other text. */
function intendedDate(row: RowSpec): string | null {
  if (row.dateKind !== 'day') return null
  const real =
    row.month >= 1 && row.month <= 12 && row.day >= 1 && row.day <= daysIn(row.year, row.month)
  return real ? `${String(row.year).padStart(4, '0')}-${pad2(row.month)}-${pad2(row.day)}` : null
}

/** (amounts) The yen an amount writes; text is null. */
const intendedYen = (spec: AmountSpec | null) => (spec?.kind === 'yen' ? spec.value : null)

/** The area as m² or tatami, by its unit (docs/rooms.md: tatami are kept, not converted). */
function intendedArea(row: RowSpec) {
  const value = row.areaKind === 'value' ? row.areaTenths / 10 : null
  const tatami = row.areaUnit === '畳' || row.areaUnit === '帖'
  return { areaM2: tatami ? null : value, areaTatami: tatami ? value : null }
}

// (whole listing) The bounds of parse.ts:143-148, approved as the law's ranges.
const ROOM_NUMBER_LAW = /^[\dA-Za-z-]{1,10}$/
const within = (value: number | null, min: number, max: number) =>
  value === null || (value >= min && value <= max)

function isBadRow(plan: ListingPlan, i: number) {
  const row = plan.rows[i]
  const number = plan.roomNumbers[i]
  const { areaM2, areaTatami } = intendedArea(row)
  return (
    LABELS[row.label] === 'unknown' ||
    !ROOM_NUMBER_LAW.test(number) ||
    plan.roomNumbers.indexOf(number) < i ||
    !within(intendedYen(row.rent), 1_000, 1_000_000) ||
    !within(intendedYen(row.deposit), 0, 1_000_000) ||
    !within(intendedYen(row.fee), 0, 1_000_000) ||
    !within(areaM2, 1, 200) ||
    !within(areaTatami, 1, 100)
  )
}

const UNCHECKED = 'unchecked'

interface ListingExpected {
  /** (status) Each row's status; rows with an unknown label are left to (whole listing). */
  statuses: Array<RoomStatus | typeof UNCHECKED>
  /** (date) Each upcoming row's availableFrom; other rows unchecked. */
  dates: Array<string | null>
  amounts: Array<{
    rent: number | null
    deposit: number | null
    commonFee: number | null
  }>
  /** (whole listing) Rejected, or kept in full. */
  listing: { rejected: true } | { rejected: false; rooms: Room[] }
}

function listingModel(plan: ListingPlan): ListingExpected {
  const status = (row: RowSpec) => LABELS[row.label]
  const rejected = plan.rows.some((_, i) => isBadRow(plan, i))
  return {
    statuses: plan.rows.map((row) => {
      const s = status(row)
      return s === 'unknown' ? UNCHECKED : s
    }),
    dates: plan.rows.map((row) => (status(row) === 'upcoming' ? intendedDate(row) : UNCHECKED)),
    amounts: plan.rows.map((row) => ({
      rent: intendedYen(row.rent),
      deposit: intendedYen(row.deposit),
      commonFee: intendedYen(row.fee)
    })),
    listing: rejected
      ? { rejected: true }
      : {
          rejected: false,
          rooms: plan.rows.map((row, i) => ({
            propertyId: plan.propertyId,
            roomNumber: plan.roomNumbers[i],
            status: status(row) as RoomStatus,
            availableFrom: status(row) === 'upcoming' ? intendedDate(row) : UNCHECKED,
            ...intendedArea(row),
            rent: intendedYen(row.rent),
            deposit: intendedYen(row.deposit),
            commonFee: intendedYen(row.fee)
          }))
        }
  }
}

// ---------------------------------------------------------------------------
// The driver: parseListing and validateRooms on the rendered page
// ---------------------------------------------------------------------------

function listingDriver(
  plan: Pick<ListingPlan, 'html' | 'propertyId'>,
  observe: (checkpoint: string, value: unknown) => void
) {
  let parsed: ParsedRoom[]
  try {
    parsed = parseListing(plan.html, plan.propertyId)
  } catch (error) {
    observe('error', String(error))
    return
  }
  observe(
    'rows',
    parsed.map((room) => ({ ...room, status: statusData(room.status) }))
  )
  const { rooms, problems } = validateRooms(parsed)
  observe('validated', {
    rooms: rooms.map((room) => ({ ...room, status: statusData(room.status) })),
    problems
  })
}

/** A status as data: anything but a string or null (a function, an object) is recorded by its kind. */
const statusData = (status: unknown) =>
  typeof status === 'string' || status === null
    ? status
    : `not a status: ${Object.prototype.toString.call(status)}`

const valueAt = (trace: readonly Observation[], checkpoint: string) =>
  trace.find((o) => o.checkpoint === checkpoint)?.value

function errorVerdict(trace: readonly Observation[], law: string) {
  const error = valueAt(trace, 'error')
  return error === undefined
    ? undefined
    : violation('error', `parseListing threw: ${JSON.stringify(error)}`, law)
}

const parsedRows = (trace: readonly Observation[]) => (valueAt(trace, 'rows') ?? []) as ParsedRoom[]

// --- Reach: predicates over the plan

const isJapanese = (row: RowSpec) => !isEnglishLabel(row.label)
const gapsOf = (row: RowSpec) => row.seps.slice(0, Math.max(0, Array.from(row.label).length - 1))

function listingReach(plan: ListingPlan): Record<string, boolean> {
  const rows = plan.rows
  const any = (p: (row: RowSpec, i: number) => boolean) => rows.some(p)
  const upcoming = (row: RowSpec) => LABELS[row.label] === 'upcoming'
  const dated = (row: RowSpec, format: string) =>
    upcoming(row) &&
    row.dateKind === 'day' &&
    row.dateFormat === format &&
    intendedDate(row) !== null
  const yen = (spec: AmountSpec | null, p: (s: AmountSpec) => boolean) =>
    spec?.kind === 'yen' && p(spec)
  const anyYen = (p: (s: AmountSpec) => boolean) =>
    any((row) => yen(row.rent, p) || yen(row.deposit, p) || yen(row.fee, p))
  const bad = (p: (row: RowSpec, i: number) => boolean) => any(p)
  return {
    'label broken over lines, then a date': any(
      (row) =>
        isJapanese(row) &&
        upcoming(row) &&
        gapsOf(row).some((s) => LINE_BREAKS.has(SEPARATORS[s])) &&
        row.dateKind === 'day'
    ),
    'whitespace inside a Japanese label': any(
      (row) =>
        isJapanese(row) &&
        LABELS[row.label] !== 'unknown' &&
        gapsOf(row).some((s) => SEPARATORS[s] !== '' && !LINE_BREAKS.has(SEPARATORS[s]))
    ),
    'English label broken over lines': any(
      (row) =>
        row.label === 'available soon' &&
        LINE_BREAKS.has(SEPARATORS[1 + (row.seps[0] % (SEPARATORS.length - 1))])
    ),
    'full-width English label': any(
      (row) => !isJapanese(row) && row.label !== '' && LABELS[row.label] !== 'unknown' && row.wide
    ),
    'date YYYY/M/D': any((row) => dated(row, 'slash') && !(row.padMonth && row.padDay)),
    'date YYYY-M-D': any((row) => dated(row, 'dash')),
    'date YYYY年M月D日': any((row) => dated(row, 'kanji')),
    'date YYYYMMDD': any((row) => dated(row, 'compact')),
    'full-width date': any((row) => upcoming(row) && row.dateKind === 'day' && row.dateWide),
    'leap day': any(
      (row) => upcoming(row) && row.dateKind === 'day' && row.month === 2 && row.day === 29
    ),
    'impossible day': any(
      (row) => upcoming(row) && row.dateKind === 'day' && intendedDate(row) === null
    ),
    'other text under an upcoming label': any((row) => upcoming(row) && row.dateKind === 'text'),
    'upcoming without a date': any((row) => upcoming(row) && row.dateKind === 'none'),
    'yen sign': anyYen((s) => s.prefix === '¥' || s.prefix === '&yen;'),
    'full-width yen sign': anyYen((s) => s.prefix === '￥' || s.prefix === '&#xFFE5;'),
    '円 suffix': anyYen((s) => s.suffix === '円'),
    'bracketed amount': anyYen((s) => s.brackets),
    'two comma groups': anyYen((s) => s.value >= 1_000_000),
    'amount as text': any((row) => row.rent.kind === 'text' || row.fee.kind === 'text'),
    'unknown status': bad((row) => LABELS[row.label] === 'unknown'),
    'label named after an inherited property': bad((row) =>
      (PROTOTYPE_LABELS as readonly string[]).includes(row.label)
    ),
    'invalid room number': bad((_, i) => !ROOM_NUMBER_LAW.test(plan.roomNumbers[i])),
    'room listed twice': bad((_, i) => plan.roomNumbers.indexOf(plan.roomNumbers[i]) < i),
    'rent out of range': bad((row) => !within(intendedYen(row.rent), 1_000, 1_000_000)),
    'deposit or fee out of range': bad(
      (row) =>
        !within(intendedYen(row.deposit), 0, 1_000_000) ||
        !within(intendedYen(row.fee), 0, 1_000_000)
    ),
    'area out of range': bad((row) => {
      const { areaM2, areaTatami } = intendedArea(row)
      return !within(areaM2, 1, 200) || !within(areaTatami, 1, 100)
    }),
    'listing kept': !rows.some((_, i) => isBadRow(plan, i)),
    'amounts at their bounds, kept':
      !rows.some((_, i) => isBadRow(plan, i)) &&
      anyYen((s) => s.value === 1_000 || s.value === 1_000_000 || s.value === 0)
  }
}

const reachedOf = (names: readonly string[]) => (plan: ListingPlan) => {
  const reach = listingReach(plan)
  return names.filter((name) => reach[name])
}

// --- Constructed histories

/** A base row made valid under (whole listing), keeping its spelling. */
function cleanRow(row: RowSpec, i: number): RowSpec {
  const fix = (spec: AmountSpec, min: number): AmountSpec =>
    spec.kind === 'yen' && (spec.value < min || spec.value > 1_000_000)
      ? { ...spec, value: 50_000 }
      : spec
  return {
    ...row,
    roomDefect: 'none',
    dupOf: -1,
    label: LABELS[row.label] === 'unknown' ? '空室' : row.label,
    room: String(101 + i),
    rent: fix(row.rent, 1_000),
    deposit: row.deposit && fix(row.deposit, 0),
    fee: fix(row.fee, 0),
    areaTenths: 120
  }
}
const cleanRows = (history: ListingHistory) => history.rows.map(cleanRow)

/** The history with its first row replaced, the others kept. */
const withFirst = (history: ListingHistory, change: (row: RowSpec) => RowSpec): ListingHistory => ({
  ...history,
  rows: [change(history.rows[0]), ...history.rows.slice(1)]
})

const SEP = (separator: (typeof SEPARATORS)[number]) => SEPARATORS.indexOf(separator)
const day = (
  row: RowSpec,
  year: number,
  month: number,
  d: number,
  format: RowSpec['dateFormat']
): RowSpec => ({
  ...row,
  dateKind: 'day',
  year,
  month,
  day: d,
  dateFormat: format
})
const yenOf = (
  value: number,
  prefix: AmountSpec['prefix'] = '',
  suffix: AmountSpec['suffix'] = ''
): AmountSpec => ({
  kind: 'yen',
  value,
  prefix,
  suffix,
  brackets: false,
  text: '実費'
})

type Constructed = {
  name: string
  enters: string[]
  build: (base: ListingHistory) => ListingHistory
}

const statusConstructed: Constructed[] = [
  {
    // The confirmed defect: 空室<br>予定<br>2026/12/20.
    name: 'label broken over lines, then a date',
    enters: ['label broken over lines, then a date'],
    build: (base) =>
      withFirst(base, (row) =>
        day({ ...row, label: '空室予定', seps: [0, SEP('<br>'), 0] }, 2026, 12, 20, 'slash')
      )
  },
  {
    // The confirmed defect: 空室 予定 is an unknown status.
    name: 'whitespace inside a Japanese label',
    enters: ['whitespace inside a Japanese label'],
    build: (base) =>
      withFirst(base, (row) => ({
        ...row,
        label: '空室予定',
        seps: [0, SEP(' '), 0]
      }))
  },
  {
    name: 'English label broken over lines',
    enters: ['English label broken over lines'],
    build: (base) =>
      withFirst(base, (row) => ({
        ...row,
        label: 'available soon',
        seps: [SEP('<br>') - 1, 0, 0]
      }))
  },
  {
    name: 'full-width English label',
    enters: ['full-width English label'],
    build: (base) =>
      withFirst(base, (row) => ({
        ...row,
        label: 'n/a',
        wide: true,
        caseMode: 1
      }))
  }
]

const dateConstructed: Constructed[] = [
  {
    name: 'date YYYY/M/D',
    enters: ['date YYYY/M/D'],
    build: (base) =>
      withFirst(base, (row) => ({
        ...day({ ...row, label: '空室予定' }, 2026, 1, 5, 'slash'),
        padMonth: false
      }))
  },
  {
    name: 'date YYYY-M-D',
    enters: ['date YYYY-M-D'],
    build: (base) =>
      withFirst(base, (row) => day({ ...row, label: '空室予定' }, 2026, 11, 27, 'dash'))
  },
  {
    name: 'date YYYY年M月D日',
    enters: ['date YYYY年M月D日'],
    build: (base) =>
      withFirst(base, (row) => day({ ...row, label: 'available soon' }, 2027, 3, 1, 'kanji'))
  },
  {
    name: 'date YYYYMMDD',
    enters: ['date YYYYMMDD'],
    build: (base) =>
      withFirst(base, (row) => day({ ...row, label: '空室予定' }, 2027, 5, 17, 'compact'))
  },
  {
    name: 'full-width date',
    enters: ['full-width date'],
    build: (base) =>
      withFirst(base, (row) => ({
        ...day({ ...row, label: '空室予定' }, 2026, 12, 1, 'slash'),
        dateWide: true
      }))
  },
  {
    // 2028 is a leap year, 2100 is not: both sides of the century rule.
    name: 'leap day',
    enters: ['leap day', 'impossible day'],
    build: (base) => ({
      ...base,
      rows: [
        day({ ...base.rows[0], label: '空室予定' }, 2028, 2, 29, 'dash'),
        day({ ...base.rows[0], label: '空室予定', room: 'B1' }, 2100, 2, 29, 'dash')
      ]
    })
  },
  {
    name: 'impossible day',
    enters: ['impossible day'],
    build: (base) =>
      withFirst(base, (row) => day({ ...row, label: '空室予定' }, 2026, 4, 31, 'kanji'))
  },
  {
    name: 'other text under an upcoming label',
    enters: ['other text under an upcoming label'],
    build: (base) =>
      withFirst(base, (row) => ({
        ...row,
        label: '空室予定',
        dateKind: 'text',
        dateText: '11月上旬'
      }))
  },
  {
    name: 'upcoming without a date',
    enters: ['upcoming without a date'],
    build: (base) =>
      withFirst(base, (row) => ({
        ...row,
        label: '空室予定',
        dateKind: 'none'
      }))
  }
]

const amountConstructed: Constructed[] = [
  {
    name: 'yen sign and two comma groups',
    enters: ['yen sign', 'two comma groups'],
    build: (base) => withFirst(base, (row) => ({ ...row, rent: yenOf(1_234_567, '¥') }))
  },
  {
    name: 'full-width yen sign and 円',
    enters: ['full-width yen sign', '円 suffix'],
    build: (base) => withFirst(base, (row) => ({ ...row, fee: yenOf(12_000, '￥', '円') }))
  },
  {
    name: 'bracketed amount',
    enters: ['bracketed amount'],
    build: (base) =>
      withFirst(base, (row) => ({
        ...row,
        deposit: { ...yenOf(30_000), brackets: true }
      }))
  },
  {
    name: 'amount as text',
    enters: ['amount as text'],
    build: (base) =>
      withFirst(base, (row) => ({
        ...row,
        fee: { ...yenOf(0), kind: 'text', text: '[実費]' }
      }))
  }
]

const listingConstructed: Constructed[] = [
  {
    name: 'listing kept',
    enters: ['listing kept'],
    build: (base) => ({ ...base, rows: cleanRows(base) })
  },
  {
    // Every amount bound from the inside: kept.
    name: 'amounts at their bounds, kept',
    enters: ['listing kept', 'amounts at their bounds, kept'],
    build: (base) => {
      const [first, ...rest] = cleanRows(base)
      return {
        ...base,
        rows: [
          {
            ...first,
            rent: yenOf(1_000),
            deposit: yenOf(0),
            fee: yenOf(1_000_000),
            areaKind: 'value',
            areaUnit: 'm2',
            areaTenths: 10
          },
          {
            ...cleanRow(base.rows[0], 7),
            rent: yenOf(1_000_000),
            deposit: yenOf(1_000_000),
            fee: yenOf(0),
            areaKind: 'value',
            areaUnit: '畳',
            areaTenths: 1000
          },
          ...rest.slice(0, 4)
        ]
      }
    }
  },
  {
    name: 'unknown status',
    enters: ['unknown status'],
    build: (base) => {
      const [first, ...rest] = cleanRows(base)
      return { ...base, rows: [...rest, { ...first, label: '募集停止' }] }
    }
  },
  {
    // `Constructor` lowercases to a property every object inherits.
    name: 'Constructor as a label',
    enters: ['unknown status', 'label named after an inherited property'],
    build: (base) => {
      const [first, ...rest] = cleanRows(base)
      return { ...base, rows: [{ ...first, label: 'constructor', caseMode: 2 }, ...rest] }
    }
  },
  {
    // `__pro<br>to__` read whole is `__proto__`, then a date under it.
    name: '__proto__ broken over lines',
    enters: ['unknown status', 'label named after an inherited property'],
    build: (base) => {
      const [first, ...rest] = cleanRows(base)
      const row = day(
        { ...first, label: '__pro to__', seps: [SEP('<br>') - 1, 0, 0] },
        2026,
        12,
        20,
        'slash'
      )
      return { ...base, rows: [...rest, row] }
    }
  },
  {
    name: 'invalid room number',
    enters: ['invalid room number'],
    build: (base) => {
      const [first, ...rest] = cleanRows(base)
      return {
        ...base,
        rows: [{ ...first, roomDefect: 'long', room: '1234567890' }, ...rest]
      }
    }
  },
  {
    name: 'room listed twice',
    enters: ['room listed twice'],
    build: (base) => {
      const rows = cleanRows(base)
      return {
        ...base,
        rows: [...rows.slice(0, 5), { ...rows[0], room: '999', dupOf: 0 }]
      }
    }
  },
  {
    // Each amount bound from the outside: rent 999, then the fee at a million and one.
    name: 'rent out of range',
    enters: ['rent out of range'],
    build: (base) => {
      const [first, ...rest] = cleanRows(base)
      return { ...base, rows: [...rest, { ...first, rent: yenOf(999) }] }
    }
  },
  {
    name: 'deposit or fee out of range',
    enters: ['deposit or fee out of range'],
    build: (base) => {
      const [first, ...rest] = cleanRows(base)
      return { ...base, rows: [{ ...first, fee: yenOf(1_000_001) }, ...rest] }
    }
  },
  {
    name: 'area out of range',
    enters: ['area out of range'],
    build: (base) => {
      const [first, ...rest] = cleanRows(base)
      return {
        ...base,
        rows: [{ ...first, areaKind: 'value', areaUnit: '畳', areaTenths: 1001 }, ...rest]
      }
    }
  }
]

// ---------------------------------------------------------------------------
// Law (status)
// ---------------------------------------------------------------------------

const STATUS_LAW = 'status'
oracleProperty({
  id: 'rooms.status',
  law: {
    statement:
      "For every status cell that holds a known label (空室/空室予定/入居中, or available/vacancy/available soon/n/a in any width or case), with any whitespace or line breaks inside the label, optionally followed by a date line, the room gets that label's status.",
    authority: `lib/rooms-sync/parse.ts:21-30 (both languages, normalized); parse.test.ts:41 ('Available  Soon' folded); docs/rooms.md, "Statuses are normalized from either language". ${AUTHORITY_DECISION}`,
    limits:
      'Whitespace is put only between the characters of a Japanese label and between the words of "available soon"; English labels with whitespace added or removed inside a word are not generated. Unknown labels are judged by (whole listing).'
  },
  owns: ['lib/rooms-sync/parse.ts'],
  histories: {
    arbitrary: listingHistory,
    runs: 60,
    fixedSeeds: [1],
    states: [...new Set(statusConstructed.flatMap((c) => c.enters))],
    constructed: statusConstructed
  },
  resolve: resolveListing,
  model: listingModel,
  reached: reachedOf(statusConstructed.flatMap((c) => c.enters)),
  driver: listingDriver,
  // Unknown labels are masked on both sides: (whole listing) owns them.
  check: (_plan, trace, expected) => {
    const actual = parsedRows(trace).map((room, i) =>
      expected.statuses[i] === UNCHECKED ? UNCHECKED : room.status
    )
    return (
      errorVerdict(trace, STATUS_LAW) ??
      differs('rows', STATUS_LAW, actual, expected.statuses) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'the first line read as the whole label',
      law: STATUS_LAW,
      history: { constructed: 'label broken over lines, then a date' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'rows'
            ? {
                ...o,
                value: (o.value as ParsedRoom[]).map((r, i) =>
                  i === 0 ? { ...r, status: 'available' } : r
                )
              }
            : o
        )
    }
  ]
})

// ---------------------------------------------------------------------------
// Law (date)
// ---------------------------------------------------------------------------

const DATE_LAW = 'date'
oracleProperty({
  id: 'rooms.date',
  law: {
    statement:
      'For every real calendar day written as YYYY/M/D, YYYY-M-D, YYYY年M月D日 or YYYYMMDD (any width, any padding) under an upcoming label, availableFrom is that day as YYYY-MM-DD; an impossible day or other text gives null.',
    authority:
      'lib/rooms-sync/parse.ts:62 (parseDate\'s documented spellings); docs/rooms.md:54 ("upcoming (空室予定, with available_from)", "Missing or unreadable values are null").',
    limits: `Other spellings parseDate accepts (2026.11.27, 2026年11月27) are not generated: the law allows either answer for them (${DATE_SPELLINGS_DECISION}). Years run from 0100 to 9999; years before 0100 are undecided. availableFrom under a label that is not upcoming is not checked.`
  },
  owns: ['lib/rooms-sync/parse.ts'],
  histories: {
    arbitrary: listingHistory,
    runs: 60,
    fixedSeeds: [1],
    states: [...new Set(dateConstructed.flatMap((c) => c.enters))],
    constructed: dateConstructed
  },
  resolve: resolveListing,
  model: listingModel,
  reached: reachedOf(dateConstructed.flatMap((c) => c.enters)),
  driver: listingDriver,
  check: (_plan, trace, expected) => {
    const actual = parsedRows(trace).map((room, i) =>
      expected.dates[i] === UNCHECKED ? UNCHECKED : room.availableFrom
    )
    return (
      errorVerdict(trace, DATE_LAW) ?? differs('rows', DATE_LAW, actual, expected.dates) ?? pass
    )
  },
  calibrations: [
    {
      name: 'a date read a day early',
      law: DATE_LAW,
      history: { constructed: 'date YYYYMMDD' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'rows'
            ? {
                ...o,
                value: (o.value as ParsedRoom[]).map((r, i) =>
                  i === 0 ? { ...r, availableFrom: '2027-05-16' } : r
                )
              }
            : o
        )
    }
  ]
})

// ---------------------------------------------------------------------------
// Law (amounts)
// ---------------------------------------------------------------------------

const AMOUNTS_LAW = 'amounts'
oracleProperty({
  id: 'rooms.amounts',
  law: {
    statement:
      'For every amount written as digits in comma groups, optionally with ¥/￥, 円 or surrounding brackets, the rent, deposit or common fee is that integer of yen; other text gives null.',
    authority:
      'lib/rooms-sync/parse.ts:81 (`¥56,000`, `[30,000]` or `30,000円` in yen; null for text such as `[実費]`); docs/rooms.md:54 ("Missing or unreadable values are null").',
    limits:
      'Digits without comma groups at or above 1,000, wrongly grouped digits, full-width digits and whitespace between the sign and the digits are not generated: undecided.'
  },
  owns: ['lib/rooms-sync/parse.ts'],
  histories: {
    arbitrary: listingHistory,
    runs: 60,
    fixedSeeds: [1],
    states: [...new Set(amountConstructed.flatMap((c) => c.enters))],
    constructed: amountConstructed
  },
  resolve: resolveListing,
  model: listingModel,
  reached: reachedOf(amountConstructed.flatMap((c) => c.enters)),
  driver: listingDriver,
  check: (_plan, trace, expected) => {
    const actual = parsedRows(trace).map(({ rent, deposit, commonFee }) => ({
      rent,
      deposit,
      commonFee
    }))
    return (
      errorVerdict(trace, AMOUNTS_LAW) ??
      differs('rows', AMOUNTS_LAW, actual, expected.amounts) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'the comma read as a decimal point',
      law: AMOUNTS_LAW,
      history: { constructed: 'yen sign and two comma groups' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'rows'
            ? {
                ...o,
                value: (o.value as ParsedRoom[]).map((r, i) =>
                  i === 0 ? { ...r, rent: 1.234 } : r
                )
              }
            : o
        )
    }
  ]
})

// ---------------------------------------------------------------------------
// Law (whole listing)
// ---------------------------------------------------------------------------

const LISTING_LAW = 'whole listing'
oracleProperty({
  id: 'rooms.whole-listing',
  law: {
    statement:
      'For every listing with any bad row (unknown status, a room number failing /^[\\dA-Za-z-]{1,10}$/, a room listed twice, an amount or area out of range), validateRooms reports problems; a listing with no bad row is kept in full, each row as intended, in page order.',
    authority:
      'lib/rooms-sync/parse.ts:150-153 (any problem rejects the whole listing) and its bounds at :143-148; docs/rooms.md:37-38 ("One bad row rejects the whole listing").',
    limits:
      'The empty listing is not generated (undecided). Pages whose header or row shape is wrong (ParseError) are not generated. availableFrom of rows that are not upcoming is not compared.'
  },
  owns: ['lib/rooms-sync/parse.ts'],
  histories: {
    arbitrary: listingHistory,
    runs: 60,
    fixedSeeds: [1],
    states: [...new Set(listingConstructed.flatMap((c) => c.enters))],
    constructed: listingConstructed
  },
  resolve: resolveListing,
  model: listingModel,
  reached: reachedOf(listingConstructed.flatMap((c) => c.enters)),
  driver: listingDriver,
  check: (_plan, trace, expected) => {
    const validated = valueAt(trace, 'validated') as
      | { rooms: Room[]; problems: string[] }
      | undefined
    const rejected = (validated?.problems.length ?? 0) > 0
    const actual = rejected
      ? { rejected: true }
      : {
          rejected: false,
          rooms: (validated?.rooms ?? []).map((room) => ({
            ...room,
            availableFrom: room.status === 'upcoming' ? room.availableFrom : UNCHECKED
          }))
        }
    return (
      errorVerdict(trace, LISTING_LAW) ??
      differs('validated', LISTING_LAW, actual, expected.listing) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'a listing with a bad row kept',
      law: LISTING_LAW,
      history: { constructed: 'room listed twice' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'validated'
            ? { ...o, value: { ...(o.value as object), problems: [] } }
            : o
        )
    },
    {
      name: 'a kept listing missing its last row',
      law: LISTING_LAW,
      history: { constructed: 'amounts at their bounds, kept' },
      corrupt: (trace) =>
        trace.map((o) => {
          if (o.checkpoint !== 'validated') return o
          const value = o.value as { rooms: Room[]; problems: string[] }
          return { ...o, value: { ...value, rooms: value.rooms.slice(0, -1) } }
        })
    }
  ]
})

// ---------------------------------------------------------------------------
// Law (malformed page)
// ---------------------------------------------------------------------------

// The page shapes that mean the layout changed. A page with no room table: a
// maintenance page, a panel without its table, the table only in the second
// panel, a page cut off mid-table. A header row that doesn't name a read
// column: a word replaced, a column dropped (the later ones move left), two
// read columns swapped, no header row at all. A room row with fewer than the
// nine cells the read columns need.
const DEFECTS = [
  'maintenance page',
  'panel without a table',
  'table in the second panel only',
  'page cut off mid-table',
  'header without its word',
  'header column dropped',
  'header columns swapped',
  'no header row',
  'short row'
] as const
type Defect = (typeof DEFECTS)[number]
// The read columns and the word each header holds (docs/rooms.md, "The column
// headers are checked first").
const READ_COLUMNS = [
  [0, '空室情報'],
  [1, '部屋番号'],
  [4, '広さ'],
  [7, '賃料'],
  [8, '共益費']
] as const
// Header text that holds none of the read columns' words; 空室 is one short of 空室情報.
const WRONG_HEADERS = ['写真2', '', '部屋タイプ', 'Room No.', '空室'] as const

// The read columns run to column 8, so a row needs nine cells.
const COLUMN_COUNT = 9

interface MalformedHistory {
  listing: ListingHistory
  defect: Defect
  /** The read column a header defect changes, as a READ_COLUMNS index. */
  column: number
  wrongWord: (typeof WRONG_HEADERS)[number]
  /** The row a short row cuts, modulo the row count, and the cells it keeps. */
  row: number
  cells: number
}

const malformedHistory: fc.Arbitrary<MalformedHistory> = fc.record({
  listing: listingHistory,
  defect: fc.constantFrom(...DEFECTS),
  column: fc.nat({ max: READ_COLUMNS.length - 1 }),
  wrongWord: fc.constantFrom(...WRONG_HEADERS),
  row: fc.nat({ max: 5 }),
  cells: fc.nat({ max: 8 })
})

interface MalformedPlan {
  history: MalformedHistory
  propertyId: string
  html: string
}

function renderMalformed(h: MalformedHistory): string {
  const numbers = roomNumbers(h.listing.rows)
  const header = [...HEADER_CELLS]
  const [column] = READ_COLUMNS[h.column]
  if (h.defect === 'header without its word') header[column] = `<th>${h.wrongWord}</th>`
  if (h.defect === 'header column dropped') header.splice(column, 1)
  if (h.defect === 'header columns swapped') {
    const [other] = READ_COLUMNS[(h.column + 1) % READ_COLUMNS.length]
    ;[header[column], header[other]] = [header[other], header[column]]
  }
  const short = h.row % h.listing.rows.length
  const rows = h.listing.rows
    .map((row, i) => {
      const cells = rowCells(row, numbers[i])
      return rowOf(h.defect === 'short row' && i === short ? cells.slice(0, h.cells) : cells)
    })
    .join('\n')
  const head = h.defect === 'no header row' ? '' : headerRow(header)
  const table = `<table>${h.listing.tbody ? `<tbody>${head}${rows}</tbody>` : `${head}${rows}`}</table>`
  const second = `<div id="room_vacancy2" class="panel"><div class="room_situation"><table>${HEADER}${rows}</table></div></div>`
  const first = `<div id="room_vacancy1" class="panel"><div class="room_situation">${
    h.defect === 'panel without a table' ? '<p>現在、空室はございません</p>' : table
  }</div></div>`
  if (h.defect === 'maintenance page') return '<html><body><p>メンテナンス中</p></body></html>'
  const page = `<html><body><ul class="room_tab"><li><a href="#room_vacancy1">全て</a></li></ul>
${h.defect === 'table in the second panel only' ? '' : first}
${h.listing.secondPanel || h.defect === 'table in the second panel only' ? second : ''}</body></html>`
  return h.defect === 'page cut off mid-table' ? page.slice(0, page.indexOf('</table>')) : page
}

/**
 * (malformed page) Every defect throws ParseError. A header defect names the
 * word the first wrong read column lacks; a short row names the nine cells a
 * row needs. Which column is first wrong follows from the defect alone: the
 * changed one, or column 0 when a swap moves its word away or no header is left.
 */
function malformedModel(plan: MalformedPlan) {
  const h = plan.history
  const swapsColumn0 = h.defect === 'header columns swapped' && h.column === READ_COLUMNS.length - 1
  const word =
    h.defect === 'no header row' || swapsColumn0 ? READ_COLUMNS[0][1] : READ_COLUMNS[h.column][1]
  const names: Partial<Record<Defect, string>> = {
    'header without its word': `"${word}"`,
    'header column dropped': `"${word}"`,
    'header columns swapped': `"${word}"`,
    'no header row': `"${word}"`,
    'short row': `at least ${COLUMN_COUNT}`
  }
  return { parseError: true, name: 'ParseError', names: names[h.defect] ?? null }
}

const MALFORMED_STATES = [...DEFECTS, 'row one cell short', 'row without cells']

function malformedReach(plan: MalformedPlan) {
  const h = plan.history
  return [
    h.defect,
    ...(h.defect === 'short row' && h.cells === COLUMN_COUNT - 1 ? ['row one cell short'] : []),
    ...(h.defect === 'short row' && h.cells === 0 ? ['row without cells'] : [])
  ]
}

const malformed = (
  name: string,
  enters: string[],
  change: Partial<Omit<MalformedHistory, 'listing'>> & { defect: Defect }
) => ({
  name,
  enters,
  build: (base: MalformedHistory): MalformedHistory => ({ ...base, ...change })
})

const malformedDriver =
  (parse: typeof parseListing = parseListing) =>
  (plan: MalformedPlan, observe: (checkpoint: string, value: unknown) => void) => {
    try {
      const rows = parse(plan.html, plan.propertyId)
      observe('result', `returned ${rows.length} rows`)
    } catch (error) {
      // The class, not its name: a plain Error named 'ParseError' is not one.
      observe('result', {
        parseError: error instanceof ParseError,
        name: error instanceof Error ? error.name : typeof error,
        message: error instanceof Error ? error.message : String(error)
      })
    }
  }

const MALFORMED_LAW = 'malformed page'
oracleProperty({
  id: 'rooms.malformed-page',
  law: {
    statement:
      'For every page with no room table, a header row that does not name a read column, or a room row with fewer than nine cells, parseListing throws ParseError; its message names the word the first wrong column lacks, or the nine cells a row needs.',
    authority:
      'lib/rooms-sync/parse.ts:9 (ParseError: "The page doesn\'t have the layout this parser expects; nothing in it can be trusted"), :100 (a page cut off mid-table finds none); docs/rooms.md:34-36 ("a layout change fails the parse instead of reading the wrong column"); lib/rooms-sync/__tests__/parse.test.ts:143-162 (cut off, missing table, moved column: /expected one with "広さ"/).',
    limits:
      'The rows of a malformed page are drawn from the listing grammar; a page with several defects at once is not generated. Only that the error is a ParseError (its class and its name) and the words above are checked, not the rest of its message.'
  },
  owns: ['lib/rooms-sync/parse.ts#parseListing'],
  histories: {
    arbitrary: malformedHistory,
    runs: 60,
    fixedSeeds: [1],
    states: MALFORMED_STATES,
    constructed: [
      malformed('maintenance page', ['maintenance page'], {
        defect: 'maintenance page'
      }),
      malformed('panel without a table', ['panel without a table'], {
        defect: 'panel without a table'
      }),
      malformed('table in the second panel only', ['table in the second panel only'], {
        defect: 'table in the second panel only'
      }),
      malformed('page cut off mid-table', ['page cut off mid-table'], {
        defect: 'page cut off mid-table'
      }),
      malformed('広さ replaced', ['header without its word'], {
        defect: 'header without its word',
        column: 2,
        wrongWord: '写真2'
      }),
      malformed('空室 for 空室情報', ['header without its word'], {
        defect: 'header without its word',
        column: 0,
        wrongWord: '空室'
      }),
      malformed('共益費 dropped', ['header column dropped'], {
        defect: 'header column dropped',
        column: 4
      }),
      malformed('共益費 and 空室情報 swapped', ['header columns swapped'], {
        defect: 'header columns swapped',
        column: 4
      }),
      malformed('no header row', ['no header row'], {
        defect: 'no header row'
      }),
      malformed('row one cell short', ['short row', 'row one cell short'], {
        defect: 'short row',
        row: 0,
        cells: 8
      }),
      malformed('row without cells', ['short row', 'row without cells'], {
        defect: 'short row',
        row: 5,
        cells: 0
      })
    ]
  },
  resolve: (history): MalformedPlan => ({
    history,
    propertyId: String(history.listing.propertyId),
    html: renderMalformed(history)
  }),
  model: malformedModel,
  reached: malformedReach,
  driver: malformedDriver(),
  // The message is compared only for the words the law names in it.
  check: (_plan, trace, expected) => {
    const result = valueAt(trace, 'result')
    if (typeof result === 'string' || result === undefined)
      return violation('result', `parseListing ${String(result)}`, MALFORMED_LAW)
    const { parseError, name, message } = result as {
      parseError: boolean
      name: string
      message: string
    }
    const named = expected.names === null || message.includes(expected.names)
    return (
      differs(
        'result',
        MALFORMED_LAW,
        { parseError, name, names: named ? expected.names : message },
        expected
      ) ?? pass
    )
  },
  calibrations: [
    {
      name: 'a page without its table read as no rooms',
      law: MALFORMED_LAW,
      history: { constructed: 'panel without a table' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'result' ? { ...o, value: 'returned 0 rows' } : o))
    },
    {
      // A guard of `cells.length < 9` off by one reads past the row's end.
      name: 'a row one cell short read past its end',
      law: MALFORMED_LAW,
      history: { constructed: 'row one cell short' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'result'
            ? {
                ...o,
                value: {
                  parseError: false,
                  name: 'TypeError',
                  message: "Cannot read properties of undefined (reading 'structuredText')"
                }
              }
            : o
        )
    },
    {
      name: 'a dropped column blamed on the wrong header',
      law: MALFORMED_LAW,
      history: { constructed: '共益費 dropped' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'result'
            ? {
                ...o,
                value: {
                  parseError: true,
                  name: 'ParseError',
                  message: 'Column 7 is "x", expected one with "賃料"'
                }
              }
            : o
        )
    },
    {
      // A plain Error dressed as one: same name, same message, not a ParseError.
      name: 'a plain Error named ParseError',
      law: MALFORMED_LAW,
      history: { constructed: 'row one cell short' },
      driver: malformedDriver((html, propertyId) => {
        try {
          return parseListing(html, propertyId)
        } catch (error) {
          const plain = new Error((error as Error).message)
          plain.name = (error as Error).name
          throw plain
        }
      })
    }
  ]
})

// ---------------------------------------------------------------------------
// Law (empty listing)
// ---------------------------------------------------------------------------

interface EmptyListingHistory {
  propertyId: number
  tbody: boolean
  /** Rooms in the second panel, which repeats the vacant ones: none count. */
  secondPanel: readonly RowSpec[]
}

const emptyListingHistory: fc.Arbitrary<EmptyListingHistory> = fc.record({
  propertyId: fc.integer({ min: 1, max: 99_999 }),
  tbody: fc.boolean(),
  secondPanel: fc.array(rowSpec, { maxLength: 3 })
})

// A plain kept row, for a second panel the base history left empty.
const SAMPLE_ROW: RowSpec = {
  label: '空室',
  seps: [0, 0, 0],
  caseMode: 0,
  wide: false,
  pad: 0,
  layout: 0,
  dateKind: 'none',
  year: 2026,
  month: 1,
  day: 1,
  dateFormat: 'slash',
  padMonth: false,
  padDay: false,
  dateWide: false,
  dateText: '未定',
  rent: yenOf(50_000),
  deposit: null,
  fee: yenOf(10_000),
  areaKind: 'value',
  areaTenths: 120,
  areaUnit: 'm2',
  areaText: '',
  room: '101',
  roomDefect: 'none',
  dupOf: -1
}

const EMPTY_LAW = 'empty listing'
oracleProperty({
  id: 'rooms.empty-listing',
  law: {
    statement:
      'For every page whose room table has its header and no room rows, validateRooms(parseListing(page)) rejects the listing with the one problem "No rooms found": zero rows means the layout changed.',
    authority:
      "lib/rooms-sync/__tests__/parse.test.ts:173-175 ('rejects an empty listing': problems are ['No rooms found']); lib/rooms-sync/parse.ts:150-153 (any problem rejects the whole listing).",
    limits:
      'Only the problem list is compared for an empty table; how sync.server.ts logs it is not observed.'
  },
  owns: ['lib/rooms-sync/parse.ts#parseListing', 'lib/rooms-sync/parse.ts#validateRooms'],
  histories: {
    arbitrary: emptyListingHistory,
    runs: 30,
    fixedSeeds: [1],
    states: ['empty table', 'empty table with rooms in the second panel'],
    constructed: [
      {
        name: 'empty table',
        enters: ['empty table'],
        build: (base): EmptyListingHistory => ({
          ...base,
          tbody: false,
          secondPanel: []
        })
      },
      {
        name: 'empty tbody, rooms in the second panel',
        enters: ['empty table', 'empty table with rooms in the second panel'],
        build: (base): EmptyListingHistory => ({
          ...base,
          tbody: true,
          secondPanel: [base.secondPanel[0] ?? SAMPLE_ROW]
        })
      }
    ]
  },
  resolve: (history) => {
    const second = history.secondPanel.map((row, i) => renderRow(row, String(101 + i))).join('\n')
    const table = history.tbody ? `<tbody>${HEADER}</tbody>` : HEADER
    return {
      history,
      propertyId: String(history.propertyId),
      html: `<html><body><div id="room_vacancy1" class="panel"><div class="room_situation"><table>${table}</table></div></div>
${history.secondPanel.length > 0 ? `<div id="room_vacancy2" class="panel"><div class="room_situation"><table>${HEADER}${second}</table></div></div>` : ''}</body></html>`
    }
  },
  model: () => ({ rooms: [], problems: ['No rooms found'] }),
  reached: ({ history }) => [
    'empty table',
    ...(history.secondPanel.length > 0 ? ['empty table with rooms in the second panel'] : [])
  ],
  driver: listingDriver,
  check: (_plan, trace, expected) =>
    errorVerdict(trace, EMPTY_LAW) ??
    differs('validated', EMPTY_LAW, valueAt(trace, 'validated'), expected) ??
    pass,
  calibrations: [
    {
      name: 'an empty listing kept',
      law: EMPTY_LAW,
      history: { constructed: 'empty table' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'validated' ? { ...o, value: { rooms: [], problems: [] } } : o
        )
    },
    {
      name: 'the second panel read as the listing',
      law: EMPTY_LAW,
      history: { constructed: 'empty tbody, rooms in the second panel' },
      driver: (plan, observe) => {
        const html = plan.html
          .replace('room_vacancy1', 'room_vacancy0')
          .replace('room_vacancy2', 'room_vacancy1')
        listingDriver({ ...plan, html }, observe)
      }
    }
  ]
})

// ---------------------------------------------------------------------------
// Laws (split and price) and (order): toRoomAvailability
// ---------------------------------------------------------------------------

const STATUSES = ['available', 'upcoming', 'occupied'] as const

interface SplitHistory {
  /** Today, in days from 2026-01-01. */
  today: number
  rooms: ReadonlyArray<{
    room: string
    status: RoomStatus
    /** availableFrom in days from today, or none. */
    offset: number | null
    rent: number | null
    fee: number | null
  }>
}

// Room numbers are digits, unique as numbers: equal numbers ('1', '01') are undecided.
const splitHistory: fc.Arbitrary<SplitHistory> = fc.record({
  today: fc.integer({ min: -800, max: 800 }),
  rooms: fc.uniqueArray(
    fc.record({
      room: fc.string({
        unit: fc.constantFrom(...'0123456789'.split('')),
        minLength: 1,
        maxLength: 10
      }),
      status: fc.constantFrom(...STATUSES),
      offset: fc.option(
        weighted(fc.integer({ min: -3, max: 3 }), fc.integer({ min: -400, max: 400 }), 3),
        {
          nil: null
        }
      ),
      rent: fc.option(fc.integer({ min: 0, max: 1_000_000 }), {
        nil: null,
        freq: 5
      }),
      fee: fc.option(fc.integer({ min: 0, max: 1_000_000 }), {
        nil: null,
        freq: 5
      })
    }),
    { selector: (r) => r.room.replace(/^0+(?=.)/, ''), maxLength: 8 }
  )
})

const EPOCH = Date.UTC(2026, 0, 1)
const isoDay = (days: number) => new Date(EPOCH + days * 86_400_000).toISOString().slice(0, 10)

interface SplitPlan {
  history: SplitHistory
  today: string
  listed: Array<{
    roomNumber: string
    status: RoomStatus
    availableFrom: string | null
    rent: number | null
    commonFee: number | null
  }>
}

const resolveSplit = (history: SplitHistory): SplitPlan => ({
  history,
  today: isoDay(history.today),
  listed: history.rooms.map((r) => ({
    roomNumber: r.room,
    status: r.status,
    availableFrom: r.offset === null ? null : isoDay(history.today + r.offset),
    rent: r.rent,
    commonFee: r.fee
  }))
})

interface SplitExpected {
  available: ListedRoom[]
  upcoming: ListedRoom[]
}

/**
 * (split and price) A room that isn't occupied is free now when it is
 * available, or its date is today or earlier (offset ≤ 0); its price is rent +
 * fee when both are known. (order) Room numbers compare as the numbers they
 * spell; dates as days; undated last.
 */
function splitModel(plan: SplitPlan): SplitExpected {
  const asNumber = (room: string) => BigInt(room)
  const byNumber = (a: { room: string }, b: { room: string }) =>
    asNumber(a.room) < asNumber(b.room) ? -1 : asNumber(a.room) > asNumber(b.room) ? 1 : 0
  const listed = (r: SplitHistory['rooms'][number]): ListedRoom => ({
    roomNumber: r.room,
    availableFrom: r.offset === null ? null : isoDay(plan.history.today + r.offset),
    price: r.rent === null || r.fee === null ? null : r.rent + r.fee
  })
  const open = plan.history.rooms.filter((r) => r.status !== 'occupied')
  const free = (r: SplitHistory['rooms'][number]) =>
    r.status === 'available' || (r.offset !== null && r.offset <= 0)
  const later = open.filter((r) => !free(r))
  const dateKey = (r: (typeof later)[number]) => (r.offset === null ? Infinity : r.offset)
  return {
    available: open.filter(free).toSorted(byNumber).map(listed),
    upcoming: later.toSorted((a, b) => dateKey(a) - dateKey(b) || byNumber(a, b)).map(listed)
  }
}

function splitDriver(plan: SplitPlan, observe: (checkpoint: string, value: unknown) => void) {
  try {
    const { today, available, upcoming } = toRoomAvailability(plan.listed, plan.today)
    observe('availability', {
      today,
      available: available.map((r) => ({ ...r })),
      upcoming: upcoming.map((r) => ({ ...r }))
    })
  } catch (error) {
    observe('error', String(error))
  }
}

function splitReach(plan: SplitPlan) {
  const rooms = plan.history.rooms
  const upcoming = rooms.filter((r) => r.status === 'upcoming')
  return {
    'upcoming room dated today': upcoming.some((r) => r.offset === 0),
    'upcoming room dated tomorrow': upcoming.some((r) => r.offset === 1),
    'upcoming room dated yesterday': upcoming.some((r) => r.offset === -1),
    'upcoming room without a date': upcoming.some((r) => r.offset === null),
    'available room with a later date': rooms.some(
      (r) => r.status === 'available' && r.offset !== null && r.offset > 0
    ),
    'occupied room dated in the past': rooms.some(
      (r) => r.status === 'occupied' && r.offset !== null && r.offset <= 0
    ),
    'price without a fee': rooms.some(
      (r) => r.status !== 'occupied' && r.rent !== null && r.fee === null
    ),
    'price without a rent': rooms.some(
      (r) => r.status !== 'occupied' && r.rent === null && r.fee !== null
    ),
    'numbers that sort apart as text': (() => {
      const free = rooms.map((r) => r.room)
      return free.some((a) => free.some((b) => a.length < b.length && a > b && !a.startsWith('0')))
    })(),
    'upcoming rooms on one date': upcoming.some((a) =>
      upcoming.some((b) => a !== b && a.offset !== null && a.offset > 0 && a.offset === b.offset)
    )
  }
}

type SplitRoom = SplitHistory['rooms'][number]
const room = (r: Partial<SplitRoom> & { room: string }): SplitRoom => ({
  status: 'upcoming',
  offset: null,
  rent: 46_000,
  fee: 12_000,
  ...r
})
const withRooms = (base: SplitHistory, rooms: SplitRoom[]): SplitHistory => ({
  ...base,
  // Keep the base's rooms whose numbers don't collide, so the edges sit among generated ones.
  rooms: [
    ...rooms,
    ...base.rooms
      .filter((r) => !rooms.some((c) => BigInt(c.room) === BigInt(r.room)))
      .slice(0, 8 - rooms.length)
  ]
})

const splitConstructed = [
  {
    name: 'dates around today',
    enters: [
      'upcoming room dated today',
      'upcoming room dated tomorrow',
      'upcoming room dated yesterday'
    ],
    build: (base: SplitHistory) =>
      withRooms(base, [
        room({ room: '7101', offset: 0 }),
        room({ room: '7102', offset: 1 }),
        room({ room: '7103', offset: -1 })
      ])
  },
  {
    name: 'statuses that ignore or keep their date',
    enters: [
      'upcoming room without a date',
      'available room with a later date',
      'occupied room dated in the past'
    ],
    build: (base: SplitHistory) =>
      withRooms(base, [
        room({ room: '7201' }),
        room({ room: '7202', status: 'available', offset: 30 }),
        room({ room: '7203', status: 'occupied', offset: -30 })
      ])
  },
  {
    name: 'prices with one part missing',
    enters: ['price without a fee', 'price without a rent'],
    build: (base: SplitHistory) =>
      withRooms(base, [
        room({ room: '7301', status: 'available', fee: null }),
        room({ room: '7302', status: 'available', rent: null })
      ])
  },
  {
    // 99 < 201 < 1001 as numbers, the reverse as text; two rooms on one date fall back to their numbers.
    name: 'numbers and dates that tie',
    enters: ['numbers that sort apart as text', 'upcoming rooms on one date'],
    build: (base: SplitHistory) =>
      withRooms(base, [
        room({ room: '1001', status: 'available' }),
        room({ room: '99', status: 'available' }),
        room({ room: '201', status: 'available' }),
        room({ room: '1002', offset: 2 }),
        room({ room: '98', offset: 2 })
      ])
  }
]
const ORDER_STATES = [
  'numbers that sort apart as text',
  'upcoming rooms on one date',
  'upcoming room without a date'
]
/** The constructed histories that enter `states`, each naming only those. */
const constructedFor = (states: string[]) =>
  splitConstructed
    .map((c) => ({ ...c, enters: c.enters.filter((s) => states.includes(s)) }))
    .filter((c) => c.enters.length > 0)
const SPLIT_STATES = splitConstructed
  .flatMap((c) => c.enters)
  .filter((s) => !ORDER_STATES.slice(0, 2).includes(s))

const SPLIT_LAW = 'split and price'
const byText = (a: ListedRoom, b: ListedRoom) =>
  a.roomNumber < b.roomNumber ? -1 : a.roomNumber > b.roomNumber ? 1 : 0
const availabilityOf = (trace: readonly Observation[]) =>
  valueAt(trace, 'availability') as RoomAvailability | undefined

oracleProperty({
  id: 'rooms.split-and-price',
  law: {
    statement:
      'For every set of rooms and day, each room that is not occupied appears exactly once; it is free now exactly when its status is available or its date is on or before today; its price is rent + commonFee, or null when either is null.',
    authority:
      'lib/rooms.ts:7-10 (price) and :38-40 (an upcoming room whose date has come counts as free now); docs/rooms.md, "Reading rooms in the site".',
    limits:
      'Room numbers are digits only, unique as numbers. Amounts are whole yen from 0 to 1,000,000. The `today` field is judged by (today).'
  },
  owns: ['lib/rooms.ts#toRoomAvailability'],
  // The sort's shortcut for an undated room (it goes last without comparing
  // dates) changes no order, only the work: the bound keeps it.
  work: { ratio: 1 },
  histories: {
    arbitrary: splitHistory,
    runs: 100,
    fixedSeeds: [1],
    states: SPLIT_STATES,
    measured: ORDER_STATES.filter((s) => !SPLIT_STATES.includes(s)),
    constructed: constructedFor(SPLIT_STATES)
  },
  resolve: resolveSplit,
  model: splitModel,
  reached: (plan) =>
    Object.entries(splitReach(plan))
      .filter(([, entered]) => entered)
      .map(([name]) => name),
  driver: splitDriver,
  // Order is (order)'s: both sides are sorted by text before they are compared.
  check: (_plan, trace, expected) => {
    const actual = availabilityOf(trace)
    if (!actual)
      return violation(
        'error',
        `toRoomAvailability threw: ${JSON.stringify(valueAt(trace, 'error'))}`,
        SPLIT_LAW
      )
    return (
      differs(
        'availability',
        SPLIT_LAW,
        {
          available: actual.available.toSorted(byText),
          upcoming: actual.upcoming.toSorted(byText)
        },
        {
          available: expected.available.toSorted(byText),
          upcoming: expected.upcoming.toSorted(byText)
        }
      ) ?? pass
    )
  },
  calibrations: [
    {
      name: 'a room dated today kept upcoming',
      law: SPLIT_LAW,
      history: { constructed: 'dates around today' },
      corrupt: (trace) =>
        trace.map((o) => {
          if (o.checkpoint !== 'availability') return o
          const a = o.value as RoomAvailability
          const today = a.available.filter((r) => r.roomNumber === '7101')
          return {
            ...o,
            value: {
              ...a,
              available: a.available.filter((r) => r.roomNumber !== '7101'),
              upcoming: [...today, ...a.upcoming]
            }
          }
        })
    }
  ]
})

const ORDER_LAW = 'order'
oracleProperty({
  id: 'rooms.order',
  law: {
    statement:
      'For every set of rooms and day, the rooms free now are ordered by room number as a number, and the rooms free later by date, then room number as a number, undated last.',
    authority:
      'lib/rooms.ts:19-21 (by room number; soonest first, rooms without a date last); rooms.test.ts:46-62.',
    limits:
      "The order of room numbers equal as numbers ('1' and '01') is undecided, so they are never generated; room numbers with letters or hyphens are not generated."
  },
  owns: ['lib/rooms.ts#toRoomAvailability'],
  histories: {
    arbitrary: splitHistory,
    runs: 100,
    fixedSeeds: [1],
    states: ORDER_STATES,
    measured: SPLIT_STATES.filter((s) => !ORDER_STATES.includes(s)),
    constructed: constructedFor(ORDER_STATES)
  },
  resolve: resolveSplit,
  model: splitModel,
  reached: (plan) =>
    Object.entries(splitReach(plan))
      .filter(([, entered]) => entered)
      .map(([name]) => name),
  driver: splitDriver,
  check: (_plan, trace, expected) => {
    const actual = availabilityOf(trace)
    if (!actual)
      return violation(
        'error',
        `toRoomAvailability threw: ${JSON.stringify(valueAt(trace, 'error'))}`,
        ORDER_LAW
      )
    const numbers = (rooms: ListedRoom[]) => rooms.map((r) => r.roomNumber)
    return (
      differs(
        'availability',
        ORDER_LAW,
        {
          available: numbers(actual.available),
          upcoming: numbers(actual.upcoming)
        },
        {
          available: numbers(expected.available),
          upcoming: numbers(expected.upcoming)
        }
      ) ?? pass
    )
  },
  calibrations: [
    {
      name: 'rooms free now ordered as text',
      law: ORDER_LAW,
      history: { constructed: 'numbers and dates that tie' },
      corrupt: (trace) =>
        trace.map((o) => {
          if (o.checkpoint !== 'availability') return o
          const a = o.value as RoomAvailability
          return {
            ...o,
            value: { ...a, available: a.available.toSorted(byText) }
          }
        })
    }
  ]
})

// (today) The day the rooms were read travels with them, so the page formats
// each date against the day it split them on. It is owed with no rooms too.
const TODAY_LAW = 'today'
oracleProperty({
  id: 'rooms.today',
  law: {
    statement:
      'For every set of rooms and day, toRoomAvailability(listed, today).today is that day, unchanged.',
    authority:
      'lib/rooms.ts:16 (`today`: "`YYYY-MM-DD` in Japan when read, so the page formats dates against the same day it sorted them on").',
    limits: 'Days run from 2023-10-24 to 2028-03-11, always written YYYY-MM-DD.'
  },
  owns: ['lib/rooms.ts#toRoomAvailability'],
  histories: {
    arbitrary: splitHistory,
    runs: 50,
    fixedSeeds: [1],
    states: ['no rooms listed'],
    measured: [...SPLIT_STATES, ...ORDER_STATES.slice(0, 2)],
    constructed: [
      {
        name: 'no rooms listed',
        enters: ['no rooms listed'],
        build: (base: SplitHistory): SplitHistory => ({ ...base, rooms: [] })
      }
    ]
  },
  resolve: resolveSplit,
  // The plan's day, as the resolver wrote it from the history's offset.
  model: (plan) => plan.today,
  reached: (plan) => [
    ...Object.entries(splitReach(plan))
      .filter(([, entered]) => entered)
      .map(([name]) => name),
    ...(plan.history.rooms.length === 0 ? ['no rooms listed'] : [])
  ],
  driver: splitDriver,
  check: (_plan, trace, expected) => {
    const actual = availabilityOf(trace)
    if (!actual)
      return violation(
        'error',
        `toRoomAvailability threw: ${JSON.stringify(valueAt(trace, 'error'))}`,
        TODAY_LAW
      )
    return differs('availability', TODAY_LAW, actual.today, expected) ?? pass
  },
  calibrations: [
    {
      name: 'today left out of an empty house',
      law: TODAY_LAW,
      history: { constructed: 'no rooms listed' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'availability'
            ? { ...o, value: { ...(o.value as RoomAvailability), today: '' } }
            : o
        )
    }
  ]
})

// ---------------------------------------------------------------------------
// Law (room key round trip)
// ---------------------------------------------------------------------------

const HOUSES = ['orange', 'apple', 'lemon'] as const satisfies readonly HouseIdentifier[]
const VALID_ROOM_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-'.split('')
const validRoomNumber = fc.string({
  unit: fc.constantFrom(...VALID_ROOM_CHARS),
  minLength: 1,
  maxLength: 10
})

const roomKeyDriver =
  (
    keys: { roomKey: typeof roomKey; parseRoomKey: typeof parseRoomKey } = { roomKey, parseRoomKey }
  ) =>
  (
    { house, roomNumber }: { house: HouseIdentifier; roomNumber: string },
    observe: (checkpoint: string, value: unknown) => void
  ) => {
    // The key a link writes (`?room=orange-208`) is built here, not by roomKey, so a
    // roomKey and a parseRoomKey wrong in matching ways can't cover for each other.
    try {
      observe('key', keys.roomKey(house, roomNumber))
      observe('parsed', keys.parseRoomKey(`${house}-${roomNumber}`))
    } catch (error) {
      observe('error', String(error))
    }
  }

// Both halves wrong the same way: the key gets a second hyphen and the parse drops it.
const DOUBLED_SEPARATOR = {
  roomKey: (house: HouseIdentifier, roomNumber: string) => `${house}--${roomNumber}`,
  parseRoomKey: (key: string) => parseRoomKey(key.replace('--', '-'))
}

const KEY_LAW = 'room key round trip'
oracleProperty({
  id: 'rooms.room-key',
  law: {
    statement:
      'For every house and every valid room number (/^[\\dA-Za-z-]{1,10}$/), roomKey(house, roomNumber) is the house, a hyphen and the room number (`orange-208`), and parseRoomKey of that string gives back { house, roomNumber }.',
    authority:
      'lib/rooms.ts:66-81 ("A room across the houses, as `orange-208`", "how a room\'s link names it (`?room=orange-208`)"); docs/rooms.md, "The move-in form" (`?room=orange-208`).',
    limits: 'Room numbers outside the valid pattern are judged only by (no throw).'
  },
  owns: ['lib/rooms.ts#roomKey', 'lib/rooms.ts#parseRoomKey'],
  histories: {
    arbitrary: fc.record({
      house: fc.constantFrom(...HOUSES),
      roomNumber: validRoomNumber
    }),
    runs: 100,
    fixedSeeds: [1],
    states: ['room number with a hyphen'],
    constructed: [
      {
        name: 'room number with a hyphen',
        enters: ['room number with a hyphen'],
        build: (base) => ({
          ...base,
          roomNumber: `-2-0${base.roomNumber.slice(0, 6)}`
        })
      }
    ]
  },
  model: ({ house, roomNumber }) => ({
    key: `${house}-${roomNumber}`,
    parsed: { house, roomNumber }
  }),
  reached: ({ roomNumber }) => (roomNumber.includes('-') ? ['room number with a hyphen'] : []),
  driver: roomKeyDriver(),
  check: (_plan, trace, expected) => {
    const error = valueAt(trace, 'error')
    if (error !== undefined) return violation('error', `threw: ${JSON.stringify(error)}`, KEY_LAW)
    return (
      differs(
        'key',
        KEY_LAW,
        { key: valueAt(trace, 'key'), parsed: valueAt(trace, 'parsed') },
        expected
      ) ?? pass
    )
  },
  calibrations: [
    {
      name: 'the room number split at its last hyphen',
      law: KEY_LAW,
      history: { constructed: 'room number with a hyphen' },
      corrupt: (trace) =>
        trace.map((o) => {
          if (o.checkpoint !== 'parsed' || !o.value) return o
          const value = o.value as { house: string; roomNumber: string }
          return {
            ...o,
            value: {
              ...value,
              roomNumber: value.roomNumber.slice(value.roomNumber.lastIndexOf('-') + 1)
            }
          }
        })
    },
    {
      name: 'a doubled separator that the parse drops',
      law: KEY_LAW,
      history: { constructed: 'room number with a hyphen' },
      driver: roomKeyDriver(DOUBLED_SEPARATOR)
    }
  ]
})

// ---------------------------------------------------------------------------
// Laws (move-in options) and (fully booked): toRoomOptions and hasRooms
// ---------------------------------------------------------------------------

// A house's rooms as the site reads them: already split, each with a room
// number, a date or none, and a price or none. Each house has its own day.
interface OptionRoom {
  room: string
  /** availableFrom in days from the house's day, or none. */
  offset: number | null
  price: number | null
}
interface OptionAvailability {
  /** The house's day, in days from 2026-01-01. */
  today: number
  available: readonly OptionRoom[]
  upcoming: readonly OptionRoom[]
}
interface OptionsHistory {
  houses: readonly HouseIdentifier[]
  rooms: Readonly<Record<HouseIdentifier, OptionAvailability | null>>
}

const optionRoom: fc.Arbitrary<OptionRoom> = fc.record({
  room: validRoomNumber,
  offset: fc.option(fc.integer({ min: -60, max: 60 }), { nil: null }),
  price: fc.option(fc.integer({ min: 0, max: 2_000_000 }), { nil: null })
})
const optionAvailability = fc.option(
  fc.record({
    today: fc.integer({ min: -800, max: 800 }),
    available: fc.array(optionRoom, { maxLength: 3 }),
    upcoming: fc.array(optionRoom, { maxLength: 3 })
  }),
  { nil: null, freq: 4 }
)
const optionsHistory: fc.Arbitrary<OptionsHistory> = fc.record({
  // The form's "Places": each house at most once, in the visitor's order.
  houses: fc.uniqueArray(fc.constantFrom(...HOUSES), {
    maxLength: HOUSES.length
  }),
  rooms: fc.record({
    orange: optionAvailability,
    apple: optionAvailability,
    lemon: optionAvailability
  })
})

interface OptionsPlan {
  history: OptionsHistory
  houses: HouseIdentifier[]
  rooms: RoomsByHouse
}

const resolveOptions = (history: OptionsHistory): OptionsPlan => {
  const listed = (today: number) => (r: OptionRoom) => ({
    roomNumber: r.room,
    availableFrom: r.offset === null ? null : isoDay(today + r.offset),
    price: r.price
  })
  const availability = (a: OptionAvailability | null): RoomAvailability | null =>
    a && {
      today: isoDay(a.today),
      available: a.available.map(listed(a.today)),
      upcoming: a.upcoming.map(listed(a.today))
    }
  return {
    history,
    houses: [...history.houses],
    rooms: {
      orange: availability(history.rooms.orange),
      apple: availability(history.rooms.apple),
      lemon: availability(history.rooms.lemon)
    }
  }
}

/**
 * (move-in options) Each house in the given order; its rooms free now, then
 * its upcoming ones, each with its key (`orange-208`, docs/rooms.md), its house
 * and its house's day; none for a house whose rooms aren't known.
 */
function optionsModel(plan: OptionsPlan) {
  return plan.houses.map((house) => {
    const availability = plan.rooms[house]
    if (availability === null) return { house, rooms: [] }
    const option = (free: boolean) => (listed: ListedRoom) => ({
      ...listed,
      key: `${house}-${listed.roomNumber}`,
      house,
      free,
      today: availability.today
    })
    return {
      house,
      rooms: [
        ...availability.available.map(option(true)),
        ...availability.upcoming.map(option(false))
      ]
    }
  })
}

function optionsDriver(plan: OptionsPlan, observe: (checkpoint: string, value: unknown) => void) {
  try {
    observe(
      'options',
      toRoomOptions(plan.rooms, plan.houses).map((group) => ({
        ...group,
        rooms: group.rooms.map((option) => ({ ...option }))
      }))
    )
  } catch (error) {
    observe('options', `threw: ${String(error)}`)
  }
  for (const house of HOUSES) {
    const availability = plan.rooms[house]
    if (availability === null) continue
    try {
      observe(`hasRooms ${house}`, hasRooms(availability))
    } catch (error) {
      observe(`hasRooms ${house}`, `threw: ${String(error)}`)
    }
  }
}

function optionsReach(history: OptionsHistory) {
  const chosen = history.houses.map((house) => history.rooms[house])
  const known = chosen.filter((a) => a !== null)
  const all = HOUSES.map((house) => history.rooms[house]).filter((a) => a !== null)
  const order = history.houses.map((house) => HOUSES.indexOf(house))
  return {
    'house with rooms free now and later': known.some(
      (a) => a.available.length > 0 && a.upcoming.length > 0
    ),
    'house with unknown rooms': chosen.some((a) => a === null),
    'fully booked house': known.some((a) => a.available.length + a.upcoming.length === 0),
    'houses out of their usual order': order.some((n, i) => i > 0 && n < order[i - 1]),
    'houses read on different days': known.some((a) => known.some((b) => a.today !== b.today)),
    'no houses chosen': history.houses.length === 0,
    'fully booked': all.some((a) => a.available.length + a.upcoming.length === 0),
    'only upcoming rooms': all.some((a) => a.available.length === 0 && a.upcoming.length > 0),
    'only rooms free now': all.some((a) => a.available.length > 0 && a.upcoming.length === 0)
  }
}
const OPTIONS_STATES = [
  'house with rooms free now and later',
  'house with unknown rooms',
  'fully booked house',
  'houses out of their usual order',
  'houses read on different days'
]
const BOOKED_STATES = ['fully booked', 'only upcoming rooms', 'only rooms free now']

const optionsConstructed = [
  {
    // Lemon before orange, each read on its own day; apple unknown but not chosen.
    name: 'two houses out of order, read on different days',
    enters: [
      'house with rooms free now and later',
      'houses out of their usual order',
      'houses read on different days',
      'only rooms free now'
    ],
    build: (base: OptionsHistory): OptionsHistory => ({
      houses: ['lemon', 'orange'],
      rooms: {
        ...base.rooms,
        lemon: {
          today: 340,
          available: [
            { room: '2-08', offset: null, price: 58_000 },
            { room: 'B1', offset: -3, price: null }
          ],
          upcoming: [{ room: '101', offset: 12, price: 61_000 }]
        },
        orange: {
          today: 339,
          available: [{ room: '208', offset: 0, price: 0 }],
          upcoming: []
        }
      }
    })
  },
  {
    name: 'unknown and fully booked houses',
    enters: [
      'house with unknown rooms',
      'fully booked house',
      'fully booked',
      'only upcoming rooms'
    ],
    build: (base: OptionsHistory): OptionsHistory => ({
      houses: ['apple', 'orange', 'lemon'],
      rooms: {
        apple: null,
        orange: {
          today: base.rooms.orange?.today ?? 0,
          available: [],
          upcoming: []
        },
        lemon: {
          today: 0,
          available: [],
          upcoming: [{ room: '3', offset: null, price: 2_000_000 }]
        }
      }
    })
  }
]
const optionsReached = (states: readonly string[]) => (plan: OptionsPlan) =>
  Object.entries(optionsReach(plan.history))
    .filter(([name, entered]) => entered && states.includes(name))
    .map(([name]) => name)

const OPTIONS_LAW = 'move-in options'
oracleProperty({
  id: 'rooms.move-in-options',
  law: {
    statement:
      "For every set of houses and their rooms, toRoomOptions lists each house in the given order; a house's rooms free now come first (free: true), then its upcoming ones (free: false), each with key roomKey(house, roomNumber), its house and its house's today; a house whose rooms are null has none.",
    authority:
      'lib/rooms.ts:93-96 ("house by house in that order; a house whose rooms aren\'t known, or that is fully booked, has none") and :84-90 (RoomOption); docs/rooms.md, "The move-in form".',
    limits:
      "Each house is chosen at most once, as the form's Places are. Rooms are taken as the site reads them (already split and sorted); how they were split is (split and price)'s."
  },
  owns: ['lib/rooms.ts#toRoomOptions'],
  histories: {
    arbitrary: optionsHistory,
    runs: 60,
    fixedSeeds: [1],
    states: OPTIONS_STATES,
    measured: ['no houses chosen', ...BOOKED_STATES],
    constructed: optionsConstructed.map((c) => ({
      ...c,
      enters: c.enters.filter((s) => OPTIONS_STATES.includes(s))
    }))
  },
  resolve: resolveOptions,
  model: optionsModel,
  reached: optionsReached([...OPTIONS_STATES, 'no houses chosen', ...BOOKED_STATES]),
  driver: optionsDriver,
  check: (_plan, trace, expected) =>
    differs('options', OPTIONS_LAW, valueAt(trace, 'options'), expected) ?? pass,
  calibrations: [
    {
      name: 'upcoming rooms offered before the free ones',
      law: OPTIONS_LAW,
      history: {
        constructed: 'two houses out of order, read on different days'
      },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'options'
            ? {
                ...o,
                value: (o.value as Array<{ house: string; rooms: RoomOption[] }>).map((g) => ({
                  ...g,
                  rooms: g.rooms.toSorted((a, b) => Number(a.free) - Number(b.free))
                }))
              }
            : o
        )
    },
    {
      name: "a room dated against another house's day",
      law: OPTIONS_LAW,
      history: {
        constructed: 'two houses out of order, read on different days'
      },
      corrupt: (trace) =>
        trace.map((o) => {
          if (o.checkpoint !== 'options') return o
          const groups = o.value as Array<{
            house: string
            rooms: RoomOption[]
          }>
          const first = groups[0].rooms[0].today
          return {
            ...o,
            value: groups.map((g) => ({
              ...g,
              rooms: g.rooms.map((r) => ({ ...r, today: first }))
            }))
          }
        })
    },
    {
      name: 'houses offered in their usual order',
      law: OPTIONS_LAW,
      history: { constructed: 'unknown and fully booked houses' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'options'
            ? {
                ...o,
                value: (o.value as Array<{ house: HouseIdentifier }>).toSorted(
                  (a, b) => HOUSES.indexOf(a.house) - HOUSES.indexOf(b.house)
                )
              }
            : o
        )
    }
  ]
})

// (fully booked) A house has rooms to list exactly when it has a room free
// now or later; a fully booked house's badge links nowhere.
const BOOKED_LAW = 'fully booked'
oracleProperty({
  id: 'rooms.fully-booked',
  law: {
    statement:
      'For every house whose rooms are known, hasRooms is true exactly when its rooms free now and its upcoming rooms are not both empty.',
    authority:
      'lib/rooms.ts:60-63 ("Whether the house has rooms to list: a fully booked house\'s badge links nowhere, and its section says so in place of the rooms"); docs/rooms.md, "Reading rooms in the site".',
    limits: 'Houses whose rooms are null are not passed to hasRooms (its type has no null).'
  },
  owns: ['lib/rooms.ts#hasRooms'],
  histories: {
    arbitrary: optionsHistory,
    runs: 60,
    fixedSeeds: [1],
    states: BOOKED_STATES,
    measured: ['no houses chosen', ...OPTIONS_STATES],
    constructed: optionsConstructed.map((c) => ({
      ...c,
      enters: c.enters.filter((s) => BOOKED_STATES.includes(s))
    }))
  },
  resolve: resolveOptions,
  model: (plan) =>
    Object.fromEntries(
      HOUSES.flatMap((house) => {
        const a = plan.rooms[house]
        return a === null
          ? []
          : [[`hasRooms ${house}`, a.available.length > 0 || a.upcoming.length > 0]]
      })
    ),
  reached: optionsReached([...OPTIONS_STATES, 'no houses chosen', ...BOOKED_STATES]),
  driver: optionsDriver,
  check: (_plan, trace, expected) =>
    differs(
      'hasRooms',
      BOOKED_LAW,
      Object.fromEntries(
        trace
          .filter((o) => o.checkpoint.startsWith('hasRooms '))
          .map((o) => [o.checkpoint, o.value])
      ),
      expected
    ) ?? pass,
  calibrations: [
    {
      name: 'a fully booked house said to have rooms',
      law: BOOKED_LAW,
      history: { constructed: 'unknown and fully booked houses' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'hasRooms orange' ? { ...o, value: true } : o))
    },
    {
      name: 'a house with only upcoming rooms said to be fully booked',
      law: BOOKED_LAW,
      history: { constructed: 'unknown and fully booked houses' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'hasRooms lemon' ? { ...o, value: false } : o))
    }
  ]
})

// ---------------------------------------------------------------------------
// Law (no throw)
// ---------------------------------------------------------------------------

interface AnyInputs {
  parsed: ParsedRoom[]
  listed: Array<{
    roomNumber: string
    availableFrom: string | null
    status: RoomStatus
    rent: number | null
    commonFee: number | null
  }>
  today: string
  rooms: RoomsByHouse
  houses: HouseIdentifier[]
  house: HouseIdentifier
  roomNumber: string
  key: string
}

const anyString = fc.oneof(
  fc.string(),
  fc.string({ unit: 'binary' }),
  fc.constantFrom(...KNOWN_LABELS, '2026-12-01')
)
const anyNumber = fc.option(fc.oneof(fc.integer(), fc.double()), { nil: null })
const anyListed = fc.record({
  roomNumber: anyString,
  availableFrom: fc.option(anyString, { nil: null }),
  price: anyNumber
})
const anyAvailability = fc.option(
  fc.record({
    today: anyString,
    available: fc.array(anyListed, { maxLength: 3 }),
    upcoming: fc.array(anyListed, { maxLength: 3 })
  }),
  { nil: null }
)
// Keys that are no room key: no house before the first hyphen, nothing after
// it, or a room number outside /^[\dA-Za-z-]{1,10}$/ after it (one character
// off: a sign, a space, a full-width digit, eleven characters).
const NON_KEYS = [
  '',
  'orange',
  'orange-',
  '-101',
  'Orange-101',
  'orange_101',
  'grape-101',
  'apple-',
  'orange-#',
  'orange-a b',
  'apple-12345678901',
  'lemon-208号',
  'orange-２０８',
  'lemon-208\n'
] as const
// A house, a hyphen and a valid room number: a room key.
const validKey = fc.tuple(fc.constantFrom(...HOUSES), validRoomNumber).map(
  ([house, roomNumber]) => `${house}-${roomNumber}`,
  (key) => {
    const house = HOUSES.find((h) => typeof key === 'string' && key.startsWith(`${h}-`))
    if (!house) throw new Error(`not a room key: ${String(key)}`)
    return [house, (key as string).slice(house.length + 1)]
  }
)
const anyInputs: fc.Arbitrary<AnyInputs> = fc.record({
  parsed: fc.array(
    fc.record({
      propertyId: anyString,
      roomNumber: anyString,
      status: fc.option(fc.constantFrom(...STATUSES), { nil: null }),
      statusText: anyString,
      availableFrom: fc.option(anyString, { nil: null }),
      areaM2: anyNumber,
      areaTatami: anyNumber,
      rent: anyNumber,
      deposit: anyNumber,
      commonFee: anyNumber
    }),
    { maxLength: 4 }
  ),
  listed: fc.array(
    fc.record({
      roomNumber: anyString,
      availableFrom: fc.option(anyString, { nil: null }),
      status: fc.constantFrom(...STATUSES),
      rent: anyNumber,
      commonFee: anyNumber
    }),
    { maxLength: 5 }
  ),
  today: anyString,
  rooms: fc.record({
    orange: anyAvailability,
    apple: anyAvailability,
    lemon: anyAvailability
  }),
  houses: fc.array(fc.constantFrom(...HOUSES), { maxLength: 4 }),
  house: fc.constantFrom(...HOUSES),
  roomNumber: anyString,
  key: fc.oneof(anyString, fc.constantFrom(...NON_KEYS), validKey)
})

/** A house, a hyphen, then a valid room number (`ROOM_KEY_DECISION`); anything else is no room key. */
const isRoomKey = (key: string) =>
  HOUSES.some(
    (house) => key.startsWith(`${house}-`) && ROOM_NUMBER_LAW.test(key.slice(house.length + 1))
  )

const NO_THROW_LAW = 'no throw'
function noThrowDriver(
  plan: AnyInputs,
  observe: (checkpoint: string, value: unknown) => void,
  options: { toRoomOptions: (rooms: RoomsByHouse, houses: HouseIdentifier[]) => unknown } = {
    toRoomOptions
  }
) {
  const attempt = (name: string, call: () => unknown) => {
    try {
      const value = call()
      // undefined is no value: an early bare `return` throws nothing but returns nothing.
      observe(
        name,
        value === undefined
          ? 'returned undefined'
          : name === 'parseRoomKey'
            ? value === null
              ? 'null'
              : 'key'
            : 'returned'
      )
    } catch (error) {
      observe(name, `threw: ${String(error)}`)
    }
  }
  attempt('validateRooms', () => validateRooms(plan.parsed))
  attempt('toRoomAvailability', () => toRoomAvailability(plan.listed, plan.today))
  attempt('toRoomOptions', () => options.toRoomOptions(plan.rooms, plan.houses))
  attempt('roomKey', () => roomKey(plan.house, plan.roomNumber))
  attempt('parseRoomKey', () => parseRoomKey(plan.key))
}

oracleProperty({
  id: 'rooms.no-throw',
  law: {
    statement:
      'For every input of their types, validateRooms, toRoomAvailability, toRoomOptions, roomKey and parseRoomKey return a value; parseRoomKey returns a room exactly when the string is a house, a hyphen and a room number matching /^[\\dA-Za-z-]{1,10}$/, and null otherwise (orange-#, orange-a b, an eleven-character number).',
    authority: `lib/rooms.ts:74 (parseRoomKey: "or null when it isn't one"); lib/rooms-sync/parse.ts:150-153 (problems, not exceptions, reject a listing). ${ROOM_KEY_DECISION}`,
    limits:
      'Only the three houses of HouseIdentifierValues are generated. What parseRoomKey returns for a room key is judged by (room key round trip), not here.'
  },
  owns: [
    'lib/rooms-sync/parse.ts#validateRooms',
    'lib/rooms.ts#toRoomAvailability',
    'lib/rooms.ts#toRoomOptions',
    'lib/rooms.ts#roomKey',
    'lib/rooms.ts#parseRoomKey'
  ],
  histories: {
    arbitrary: anyInputs,
    runs: 100,
    fixedSeeds: [1],
    states: ['no room key', 'house and an invalid room number', 'room key'],
    constructed: [
      {
        name: 'no room key',
        enters: ['no room key'],
        build: (base) => ({ ...base, key: 'orange-' })
      },
      {
        name: 'house and a sign for a room number',
        enters: ['house and an invalid room number'],
        build: (base) => ({ ...base, key: 'orange-#' })
      },
      {
        name: 'house and an eleven-character room number',
        enters: ['house and an invalid room number'],
        build: (base) => ({ ...base, key: 'apple-12345678901' })
      },
      {
        name: 'house and a room number with a space',
        enters: ['house and an invalid room number'],
        build: (base) => ({ ...base, key: 'orange-a b' })
      },
      {
        name: 'room key with a hyphen in its number',
        enters: ['room key'],
        build: (base) => ({ ...base, key: 'lemon-2-08' })
      }
    ]
  },
  model: (plan) => ({
    validateRooms: 'returned',
    toRoomAvailability: 'returned',
    toRoomOptions: 'returned',
    roomKey: 'returned',
    parseRoomKey: isRoomKey(plan.key) ? 'key' : 'null'
  }),
  reached: ({ key }) => [
    isRoomKey(key)
      ? 'room key'
      : HOUSES.some((house) => key.startsWith(`${house}-`) && key.length > house.length + 1)
        ? 'house and an invalid room number'
        : 'no room key'
  ],
  driver: noThrowDriver,
  check: (_plan, trace, expected) =>
    differs(
      'calls',
      NO_THROW_LAW,
      Object.fromEntries(trace.map((o) => [o.checkpoint, o.value])),
      expected
    ) ?? pass,
  calibrations: [
    {
      name: 'validateRooms throwing on a bad row',
      law: NO_THROW_LAW,
      history: { constructed: 'no room key' },
      driver: (plan, observe) => {
        noThrowDriver(plan, (checkpoint, value) =>
          observe(checkpoint, checkpoint === 'validateRooms' ? 'threw: Error: bad row' : value)
        )
      }
    },
    {
      // An early `return` with no value: no exception, and no options either.
      name: 'toRoomOptions returning undefined',
      law: NO_THROW_LAW,
      history: { constructed: 'no room key' },
      driver: (plan, observe) => {
        noThrowDriver(plan, observe, { toRoomOptions: () => undefined })
      }
    },
    {
      name: 'a non-key read as a key',
      law: NO_THROW_LAW,
      history: { constructed: 'no room key' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'parseRoomKey' ? { ...o, value: 'key' } : o))
    },
    {
      // What parseRoomKey did before the decision: anything after the hyphen was a room number.
      name: 'an invalid room number read as a room',
      law: NO_THROW_LAW,
      history: { constructed: 'house and a sign for a room number' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'parseRoomKey' ? { ...o, value: 'key' } : o))
    },
    {
      name: 'a room key read as none',
      law: NO_THROW_LAW,
      history: { constructed: 'room key with a hyphen in its number' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'parseRoomKey' ? { ...o, value: 'null' } : o))
    }
  ]
})
