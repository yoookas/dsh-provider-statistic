/**
 * Fast path for the shipped JSONL persistence backend.
 *
 * `sessionPersistence.open().read()` validates and deep-freezes every event.
 * That is the right contract for resuming work, but far more than this
 * read-only aggregate needs: a first scan can spend a minute on a large home.
 * When the snapshot names a materialized current-format `.jsonl.zstd`
 * artifact, decompress it asynchronously and parse the envelope directly.
 * Any anomaly returns `null`, and the store falls back to the persistence
 * handle so unusual or historical logs stay correct.
 */

import { readFile } from 'node:fs/promises'
import { promisify } from 'node:util'
import { zstdDecompress } from 'node:zlib'

const decompress = promisify(zstdDecompress)

/**
 * Read one stored Session log without the persistence validation pass.
 * @param {any} snapshot - `SessionPersistenceSnapshot` from `list()`.
 * @returns {Promise<any[] | null>} events from the post-fork cut, or null to
 *   request the contract-compliant handle path.
 */
export async function readJsonlSnapshot(snapshot) {
  const location = snapshot?.location
  if (location?.kind !== 'jsonl' || typeof location.path !== 'string' || !location.path.endsWith('.jsonl.zstd')) {
    return null
  }
  if (snapshot.header?.version !== 4) return null
  let text
  try {
    text = (await decompress(await readFile(location.path))).toString('utf8')
  } catch {
    return null
  }
  const lines = text.split('\n')
  let header
  const events = []
  for (const line of lines) {
    if (line === '') continue
    let record
    try {
      record = JSON.parse(line)
    } catch {
      return null
    }
    if (record === null || typeof record !== 'object') return null
    if (record.type === 'session') {
      if (header === undefined) header = record
      continue
    }
    if (typeof record.seq !== 'number' || typeof record.time !== 'number'
      || typeof record.type !== 'string' || record.data === undefined) {
      return null
    }
    events.push(record)
  }
  if (header?.id !== snapshot.header.id) return null
  if (header.version !== 4) return null
  if (header.isSeeded === true) {
    let cut = -1
    for (let index = events.length - 1; index >= 0; index -= 1) {
      const event = events[index]
      if (event.type === 'session/end-seed' && event.data?.inherited === true) {
        cut = index
        break
      }
    }
    if (cut === -1) return null
    return events.slice(cut + 1)
  }
  return events
}
