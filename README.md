# dsh-provider-statistic

A DeepSeek Harness web plugin that measures **model providers** across every durable Session. It combines three independent signals:

- **Throughput** — per-turn output tok/s.
- **First-token latency** — TTFT from step start to the first streamed token.
- **Reliability** — failed model attempts as a request error rate, with error-code breakdown.

The sidebar entry **Provider statistics / 模型提供商统计** opens a full main-column page with a date-range picker, provider filter, provider table, daily TPS trend, daily TTFT trend, time-of-day TPS profile, and a day × 2-hour TPS heatmap.

## What is measured

### Throughput

A turn contributes one TPS observation per provider/model:

```text
turn tok/s = Σ outputTokens / Σ (completedAt − firstTokenAt)
```

The provider average is token-weighted (`Σ outputTokens / Σ generation time`). Median and P90 are computed over per-turn observations. A turn with tool steps is summed into one observation.

### First token time (TTFT)

For every successful streamed response:

```text
TTFT = firstTokenAt − stepStartAt
```

The provider table shows the arithmetic mean and P90 over measured responses. Only responses with a step start and a timed first token count; the page reports TTFT coverage separately from throughput coverage.

### Error rate

A failed model attempt is an `assistant/attempt` whose stream finishes with `kind: 'error'`. For each provider:

```text
error rate = failed attempts / (successful responses + failed attempts)
```

User cancellations (`aborted`) and attempts that never settle are excluded. The provider table also lists the top error codes, and a breakdown card aggregates them for the selected range.

## Data source and privacy

The Host half reads the local durable Session store. It does not call a model, send data off the machine, or write session data. It reuses unchanged logs by opaque revision, skips a forked session's inherited prefix so ancestors are not counted twice, and includes subagent sessions because they are real model work.

The first scan parses materialized JSONL artifacts directly (async zstd, envelope only) and falls back to the persistence handle for other backends or formats. The derived sample cache is written to `$DSH_HOME/cache/dsh-provider-statistic/scan-v3.json`; later Host starts reuse unchanged sessions immediately. Deleting the cache only makes the next scan cold.

The browser calls a same-origin, read-only endpoint:

```text
GET /api/dsh-provider-statistic/query?from=YYYY-MM-DD&to=YYYY-MM-DD&tz=Asia/Shanghai&provider=gate
GET /api/dsh-provider-statistic/status
```

`tz` is an IANA timezone used for day/hour buckets. `provider` is optional; `refresh=1` forces a scan.

## Install

1. Open **Plugins** → **Add plugin** and choose this directory, or install the bundle through Plugin Manager with its absolute path.
2. Open **Provider statistics** in the sidebar.
3. The first visit scans every durable session; later visits reuse unchanged sessions.

Bundle row for a linked development checkout:

```yaml
- insert:
    - id: dsh-provider-statistic
      name: dsh-provider-statistic
```

## Configuration

| Field | Default | Meaning |
| --- | --- | --- |
| `concurrency` | `6` | Session logs read in parallel during a scan. |
| `staleMs` | `60000` | Cached scan age before the next query starts a background refresh. |

## Limitations

- **Durable logs only.** A response that has not reached the persistence checkpoint is not counted until the session flushes.
- **Provider attribution depends on `request/header`.** Very old logs without headers appear as `unknown`.
- **Timing depends on stream timestamps.** Adapters that do not emit timed token deltas cannot contribute TPS or TTFT samples.
- **Per-turn aggregation.** Weighted provider/day/hour averages are invariant to turn-vs-response grouping, but median/P90 describe per-turn TPS observations.
- **Error rate is attempt-level.** It reflects the provider's failed attempts, not a guarantee about all upstream failures that never reached the adapter.
- **Browser timezone.** Day and hour buckets use the timezone sent by the page.
- **No synthetic data.** Missing days, providers, or metrics are never filled with estimates.
