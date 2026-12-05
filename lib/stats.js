/**
 * Pure aggregation over per-turn TPS samples and per-request TTFT/error
 * samples. No I/O and no host services, so the same functions can be
 * exercised against fixture sessions.
 */

import { addDays, dateKey, dateKeysBetween, hourOfDay, startOfDate } from './timezone.js'

const UNKNOWN_PROVIDER = 'unknown'
const HEATMAP_DAYS = 60
const SLOT_HOURS = 2
const TOP_ERROR_CODES = 5

function tpsAccumulator() {
  return {
    turns: 0,
    responses: 0,
    tokens: 0,
    decodeMs: 0,
    tps: [],
    models: new Map(),
  }
}

function addTpsSample(acc, sample) {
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

function requestAccumulator() {
  return {
    requests: 0,
    errors: 0,
    ttft: [],
    errorCodes: new Map(),
  }
}

function addRequestSample(acc, sample) {
  acc.requests += 1
  if (sample.error === true) {
    acc.errors += 1
    const code = typeof sample.code === 'string' && sample.code !== '' ? sample.code : 'UNKNOWN'
    acc.errorCodes.set(code, (acc.errorCodes.get(code) ?? 0) + 1)
    return
  }
  if (Number.isFinite(sample.ttftMs) && sample.ttftMs >= 0) acc.ttft.push(sample.ttftMs)
}

function percentile(sorted, fraction) {
  if (sorted.length === 0) return 0
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * fraction) - 1))
  return sorted[index]
}

function finishTpsAcc(acc, totalTokens) {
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

function finishRequestAcc(acc) {
  const sorted = [...acc.ttft].sort((left, right) => left - right)
  const totalTtft = sorted.reduce((sum, value) => sum + value, 0)
  const errorCodes = [...acc.errorCodes.entries()]
    .map(([code, count]) => ({ code, count }))
    .sort((left, right) => right.count - left.count || left.code.localeCompare(right.code))
    .slice(0, TOP_ERROR_CODES)
  return {
    requests: acc.requests,
    successes: acc.requests - acc.errors,
    errors: acc.errors,
    errorRate: acc.requests > 0 ? acc.errors / acc.requests : 0,
    ttftMeasured: sorted.length,
    ttftAvgMs: sorted.length > 0 ? totalTtft / sorted.length : 0,
    ttftMedianMs: percentile(sorted, 0.5),
    ttftP90Ms: percentile(sorted, 0.9),
    errorCodes,
  }
}

function providerEntry() {
  return { tps: tpsAccumulator(), request: requestAccumulator() }
}

function addTpsTo(entry, sample) {
  addTpsSample(entry.tps, sample)
}

function addRequestTo(entry, sample) {
  addRequestSample(entry.request, sample)
}

function finishEntry(entry, totalTokens) {
  return {
    ...finishTpsAcc(entry.tps, totalTokens),
    ...finishRequestAcc(entry.request),
  }
}

function resolveRange(samples, requests, from, to, timeZone) {
  const timestamps = []
  for (const sample of samples) if (Number.isFinite(sample.timestamp)) timestamps.push(sample.timestamp)
  for (const request of requests) if (Number.isFinite(request.timestamp)) timestamps.push(request.timestamp)
  const keys = [...new Set(timestamps.map(timestamp => dateKey(timestamp, timeZone)))]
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
 * Aggregate one range.
 * @param {readonly any[]} allSamples - per-turn TPS samples.
 * @param {readonly any[]} allRequests - per-request TTFT/error samples.
 * @param {{ from?: string, to?: string, timeZone: string, provider?: string }} options
 * @returns {any}
 */
export function aggregate(allSamples, allRequests, options) {
  const timeZone = options.timeZone
  const range = resolveRange(allSamples, allRequests, options.from, options.to, timeZone)
  const inRangeSamples = allSamples.filter(sample => sample.timestamp >= range.fromTs && sample.timestamp < range.toTs)
  const inRangeRequests = allRequests.filter(request => request.timestamp >= range.fromTs && request.timestamp < range.toTs)
  const providerFilter = typeof options.provider === 'string' && options.provider !== '' ? options.provider : undefined
  const selectedSamples = providerFilter === undefined
    ? inRangeSamples
    : inRangeSamples.filter(sample => sample.provider === providerFilter)
  const selectedRequests = providerFilter === undefined
    ? inRangeRequests
    : inRangeRequests.filter(request => request.provider === providerFilter)

  const allTokens = inRangeSamples.reduce((sum, sample) => sum + sample.tokens, 0)
  const providerMap = new Map()
  const entryFor = provider => {
    let entry = providerMap.get(provider)
    if (entry === undefined) {
      entry = providerEntry()
      providerMap.set(provider, entry)
    }
    return entry
  }
  for (const sample of inRangeSamples) addTpsTo(entryFor(sample.provider), sample)
  for (const request of inRangeRequests) addRequestTo(entryFor(request.provider), request)
  const providers = [...providerMap.entries()]
    .map(([provider, entry]) => ({ provider, ...finishEntry(entry, allTokens) }))
    .sort((left, right) => right.tokens - left.tokens
      || right.requests - left.requests
      || left.provider.localeCompare(right.provider))

  const totalEntry = providerEntry()
  for (const sample of selectedSamples) addTpsTo(totalEntry, sample)
  for (const request of selectedRequests) addRequestTo(totalEntry, request)
  const totals = {
    ...finishEntry(totalEntry, totalEntry.tps.tokens),
    providers: providerFilter === undefined ? providers.length : 1,
    activeDays: new Set([
      ...selectedSamples.map(sample => dateKey(sample.timestamp, timeZone)),
      ...selectedRequests.map(request => dateKey(request.timestamp, timeZone)),
    ]).size,
  }

  const requestedKeys = dateKeysBetween(range.from, range.to, 801)
  const rangeTruncated = requestedKeys.length > 800
  const selectedTimestamps = [
    ...selectedSamples.map(sample => sample.timestamp),
    ...selectedRequests.map(request => request.timestamp),
  ]
  const keys = rangeTruncated
    ? [...new Set(selectedTimestamps.map(timestamp => dateKey(timestamp, timeZone)))].sort((left, right) => left.localeCompare(right))
    : requestedKeys

  const dailyMap = new Map(keys.map(key => [key, { date: key, ts: startOfDate(key, timeZone), providers: new Map() }]))
  for (const sample of selectedSamples) {
    const point = dailyMap.get(dateKey(sample.timestamp, timeZone))
    if (point === undefined) continue
    let entry = point.providers.get(sample.provider)
    if (entry === undefined) {
      entry = providerEntry()
      point.providers.set(sample.provider, entry)
    }
    addTpsTo(entry, sample)
  }
  for (const request of selectedRequests) {
    const point = dailyMap.get(dateKey(request.timestamp, timeZone))
    if (point === undefined) continue
    let entry = point.providers.get(request.provider)
    if (entry === undefined) {
      entry = providerEntry()
      point.providers.set(request.provider, entry)
    }
    addRequestTo(entry, request)
  }
  const daily = [...dailyMap.values()]
    .sort((left, right) => left.ts - right.ts)
    .map(point => ({
      date: point.date,
      ts: point.ts,
      providers: Object.fromEntries(
        [...point.providers.entries()].map(([provider, entry]) => [provider, finishEntry(entry, entry.tps.tokens)]),
      ),
    }))

  const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, providers: {} }))
  for (const sample of selectedSamples) {
    const point = hourly[hourOfDay(sample.timestamp, timeZone)]
    let entry = point.providers[sample.provider]
    if (entry === undefined) {
      entry = tpsAccumulator()
      point.providers[sample.provider] = entry
    }
    addTpsSample(entry, sample)
  }
  for (const point of hourly) {
    point.providers = Object.fromEntries(
      Object.entries(point.providers).map(([provider, acc]) => [provider, finishTpsAcc(acc, acc.tokens)]),
    )
  }

  const heatKeys = keys.length > HEATMAP_DAYS ? keys.slice(-HEATMAP_DAYS) : keys
  const heatRows = new Map(heatKeys.map(key => [key, {
    date: key,
    ts: startOfDate(key, timeZone),
    cells: Array.from({ length: 24 / SLOT_HOURS }, () => null),
  }]))
  for (const sample of selectedSamples) {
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
