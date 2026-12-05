/**
 * Fold one persisted Session log into per-turn throughput samples.
 *
 * A sample is one turn grouped by model provider/model. Its tok/s is the sum
 * of output tokens across that turn's measured assistant messages divided by
 * the sum of their generation windows (first output token to settlement), so a
 * multi-step turn contributes one observation rather than one per step. This
 * matches the Harness trajectory's per-response formula while making every
 * user turn count equally in provider aggregates.
 */

import { firstTokenTime } from './stream.js'

const UNKNOWN_PROVIDER = 'unknown'
const UNKNOWN_MODEL = ''
const MAX_PLAUSIBLE_TPS = 100_000
const MIN_DECODE_MS = 1

/**
 * @typedef {object} TpsSample
 * @property {number} timestamp - turn start (fallback: first step/token)
 * @property {string} provider
 * @property {string} model
 * @property {number} tps
 * @property {number} tokens
 * @property {number} decodeMs
 * @property {number} responses
 */

/**
 * @param {readonly any[]} events - events from the inherited cut onward
 * @returns {{ samples: TpsSample[], stats: Record<string, number> }}
 */
export function extractSamples(events) {
  /** @type {Map<number, { startedAt: number | undefined, groups: Map<string, { provider: string, model: string, tokens: number, decodeMs: number, responses: number, startedAt: number | undefined }> }>} */
  const turns = new Map()
  /** @type {Map<string, number>} */
  const stepStarts = new Map()
  /** @type {Map<number, number>} */
  const turnStarts = new Map()
  let provider = UNKNOWN_PROVIDER
  let model = UNKNOWN_MODEL
  let responses = 0
  let measuredResponses = 0
  let noUsage = 0
  let noTiming = 0
  let interrupted = 0
  let invalid = 0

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
        const startedAt = turnStarts.get(data.turn) ?? stepStarts.get(`${data.turn}:${data.step}`)
        const first = firstTokenTime(data.stream)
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

  return {
    samples,
    stats: {
      responses,
      measuredResponses,
      noUsage,
      noTiming,
      interrupted,
      invalid,
      turns: samples.length,
    },
  }
}
