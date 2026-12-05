/**
 * Pure aggregation over per-turn TPS samples. No I/O and no host services, so
 * the same functions can be exercised against fixture sessions.
 */

import { addDays, dateKey, dateKeysBetween, hourOfDay, startOfDate } from './timezone.js'

const UNKNOWN_PROVIDER = 'unknown'
const HEATMAP_DAYS = 60
const SLOT_HOURS = 2

function accumulator(sample) {
  return {
    turns: 0,
    responses: 0,
    tokens: 0,
    decodeMs: 0,
    tps: [],
    models: new Map(),
  }
}

function addSample(acc, sample) {
  acc.turns += 1
  acc.responses += sample.responses
  acc.tokens += sample.tokens
  acc.decodeMs += sample.decodeMs
  acc.tps.push(sample.tps)
  let model = acc.models.get(sample.model)
  if (model === undefined) {
    model = { model: sample.model, turns: 0, responses: 0, tokens: 0, decodeMs: 0 }
    acc.models.set(sample.model, model)
  }
  model.turns += 1
  model.responses += sample.responses
  model.tokens += sample.tokens
  model.decodeMs += sample.decodeMs
}

function percentile(sorted, fraction) {
  if (sorted.length === 0) return 0
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * fraction) - 1))
  return sorted[index]
}

function finishAcc(acc, totalTokens) {
  const avgTps = acc.decodeMs > 0 ? acc.tokens / (acc.decodeMs / 1000) : 0
  const sorted = [...acc.tps].sort((left, right) => left - right)
  const models = [...acc.models.values()]
    .map(model => ({
      ...model,
      avgTps: model.decodeMs > 0 ? model.tokens / (model.decodeMs / 1000) : 0,
    }))
    .sort((left, right) => right.tokens - left.tokens || left.model.localeCompare(right.model))
  return {
    turns: acc.turns,
    responses: acc.responses,
    tokens: acc.tokens,
    decodeMs: acc.decodeMs,
    avgTps,
    medianTps: percentile(sorted, 0.5),
    p90Tps: percentile(sorted, 0.9),
    minTps: sorted[0] ?? 0,
    maxTps: sorted.at(-1) ?? 0,
    share: totalTokens > 0 ? acc.tokens / totalTokens : 0,
    models,
  }
}

function resolveRange(allSamples, from, to, timeZone) {
  const keys = allSamples
    .map(sample => dateKey(sample.timestamp, timeZone))
    .sort((left, right) => left.localeCompare(right))
  const earliest = keys[0]
  const latest = keys.at(-1)
  let fromKey = normalizeDate(from) ?? earliest ?? dateKey(Date.now(), timeZone)
  let toKey = normalizeDate(to) ?? latest ?? dateKey(Date.now(), timeZone)
  if (fromKey > toKey) [fromKey, toKey] = [toKey, fromKey]
  let fromTs = startOfDate(fromKey, timeZone)
  let toTs = startOfDate(addDays(toKey, 1), timeZone)
  if (fromTs > toTs) [fromTs, toTs] = [toTs, fromTs]
  return {
    from: fromKey,
    to: toKey,
    fromTs,
    toTs,
    timeZone,
    days: Math.max(1, Math.round((toTs - fromTs) / 86_400_000)),
    earliest: earliest ?? null,
    latest: latest ?? null,
  }
}

function normalizeDate(value) {
  if (typeof value !== 'string') return undefined
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (match === null) return undefined
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? value
    : undefined
}

/**
 * Aggregate samples for one requested range and optional provider.
 * @param {readonly any[]} allSamples
 * @param {{ from?: string, to?: string, timeZone: string, provider?: string }} options
 * @returns {any}
 */
export function aggregate(allSamples, options) {
  const timeZone = options.timeZone
  const range = resolveRange(allSamples, options.from, options.to, timeZone)
  const inRange = allSamples.filter(sample => sample.timestamp >= range.fromTs && sample.timestamp < range.toTs)
  const providerFilter = typeof options.provider === 'string' && options.provider !== '' ? options.provider : undefined
  const selected = providerFilter === undefined
    ? inRange
    : inRange.filter(sample => sample.provider === providerFilter)

  const allTokens = inRange.reduce((sum, sample) => sum + sample.tokens, 0)
  const providerAcc = new Map()
  for (const sample of inRange) {
    let acc = providerAcc.get(sample.provider)
    if (acc === undefined) {
      acc = accumulator(sample)
      providerAcc.set(sample.provider, acc)
    }
    addSample(acc, sample)
  }
  const providers = [...providerAcc.entries()]
    .map(([provider, acc]) => ({ provider, ...finishAcc(acc, allTokens) }))
    .sort((left, right) => right.tokens - left.tokens || left.provider.localeCompare(right.provider))

  const totalAcc = {
    turns: 0,
    responses: 0,
    tokens: 0,
    decodeMs: 0,
    tps: [],
    models: new Map(),
  }
  for (const sample of selected) addSample(totalAcc, sample)
  const totals = finishAcc(totalAcc, totalAcc.tokens)
  totals.providers = providerFilter === undefined ? providers.length : 1
  totals.activeDays = new Set(selected.map(sample => dateKey(sample.timestamp, timeZone))).size
  totals.unmeasured = 0

  const requestedKeys = dateKeysBetween(range.from, range.to, 801)
  const rangeTruncated = requestedKeys.length > 800
  const keys = rangeTruncated
    ? [...new Set(selected.map(sample => dateKey(sample.timestamp, timeZone)))].sort((left, right) => left.localeCompare(right))
    : requestedKeys

  const dailyMap = new Map(keys.map(key => [key, { date: key, ts: startOfDate(key, timeZone), providers: {} }]))
  for (const sample of selected) {
    const key = dateKey(sample.timestamp, timeZone)
    let point = dailyMap.get(key)
    if (point === undefined) {
      point = { date: key, ts: startOfDate(key, timeZone), providers: {} }
      dailyMap.set(key, point)
    }
    let acc = point.providers[sample.provider]
    if (acc === undefined) {
      acc = accumulator(sample)
      point.providers[sample.provider] = acc
    }
    addSample(acc, sample)
  }
  const daily = [...dailyMap.values()]
    .sort((left, right) => left.ts - right.ts)
    .map(point => ({
      date: point.date,
      ts: point.ts,
      providers: Object.fromEntries(
        Object.entries(point.providers).map(([provider, acc]) => [provider, finishAcc(acc, acc.tokens)]),
      ),
    }))

  const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, providers: {} }))
  for (const sample of selected) {
    const point = hourly[hourOfDay(sample.timestamp, timeZone)]
    let acc = point.providers[sample.provider]
    if (acc === undefined) {
      acc = accumulator(sample)
      point.providers[sample.provider] = acc
    }
    addSample(acc, sample)
  }
  for (const point of hourly) {
    point.providers = Object.fromEntries(
      Object.entries(point.providers).map(([provider, acc]) => [provider, finishAcc(acc, acc.tokens)]),
    )
  }

  const heatKeys = keys.length > HEATMAP_DAYS ? keys.slice(-HEATMAP_DAYS) : keys
  const heatRows = new Map(heatKeys.map(key => [key, {
    date: key,
    ts: startOfDate(key, timeZone),
    cells: Array.from({ length: 24 / SLOT_HOURS }, () => null),
  }]))
  for (const sample of selected) {
    const key = dateKey(sample.timestamp, timeZone)
    const row = heatRows.get(key)
    if (row === undefined) continue
    const slot = Math.floor(hourOfDay(sample.timestamp, timeZone) / SLOT_HOURS)
    let cell = row.cells[slot]
    if (cell === null) {
      cell = { turns: 0, tokens: 0, decodeMs: 0, tps: [] }
      row.cells[slot] = cell
    }
    cell.turns += 1
    cell.tokens += sample.tokens
    cell.decodeMs += sample.decodeMs
    cell.tps.push(sample.tps)
  }
  const heatmap = {
    slotHours: SLOT_HOURS,
    rows: [...heatRows.values()].sort((left, right) => right.ts - left.ts).map(row => ({
      date: row.date,
      ts: row.ts,
      cells: row.cells.map(cell => cell === null
        ? null
        : {
            turns: cell.turns,
            tokens: cell.tokens,
            decodeMs: cell.decodeMs,
            avgTps: cell.decodeMs > 0 ? cell.tokens / (cell.decodeMs / 1000) : 0,
          }),
    })),
    truncated: keys.length > HEATMAP_DAYS || rangeTruncated,
    shownDays: heatKeys.length,
    totalDays: Math.max(keys.length, range.days),
  }

  return {
    range: {
      from: range.from,
      to: range.to,
      fromTs: range.fromTs,
      toTs: range.toTs,
      timeZone,
      days: range.days,
      earliest: range.earliest,
      latest: range.latest,
    },
    provider: providerFilter ?? null,
    totals,
    providers,
    daily: { points: daily, truncated: rangeTruncated },
    hourly: { points: hourly },
    heatmap,
  }
}

export { UNKNOWN_PROVIDER }
