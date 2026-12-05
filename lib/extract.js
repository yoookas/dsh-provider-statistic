/**
 * Fold one persisted Session log into per-turn throughput samples and
 * per-request latency/reliability samples.
 *
 * A TPS sample is one turn grouped by provider/model: output tokens across
 * that turn's measured messages divided by their summed generation windows.
 * A request sample is one model response or one failed model attempt; it
 * carries the TTFT (step start → first token) and, for failed attempts, the
 * provider's error code. The two arrays share provider attribution from the
 * latest request header/context.
 */

import { firstTokenTime } from './stream.js'

const UNKNOWN_PROVIDER = 'unknown'
const UNKNOWN_MODEL = ''
const MAX_PLAUSIBLE_TPS = 100_000
const MIN_DECODE_MS = 1
const MIN_TTFT_MS = 0

/**
 * @typedef {object} TpsSample
 * @property {number} timestamp
 * @property {string} provider
 * @property {string} model
 * @property {number} tps
 * @property {number} tokens
 * @property {number} decodeMs
 * @property {number} responses
 *
 * @typedef {object} RequestSample
 * @property {number} timestamp
 * @property {string} provider
 * @property {string} model
 * @property {boolean} error
 * @property {string} [code]
 * @property {number} [ttftMs]
 */

/**
 * Read the last finish chunk of an attempt stream.
 * @param {readonly any[]} stream
 * @returns {any | undefined}
 */
function finishOf(stream) {
  if (!Array.isArray(stream)) return undefined
  for (let index = stream.length - 1; index >= 0; index -= 1) {
    const record = stream[index]
    if (record?.type === 'chunk' && record.chunk?.type === 'finish') return record.chunk.reason
  }
  return undefined
}

/**
 * @param {readonly any[]} events - events from the inherited cut onward
 * @returns {{ samples: TpsSample[], requests: RequestSample[], stats: Record<string, number> }}
 */
export function extractSamples(events) {
  /** @type {Map<number, { startedAt: number | undefined, groups: Map<string, { provider: string, model: string, tokens: number, decodeMs: number, responses: number, startedAt: number | undefined }> }>} */
  const turns = new Map()
  /** @type {Map<string, number>} */
  const stepStarts = new Map()
  /** @type {Map<number, number>} */
  const turnStarts = new Map()
  /** @type {RequestSample[]} */
  const requests = []
  let provider = UNKNOWN_PROVIDER
  let model = UNKNOWN_MODEL
  let responses = 0
  let measuredResponses = 0
  let noUsage = 0
  let noTiming = 0
  let interrupted = 0
  let invalid = 0
  let attempts = 0
  let abortedAttempts = 0
  let incompleteAttempts = 0
  let otherAttempts = 0
  let ttftMeasured = 0

  const requestTimestamp = (turn, step, fallback) => stepStarts.get(`${turn}:${step}`)
    ?? turnStarts.get(turn)
    ?? fallback

  for (const event of events) {
    if (event === null || typeof event !== 'object') continue
    const data = event.data
    if (data === null || typeof data !== 'object') continue
    switch (event.type) {
      case 'request/header': {
        const config = data.header?.config
        if (config !== null && typeof config === 'object') {
          if (typeof config.provider === 'string' && config.provider !== '') provider = config.provider
          model = typeof config.model === 'string' ? config.model : UNKNOWN_MODEL
        }
        break
      }
      case 'request/context': {
        if (typeof data.provider === 'string' && data.provider !== '') provider = data.provider
        if (typeof data.model === 'string') model = data.model
        break
      }
      case 'turn/start': {
        if (Number.isFinite(event.time)) turnStarts.set(data.turn, event.time)
        break
      }
      case 'step/start': {
        if (Number.isFinite(event.time)) stepStarts.set(`${data.turn}:${data.step}`, event.time)
        break
      }
      case 'step/end': {
        stepStarts.delete(`${data.turn}:${data.step}`)
        break
      }
      case 'assistant/message': {
        responses += 1
        const stepStart = stepStarts.get(`${data.turn}:${data.step}`)
        const first = firstTokenTime(data.stream)
        let ttftMs
        if (Number.isFinite(stepStart) && Number.isFinite(first) && first >= stepStart) {
          const measured = first - stepStart
          if (measured >= MIN_TTFT_MS) {
            ttftMs = measured
            ttftMeasured += 1
          }
        }
        const timestamp = requestTimestamp(data.turn, data.step, event.time)
        requests.push({
          timestamp: Number.isFinite(timestamp) ? timestamp : event.time,
          provider: provider || UNKNOWN_PROVIDER,
          model: model || UNKNOWN_MODEL,
          error: false,
          ...ttftMs === undefined ? {} : { ttftMs },
        })

        if (data.interrupted === true) {
          interrupted += 1
          break
        }
        const usage = data.usage
        const outputTokens = usage !== null && typeof usage === 'object' ? usage.outputTokens : undefined
        if (!Number.isFinite(outputTokens) || outputTokens <= 0) {
          noUsage += 1
          break
        }
        const startedAt = turnStarts.get(data.turn) ?? stepStart
        if (!Number.isFinite(first) || !Number.isFinite(event.time) || event.time <= first) {
          noTiming += 1
          break
        }
        const decodeMs = event.time - first
        if (decodeMs < MIN_DECODE_MS) {
          noTiming += 1
          break
        }
        const tps = outputTokens / (decodeMs / 1000)
        if (!Number.isFinite(tps) || tps <= 0 || tps > MAX_PLAUSIBLE_TPS) {
          invalid += 1
          break
        }
        measuredResponses += 1
        const turn = data.turn
        let entry = turns.get(turn)
        if (entry === undefined) {
          entry = { startedAt: turnStarts.get(turn), groups: new Map() }
          turns.set(turn, entry)
        }
        if (entry.startedAt === undefined && startedAt !== undefined) entry.startedAt = startedAt
        const key = `${provider}\u0000${model}`
        let group = entry.groups.get(key)
        if (group === undefined) {
          group = { provider, model, tokens: 0, decodeMs: 0, responses: 0, startedAt }
          entry.groups.set(key, group)
        }
        group.tokens += outputTokens
        group.decodeMs += decodeMs
        group.responses += 1
        if (group.startedAt === undefined && startedAt !== undefined) group.startedAt = startedAt
        break
      }
      case 'assistant/attempt': {
        attempts += 1
        const reason = finishOf(data.stream)
        if (reason === undefined) {
          incompleteAttempts += 1
          break
        }
        if (reason.kind === 'aborted') {
          abortedAttempts += 1
          break
        }
        if (reason.kind !== 'error') {
          otherAttempts += 1
          break
        }
        const timestamp = requestTimestamp(data.turn, data.step, event.time)
        requests.push({
          timestamp: Number.isFinite(timestamp) ? timestamp : event.time,
          provider: provider || UNKNOWN_PROVIDER,
          model: model || UNKNOWN_MODEL,
          error: true,
          code: typeof reason.failure?.code === 'string' && reason.failure.code !== ''
            ? reason.failure.code
            : 'UNKNOWN',
        })
        break
      }
      default:
        break
    }
  }

  /** @type {TpsSample[]} */
  const samples = []
  for (const entry of turns.values()) {
    for (const group of entry.groups.values()) {
      if (group.tokens <= 0 || group.decodeMs <= 0) continue
      const tps = group.tokens / (group.decodeMs / 1000)
      if (!Number.isFinite(tps) || tps <= 0 || tps > MAX_PLAUSIBLE_TPS) continue
      const timestamp = group.startedAt ?? entry.startedAt
      if (!Number.isFinite(timestamp)) continue
      samples.push({
        timestamp,
        provider: group.provider || UNKNOWN_PROVIDER,
        model: group.model || UNKNOWN_MODEL,
        tps,
        tokens: group.tokens,
        decodeMs: group.decodeMs,
        responses: group.responses,
      })
    }
  }

  const errors = requests.filter(request => request.error).length
  return {
    samples,
    requests,
    stats: {
      responses,
      measuredResponses,
      noUsage,
      noTiming,
      interrupted,
      invalid,
      attempts,
      abortedAttempts,
      incompleteAttempts,
      otherAttempts,
      requests: requests.length,
      errors,
      ttftMeasured,
      turns: samples.length,
    },
  }
}
