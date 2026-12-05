import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { ProviderStore } from '../lib/store.js'

const root = process.env.DSH_SESSIONS_DIR ?? '/root/.dsh/sessions'
const files = []
const walk = dir => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const target = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(target)
    else if (entry.name.endsWith('.jsonl.zstd')) files.push(target)
  }
}
walk(root)
const records = files.map(file => {
  const stat = fs.statSync(file)
  const text = zlib.zstdDecompressSync(fs.readFileSync(file)).toString('utf8')
  const lines = text.trim().split('\n').map(line => JSON.parse(line))
  const header = lines.find(line => line.type === 'session')
  const events = lines.filter(line => typeof line.seq === 'number')
  return { file, header, events, revision: `${stat.size}:${stat.mtimeMs}` }
})
const snapshots = records.map(record => ({ header: record.header, revision: record.revision }))
const byId = new Map(records.map(record => [record.header.id, record]))
const persistence = {
  async list() { return snapshots },
  async open(id) {
    const record = byId.get(id)
    if (record === undefined) throw new Error(`missing ${id}`)
    return {
      id,
      header: record.header,
      inheritedEventCount: 0,
      access: 'read',
      async read() { return { eventState: 'detached', events: record.events } },
      async close() {},
    }
  },
}
const logger = { warn: (...args) => console.warn(...args) }
const ctx = { get: name => name === 'sessionPersistence' ? persistence : undefined, logger }
const store = new ProviderStore(ctx, { concurrency: 6 })
const started = Date.now()
await store.refresh()
console.log('scan ms', Date.now() - started, store.status())
const result = store.query({ timeZone: 'Asia/Shanghai' })
console.log('status', result.status, 'range', result.range, 'totals', {
  turns: result.totals.turns,
  requests: result.totals.requests,
  successes: result.totals.successes,
  errors: result.totals.errors,
  errorRate: result.totals.errorRate,
  ttftAvgMs: result.totals.ttftAvgMs,
  ttftP90Ms: result.totals.ttftP90Ms,
  tokens: result.totals.tokens,
  avgTps: result.totals.avgTps,
  providers: result.totals.providers,
  days: result.totals.activeDays,
})
console.log('providers', result.providers.map(p => ({
  provider: p.provider, turns: p.turns, requests: p.requests, errors: p.errors,
  errorRate: Math.round(p.errorRate*1000)/10, ttft: Math.round(p.ttftAvgMs), ttftP90: Math.round(p.ttftP90Ms),
  tokens: p.tokens, avg: Math.round(p.avgTps*10)/10, median: Math.round(p.medianTps*10)/10,
})))
console.log('daily points', result.daily.points.length, 'heat rows', result.heatmap.rows.length)
const filtered = store.query({ timeZone: 'Asia/Shanghai', provider: result.providers[0]?.provider, from: result.range.from, to: result.range.to })
console.log('filtered', filtered.provider, filtered.totals.turns, filtered.totals.avgTps)
