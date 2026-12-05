## Provider statistics

This plugin adds a **Provider statistics** entry to the left sidebar and opens a full main-column page. It measures throughput, first-token latency, and request error rate from the durable logs of every Session in the profile.

### What the page shows

- **Date range** — native date fields plus last 7 / 30 / 90 days and all-time shortcuts.
- **Provider filter** — one provider at a time, or every provider.
- **KPI band** — average TPS, average TTFT, request error rate, turns, and output tokens.
- **Provider table** — average TPS with median/P90, average TTFT with P90, error rate with failed/request counts, turns, output tokens, generation time, and token share. Error cells expose the top error codes on hover.
- **Daily TPS** — one line per provider, plotted by each turn's start date.
- **Daily TTFT** — one line per provider, plotted by each response's step start date.
- **Average TPS by time of day** — all selected dates folded into 24 hourly buckets.
- **Day × slot TPS heatmap** — each row is a date and each cell is a two-hour window, coloured by weighted average TPS.
- **Error breakdown** — top failure codes in the selected range.

### Measurement

- **TPS:** sum of measured assistant output tokens divided by the sum of first-token-to-completion windows, one observation per turn/provider. Provider averages are token-weighted.
- **TTFT:** step start to first streamed token, one observation per successful response. Mean and P90 are over measured responses.
- **Error rate:** failed `assistant/attempt` settlements divided by successful responses plus failed attempts. Aborted and unsettled attempts are excluded; error codes come from the failure record.

Only responses with reported usage and a timed stream count toward TPS. A failed attempt can contribute to error rate without contributing TPS.

### Data and privacy

The Host half reads the local durable Session store, reuses unchanged logs, and serves a same-origin read-only JSON endpoint. It never calls a model, opens a network connection, or writes session data. Forked sessions contribute only their own post-fork turns. Subagent sessions are included. A derived scan cache lives under `$DSH_HOME/cache/dsh-provider-statistic/`; deleting it only makes the next scan cold.

### Requirements

- DeepSeek Harness Web GUI with the Session persistence service and the browser layout/sidebar slots.
- A model adapter that reports `usage.outputTokens` and timed stream deltas. Without either, that response cannot produce TPS or TTFT samples.

### Limitations

- Sessions that have not flushed are not counted yet.
- Older logs without request headers show as `unknown` provider.
- Day and hour bucketing follows the browser timezone sent with each query.
- Error rate covers failed attempts recorded by the Harness adapter, not upstream failures that never reached it.
- The page is a live read model, not a historical archive; deleting a session removes its contribution on the next scan.
