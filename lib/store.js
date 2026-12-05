/**
 * Session-log scan cache for the provider statistics dashboard. One scan lists the durable
 * Session store, re-reads only sessions whose opaque revision changed, folds
 * new logs into per-turn samples, and publishes an atomically swapped cache.
 */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { extractSamples } from './extract.js'
import { readJsonlSnapshot } from './read-fast.js'
import { aggregate } from './stats.js'
import { dateKey, normalizeTimeZone } from './timezone.js'

const DEFAULT_CONCURRENCY = 6
const DEFAULT_STALE_MS = 60_000
const CACHE_VERSION = 3

export class ProviderStore {
  /**
   * @param {import('@deepseek-ai/cordis').Context} ctx
   * @param {{ concurrency?: number, staleMs?: number }} [config]
   */
  constructor(ctx, config = {}) {
    this.ctx = ctx
    this.concurrency = clampInteger(config.concurrency, 1, 16, DEFAULT_CONCURRENCY)
    this.staleMs = clampInteger(config.staleMs, 5_000, 3_600_000, DEFAULT_STALE_MS)
    /** @type {Map<string, { revision: string, samples: any[], requests: any[], stats: any, header: any }>} */
    this.cache = new Map()
    /** @type {any[]} */
    this.samples = []
    /** @type {any[]} */
    this.requests = []
    this.phase = 'idle'
    this.dataReady = false
    this.startedAt = undefined
    this.finishedAt = undefined
    this.durationMs = undefined
    this.error = undefined
    this.failed = 0
    this.progress = { scanned: 0, total: 0, cached: 0, failed: 0 }
    /** @type {Promise<void> | undefined} */
    this.scanPromise = undefined
    /** @type {Map<string, any> | undefined} */
    this.diskCache = undefined
    this.diskCacheLoaded = false
    this.diskCachePath = undefined
  }

  get hasData() {
    return this.dataReady
  }

  status() {
    return {
      status: this.phase === 'idle' ? 'idle' : this.phase,
      phase: this.phase,
      progress: { ...this.progress },
      hasData: this.hasData,
      generatedAt: this.finishedAt ?? null,
      durationMs: this.durationMs ?? null,
      error: this.error ?? null,
    }
  }

  /**
   * Start a scan when one is not already running.
   * @param {boolean} force - accepted for call-site clarity; a running scan is shared.
   * @returns {Promise<void>}
   */
  refresh(force = false) {
    if (this.scanPromise !== undefined) return this.scanPromise
    void force
    this.phase = 'scanning'
    this.startedAt = Date.now()
    this.error = undefined
    const run = this.#scan()
      .catch(error => {
        this.error = error instanceof Error ? error.message : String(error)
        this.ctx.logger?.warn?.(`dsh-provider-statistic: session scan failed: ${this.error}`)
      })
      .finally(() => {
        this.phase = this.error === undefined ? 'ready' : (this.hasData ? 'ready' : 'error')
        this.finishedAt = Date.now()
        this.durationMs = this.finishedAt - this.startedAt
        this.scanPromise = undefined
      })
    this.scanPromise = run
    return run
  }

  async #scan() {
    await this.#loadDiskCache()
    const persistence = this.ctx.get('sessionPersistence')
    if (persistence === undefined || typeof persistence.list !== 'function') {
      throw new Error('session persistence is not available')
    }
    const snapshots = await persistence.list()
    const total = Array.isArray(snapshots) ? snapshots.length : 0
    this.progress = { scanned: 0, total, cached: 0, failed: 0 }
    const next = new Map()
    const active = new Set()
    let cursor = 0
    let failed = 0
    let cached = 0
    let logged = 0
    const dirty = { value: false }

    const worker = async () => {
      while (true) {
        const index = cursor
        cursor += 1
        if (index >= total) return
        const snapshot = snapshots[index]
        const id = snapshot?.header?.id
        if (typeof id !== 'string' || id === '') continue
        active.add(id)
        const revision = snapshot.revision === undefined ? '' : String(snapshot.revision)
        const previous = this.cache.get(id) ?? this.diskCache?.get(id)
        if (previous !== undefined && revision !== '' && previous.revision === revision) {
          next.set(id, previous)
          cached += 1
          this.progress = { scanned: next.size, total, cached, failed }
          continue
        }
        let handle
        try {
          let events = await readJsonlSnapshot(snapshot)
          if (events === null) {
            handle = await persistence.open(id, 'read')
            const offset = Number.isSafeInteger(handle.inheritedEventCount) ? handle.inheritedEventCount : 0
            const page = await handle.read(offset)
            events = Array.isArray(page?.events) ? page.events : []
          }
          const extracted = extractSamples(events)
          dirty.value = true
          next.set(id, {
            revision,
            samples: extracted.samples,
            requests: extracted.requests,
            stats: extracted.stats,
            header: {
              id,
              createdAt: snapshot.header.createdAt,
              cwd: snapshot.header.cwd,
              origin: snapshot.header.origin,
              agentPreset: snapshot.header.agentPreset,
            },
          })
        } catch (error) {
          failed += 1
          if (logged < 5) {
            logged += 1
            const message = error instanceof Error ? error.message : String(error)
            this.ctx.logger?.warn?.(`dsh-provider-statistic: skipped session ${id}: ${message}`)
          }
          if (previous !== undefined) next.set(id, previous)
        } finally {
          if (handle !== undefined) {
            try { await handle.close() } catch { /* the read already settled */ }
          }
          this.progress = { scanned: next.size, total, cached, failed }
        }
      }
    }

    const workers = Array.from({ length: Math.min(this.concurrency, Math.max(1, total)) }, () => worker())
    await Promise.all(workers)
    for (const id of this.cache.keys()) {
      if (!active.has(id)) {
        this.cache.delete(id)
        dirty.value = true
      }
    }
    this.cache = next
    this.failed = failed
    this.progress = { scanned: next.size, total, cached, failed }
    this.samples = [...next.values()].flatMap(entry => entry.samples)
    this.requests = [...next.values()].flatMap(entry => entry.requests)
    this.dataReady = true
    if (this.diskCache !== undefined && [...this.diskCache.keys()].some(id => !next.has(id))) dirty.value = true
    if (dirty.value) void this.#saveDiskCache(next)
  }

  async #loadDiskCache() {
    if (this.diskCacheLoaded) return
    this.diskCacheLoaded = true
    const home = this.ctx.get('dshHomePath')
    if (typeof home !== 'function') return
    try {
      this.diskCachePath = join(String(home('cache', 'dsh-provider-statistic')), `scan-v${CACHE_VERSION}.json`)
      const parsed = JSON.parse(await readFile(this.diskCachePath, 'utf8'))
      if (parsed?.version !== CACHE_VERSION || parsed?.sessions === null || typeof parsed.sessions !== 'object') return
      const entries = new Map()
      for (const [id, entry] of Object.entries(parsed.sessions)) {
        if (entry !== null && typeof entry === 'object'
          && typeof entry.revision === 'string'
          && Array.isArray(entry.samples)
          && Array.isArray(entry.requests)
          && entry.stats !== null && typeof entry.stats === 'object') {
          entries.set(id, entry)
        }
      }
      this.diskCache = entries
    } catch {
      // A missing or malformed cache is just a cold scan.
    }
  }

  async #saveDiskCache(entries) {
    if (this.diskCachePath === undefined) return
    const sessions = {}
    for (const [id, entry] of entries) sessions[id] = entry
    const body = JSON.stringify({ version: CACHE_VERSION, sessions })
    const temporary = `${this.diskCachePath}.${process.pid}.${Date.now()}.tmp`
    try {
      await mkdir(dirname(this.diskCachePath), { recursive: true })
      await writeFile(temporary, body, 'utf8')
      await rename(temporary, this.diskCachePath)
    } catch (error) {
      this.ctx.logger?.warn?.(`dsh-provider-statistic: could not write scan cache: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * Read the cache, starting a refresh when it is missing or stale.
   * @param {{ from?: string, to?: string, timeZone?: string, provider?: string, force?: boolean }} request
   */
  query(request) {
    const stale = this.finishedAt === undefined || Date.now() - this.finishedAt > this.staleMs
    if ((request.force === true || stale) && this.scanPromise === undefined) {
      void this.refresh(request.force === true)
    }
    const timeZone = normalizeTimeZone(request.timeZone)
    if (this.phase === 'scanning' && !this.hasData) {
      return { status: 'scanning', ...this.status(), timeZone }
    }
    if (!this.hasData) {
      return { status: this.phase === 'error' ? 'error' : 'scanning', ...this.status(), timeZone }
    }
    const data = aggregate(this.samples, this.requests, {
      from: request.from,
      to: request.to,
      timeZone,
      provider: request.provider,
    })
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
    let requests = 0
    let errors = 0
    let ttftMeasured = 0
    for (const entry of this.cache.values()) {
      responses += entry.stats.responses ?? 0
      measuredResponses += entry.stats.measuredResponses ?? 0
      noUsage += entry.stats.noUsage ?? 0
      noTiming += entry.stats.noTiming ?? 0
      interrupted += entry.stats.interrupted ?? 0
      invalid += entry.stats.invalid ?? 0
      attempts += entry.stats.attempts ?? 0
      abortedAttempts += entry.stats.abortedAttempts ?? 0
      incompleteAttempts += entry.stats.incompleteAttempts ?? 0
      otherAttempts += entry.stats.otherAttempts ?? 0
      requests += entry.stats.requests ?? 0
      errors += entry.stats.errors ?? 0
      ttftMeasured += entry.stats.ttftMeasured ?? 0
    }
    let minTimestamp = Infinity
    let maxTimestamp = -Infinity
    for (const sample of this.samples) {
      if (sample.timestamp < minTimestamp) minTimestamp = sample.timestamp
      if (sample.timestamp > maxTimestamp) maxTimestamp = sample.timestamp
    }
    for (const request of this.requests) {
      if (request.timestamp < minTimestamp) minTimestamp = request.timestamp
      if (request.timestamp > maxTimestamp) maxTimestamp = request.timestamp
    }
    const hasTimestamps = Number.isFinite(minTimestamp) && Number.isFinite(maxTimestamp)
    const earliest = hasTimestamps ? dateKey(minTimestamp, timeZone) : null
    const latest = hasTimestamps ? dateKey(maxTimestamp, timeZone) : null
    return {
      status: 'ready',
      refreshing: this.phase === 'scanning',
      warning: this.error ?? null,
      generatedAt: this.finishedAt ?? Date.now(),
      scan: {
        sessions: this.cache.size,
        failed: this.failed,
        durationMs: this.durationMs ?? 0,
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
        requests,
        errors,
        errorRate: requests > 0 ? errors / requests : 0,
        ttftMeasured,
        coverage: responses > 0 ? measuredResponses / responses : 0,
        earliest,
        latest,
      },
      timeZone,
      ...data,
    }
  }
}

function clampInteger(value, min, max, fallback) {
  if (!Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.floor(value)))
}
