## TPS analytics

This plugin adds a **TPS analytics** entry to the left sidebar and opens a full main-column page. It measures generation throughput from the durable logs of every session in the profile.

### What the page shows

- **Date range** — native date fields plus last 7 / 30 / 90 days and all-time shortcuts.
- **Provider filter** — one provider at a time, or every provider.
- **Provider table** — average TPS (token-weighted), median, P90, turns, output tokens, generation time, and token share. Click a provider to scope every other view.
- **Daily average TPS** — one line per provider, plotted by each turn's start date.
- **Average TPS by time of day** — all selected dates folded into 24 hourly buckets.
- **Day × slot heatmap** — each row is a date and each cell is a two-hour window, colored by weighted average TPS. Long ranges show the latest 60 days.

### Measurement

A turn's throughput is the sum of its measured assistant output tokens divided by the sum of its first-token-to-completion windows. A turn with tool steps is summed into one observation; provider attribution comes from the session's latest request header (or request context). The provider average is token-weighted, so it matches total output tokens over total generation time. Median and P90 are computed over per-turn observations.

Only responses with reported usage and a timed stream are counted. Interrupted responses, missing usage, missing first-token timing, and implausible values are excluded; the page reports the measured-response coverage.

### Data and privacy

The Host half reads the local durable Session store, reuses unchanged logs, and serves a same-origin read-only JSON endpoint. It never calls a model, opens a network connection, or writes session data. Forked sessions contribute only their own post-fork turns. Subagent sessions are included. A derived scan cache lives under `$DSH_HOME/cache/dsh-tps-statistic/`; deleting it only makes the next scan cold.

### Requirements

- DeepSeek Harness Web GUI with the Session persistence service and the browser layout/sidebar slots.
- A model adapter that reports `usage.outputTokens` and timed stream deltas. Without either, that response cannot produce a tok/s sample.

### Limitations

- Sessions that have not flushed are not counted yet.
- Older logs without request headers show as `unknown` provider.
- Day and hour bucketing follows the browser timezone sent with each query.
- The page is a live read model, not a historical archive; deleting a session removes its contribution on the next scan.
