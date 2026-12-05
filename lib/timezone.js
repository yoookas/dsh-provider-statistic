/**
 * Small timezone helpers for bucketing epoch milliseconds by calendar date and
 * hour in a caller-selected IANA zone. Intl supplies the zone rules; this file
 * only converts local wall-clock boundaries to instants for range filtering.
 */

const dateFormatters = new Map()
const hourFormatters = new Map()
const offsetFormatters = new Map()

/**
 * Whether Intl accepts a timezone id.
 * @param {string} timeZone
 * @returns {boolean}
 */
export function isTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || timeZone === '') return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return true
  } catch {
    return false
  }
}

/** Pick a usable zone, falling back to UTC. */
export function normalizeTimeZone(timeZone) {
  return isTimeZone(timeZone) ? timeZone : 'UTC'
}

function dateFormatter(timeZone) {
  let formatter = dateFormatters.get(timeZone)
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    dateFormatters.set(timeZone, formatter)
  }
  return formatter
}

function hourFormatter(timeZone) {
  let formatter = hourFormatters.get(timeZone)
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      hourCycle: 'h23',
    })
    hourFormatters.set(timeZone, formatter)
  }
  return formatter
}

function offsetFormatter(timeZone) {
  let formatter = offsetFormatters.get(timeZone)
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    offsetFormatters.set(timeZone, formatter)
  }
  return formatter
}

function partsOf(formatter, timestamp) {
  /** @type {Record<string, string>} */
  const parts = {}
  for (const part of formatter.formatToParts(new Date(timestamp))) {
    if (part.type !== 'literal') parts[part.type] = part.value
  }
  return parts
}

/**
 * Calendar date key (`YYYY-MM-DD`) of an instant in the zone.
 * @param {number} timestamp
 * @param {string} timeZone
 * @returns {string}
 */
export function dateKey(timestamp, timeZone) {
  const parts = partsOf(dateFormatter(timeZone), timestamp)
  return `${parts.year}-${parts.month}-${parts.day}`
}

/**
 * Hour of day (0-23) of an instant in the zone.
 * @param {number} timestamp
 * @param {string} timeZone
 * @returns {number}
 */
export function hourOfDay(timestamp, timeZone) {
  const value = Number(partsOf(hourFormatter(timeZone), timestamp).hour)
  return Number.isFinite(value) ? value % 24 : 0
}

function offsetAt(timestamp, timeZone) {
  const parts = partsOf(offsetFormatter(timeZone), timestamp)
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  )
  return asUtc - Math.floor(timestamp / 1000) * 1000
}

/**
 * First instant of a local calendar date in the zone.
 * @param {string} key - `YYYY-MM-DD`
 * @param {string} timeZone
 * @returns {number} epoch milliseconds
 */
export function startOfDate(key, timeZone) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (match === null) throw new TypeError(`invalid date key: ${key}`)
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const wall = Date.UTC(year, month - 1, day)
  let instant = wall
  // Two fixed-point rounds cover ordinary zones and DST transitions.
  for (let index = 0; index < 4; index += 1) {
    const next = wall - offsetAt(instant, timeZone)
    if (next === instant) return instant
    instant = next
  }
  return instant
}

/**
 * Calendar arithmetic on a date key, independent of timezone.
 * @param {string} key
 * @param {number} days
 * @returns {string}
 */
export function addDays(key, days) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (match === null) throw new TypeError(`invalid date key: ${key}`)
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

/**
 * Inclusive list of date keys.
 * @param {string} from
 * @param {string} to
 * @param {number} [limit]
 * @returns {string[]}
 */
export function dateKeysBetween(from, to, limit = 800) {
  const keys = []
  let cursor = from
  for (let index = 0; index < limit; index += 1) {
    if (cursor > to) break
    keys.push(cursor)
    cursor = addDays(cursor, 1)
  }
  return keys
}

/**
 * Format a local date key as `MM-DD` without parsing it as UTC.
 * @param {string} key
 * @returns {string}
 */
export function shortDate(key) {
  return key.slice(5)
}
