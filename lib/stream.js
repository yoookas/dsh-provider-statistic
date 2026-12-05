/**
 * Timed assistant-stream readers.
 *
 * The durable `assistant/message` event carries a compact stream whose text,
 * reasoning, and tool-call deltas are packed into runs. A run starts at
 * `time0`; each later member's time is the previous member's time plus the
 * corresponding gap in `dt`. This mirrors the Harness trajectory's own
 * first-token reader so the dashboard reports the same tok/s figure.
 */

/**
 * Time of the first model output token in one compact stream.
 * @param {readonly any[]} stream - compact `AssistantStreamRecord[]`.
 * @returns {number | undefined} epoch milliseconds, or undefined when the
 *   stream carries no token delta.
 */
export function firstTokenTime(stream) {
  if (!Array.isArray(stream)) return undefined
  let first
  for (const record of stream) {
    if (record === null || typeof record !== 'object') continue
    const time = record.type === 'chunk'
      ? (isTokenChunk(record.chunk) ? record.time : undefined)
      : runFirstTokenTime(record)
    if (typeof time === 'number' && Number.isFinite(time) && (first === undefined || time < first)) first = time
  }
  return first
}

/**
 * Whether a raw chunk is the model's first output token.
 * @param {any} chunk
 * @returns {boolean}
 */
function isTokenChunk(chunk) {
  if (chunk === null || typeof chunk !== 'object') return false
  switch (chunk.type) {
    case 'text-delta':
    case 'reasoning-delta':
      return typeof chunk.text === 'string' && chunk.text !== ''
    case 'tool-call-delta':
      return typeof chunk.argumentsDelta === 'string'
        ? chunk.argumentsDelta !== '' || chunk.name !== undefined
        : chunk.name !== undefined
    default:
      return false
  }
}

/**
 * First qualifying member time inside one packed delta run.
 * @param {any} run
 * @returns {number | undefined}
 */
function runFirstTokenTime(run) {
  if (run.type === 'tool-call-chunks' && run.name !== undefined) {
    return typeof run.time0 === 'number' ? run.time0 : undefined
  }
  const fragments = run.type === 'tool-call-chunks'
    ? run.args
    : run.type === 'text-chunks' || run.type === 'reasoning-chunks'
      ? run.texts
      : undefined
  if (!Array.isArray(fragments) || fragments.length === 0) return undefined
  if (typeof run.time0 !== 'number' || !Number.isFinite(run.time0)) return undefined
  const dt = Array.isArray(run.dt) ? run.dt : []
  let time = run.time0
  for (let index = 0; index < fragments.length; index += 1) {
    if (index > 0) {
      const gap = dt[index - 1]
      if (typeof gap !== 'number' || !Number.isFinite(gap)) return undefined
      time += gap
    }
    if (typeof fragments[index] === 'string' && fragments[index] !== '') return time
  }
  return undefined
}
