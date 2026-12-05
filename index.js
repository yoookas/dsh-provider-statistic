/**
 * Host half of `dsh-provider-statistic`: scans durable Session logs for
 * per-turn decode throughput, per-request TTFT, and model-attempt error rates,
 * then serves one compact aggregation to the browser panel.
 */

import { ProviderStore } from './lib/store.js'

export const inject = ['webServer', 'sessionPersistence']

const ROUTE = '/api/dsh-provider-statistic'

/**
 * Register the read-only statistics endpoint while the plugin is active.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{ concurrency?: number, staleMs?: number }} [config]
 */
export function apply(ctx, config = {}) {
  const store = new ProviderStore(ctx, config ?? {})
  const dispose = ctx.webServer.register({
    kind: 'prefix',
    path: ROUTE,
    handler: async (req, res) => {
      try {
        if (req.method !== 'GET') {
          sendJson(res, 405, { status: 'error', error: 'method not allowed' }, { allow: 'GET' })
          return
        }
        const url = new URL(req.url ?? '/', 'http://localhost')
        if (url.pathname === `${ROUTE}/status`) {
          sendJson(res, 200, store.status())
          return
        }
        if (url.pathname !== `${ROUTE}/query`) {
          sendJson(res, 404, { status: 'error', error: 'not found' })
          return
        }
        const request = {
          from: cleanDate(url.searchParams.get('from')),
          to: cleanDate(url.searchParams.get('to')),
          timeZone: cleanText(url.searchParams.get('tz'), 100),
          provider: cleanText(url.searchParams.get('provider'), 200),
          force: url.searchParams.get('refresh') === '1',
        }
        sendJson(res, 200, store.query(request))
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        ctx.logger?.warn?.(`dsh-provider-statistic: query failed: ${message}`)
        sendJson(res, 500, { status: 'error', error: message })
      }
    },
  })
  ctx.effect(() => dispose, 'dsh-provider-statistic: statistics route')
  // Warm the cache in the background so the first panel visit is usually instant.
  const timer = setTimeout(() => { void store.refresh() }, 2_500)
  timer.unref?.()
  ctx.effect(() => () => clearTimeout(timer), 'dsh-provider-statistic: warm timer')
}

function cleanDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined
}

function cleanText(value, limit) {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed.slice(0, limit)
}

function sendJson(res, status, body, headers = {}) {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(text),
    ...headers,
  })
  res.end(text)
}
