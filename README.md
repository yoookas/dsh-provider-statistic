# dsh-tps-statistic

A DeepSeek Harness web plugin that measures model generation throughput across **all durable sessions**, grouped by model provider. It answers three questions:

- Which provider/model is fastest on average?
- How does throughput move day by day?
- Which days and times of day are slow?

The sidebar entry **TPS analytics** opens a full main-column page with a date-range picker, provider filter, weighted provider table, daily trend, time-of-day profile, and a day × 2-hour heatmap.

## What is measured

Every measured turn contributes one observation. For a turn, the plugin sums the output tokens of its assistant responses and divides by the sum of their generation windows:

```text
turn tok/s = Σ outputTokens / Σ (completedAt - firstTokenAt)
```

The per-provider average is token-weighted (`Σ outputTokens / Σ generation time`), so long and short turns are represented by their actual work. Median and P90 are computed over per-turn observations. A turn with multiple tool steps contributes one observation; its steps are summed first.

Only assistant messages that have both `usage.outputTokens` and a stream first-token timestamp count. Interrupted, usage-less, timing-less, and implausible records are excluded and reported in the page's coverage line.

## Data source and privacy

The Host half reads the durable Session store through `ctx.sessionPersistence`; it does not call a model and does not send anything off the machine. It reuses unchanged logs by opaque revision, reads only sessions whose log changed, and skips a forked session's inherited prefix so ancestors are not counted twice. Subagent sessions are included because they are real model work.

The first scan parses each materialized JSONL artifact directly (async zstd, envelope only) for speed and falls back to the persistence handle when a backend or format does not match. The derived sample cache is written to `$DSH_HOME/cache/dsh-tps-statistic/scan-v2.json`, so later Host starts reuse unchanged sessions immediately.

The browser talks to a read-only same-origin endpoint:

```text
GET /api/dsh-tps-statistic/query?from=YYYY-MM-DD&to=YYYY-MM-DD&tz=Asia/Shanghai&provider=gate
GET /api/dsh-tps-statistic/status
```

`tz` is an IANA timezone used for day and hour bucketing. The page sends the browser timezone. `provider` is optional; `refresh=1` starts a fresh scan.

## Install

From a source checkout in this workspace:

1. Open **Plugins** → **Add plugin** and choose this directory, or install the bundle through the Plugin Manager with its absolute path.
2. Open the new **TPS analytics** row in the sidebar.
3. The first visit scans every durable session; later visits reuse unchanged sessions.

For a linked development checkout, the bundle row is:

```yaml
- insert:
    - id: dsh-tps-statistic
      name: dsh-tps-statistic
```

## Configuration

The bundle patch accepts two optional fields:

| Field | Default | Meaning |
| --- | --- | --- |
| `concurrency` | `6` | Session logs read in parallel during a scan. |
| `staleMs` | `60000` | Cached scan age before the next query starts a background refresh. |

## Limitations

- **Durable logs only.** A response that has not reached the persistence checkout point is not counted until the session flushes.
- **Provider attribution depends on `request/header`.** Very old logs without request headers appear as `unknown`.
- **Timing depends on stream timestamps.** Adapters that never emit timed token deltas cannot contribute a throughput sample.
- **Per-turn aggregation.** Weighted provider/day/hour averages are invariant to turn-vs-response grouping, but median/P90 describe per-turn observations.
- **Browser timezone.** Day and hour buckets use the timezone sent by the page; changing the browser timezone changes the buckets.
- **No synthetic data.** The page never fills missing days or providers with estimated values.
