/**
 * Browser half of `dsh-provider-statistic`.
 *
 * The panel is a root-scoped `main` page opened from a `sidebar.panellist`
 * entry. It reads the Host aggregation endpoint, renders provider summaries and
 * four SVG views (daily TPS, daily TTFT, time-of-day TPS, day × slot TPS
 * heatmap), and owns its date/provider filters locally.
 *
 * No Harness Client package is imported at runtime: React comes from the
 * browser module table and every other surface is plain DOM styled with the
 * host's `--dsw-*` theme tokens.
 */

window.__ModuleLoader__.load({
  id: 'dsh-provider-statistic',
  factory(require) {
    const React = require('react')
    const {
      useCallback, useEffect, useMemo, useRef, useState,
    } = React
    const h = React.createElement

    const NS = 'providerStatistic'
    const PANEL_ID = 'provider-statistic'
    const API = '/api/dsh-provider-statistic'
    const PALETTE = [
      'var(--dsw-alias-state-business-primary, #4176e6)',
      'var(--dsw-alias-state-done-primary, #7c3aed)',
      'var(--dsw-alias-state-success-primary, #22c55e)',
      'var(--dsw-alias-state-warn-primary, #f59e0b)',
      'var(--dsw-alias-state-error-primary, #ef4444)',
      'var(--dsw-alias-state-idle-primary, #979da6)',
      'color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 55%, var(--dsw-alias-state-done-primary, #7c3aed))',
      'color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 55%, var(--dsw-alias-state-business-primary, #4176e6))',
    ]

    const ZH = {
      panel: '模型提供商统计',
      title: '模型提供商统计',
      subtitle: '跨会话观察模型提供商的吞吐、首 token 延迟与错误率；按轮次、日期与时段拆解。',
      refresh: '刷新数据',
      refreshing: '正在刷新…',
      refreshingShort: '后台刷新中',
      last7: '近 7 天',
      last30: '近 30 天',
      last90: '近 90 天',
      allTime: '全部时间',
      from: '开始日期',
      to: '结束日期',
      provider: '模型提供商',
      allProviders: '全部提供商',
      scanProgress: '正在扫描会话日志… {done} / {total}',
      scanHint: '首次打开需要读取所有会话的持久化日志，之后只重读有变化的会话。',
      scanCached: '已复用 {count} 个未变化会话',
      updated: '更新于 {time}',
      timezoneNote: '按 {zone} 分桶',
      summary: '已扫描 {sessions} 个会话 · {turns} 轮 · {responses} 次模型响应',
      rangeSummary: '所选范围 {turns} 轮 · {responses} 次成功响应 · {errors} 次失败',
      librarySummary: '全库扫描 {sessions} 个会话 · TPS 计时覆盖 {percent}%',
      allTimeRange: '全部时间（{from} 至 {to}）',
      coverage: '有效计时覆盖 {percent}%',
      coverageLabel: '全库 TPS 计时覆盖',
      excluded: '全库未纳入 {count} 次（无用量、无首 token 时间、中断或异常）',
      excludedLabel: '未纳入',
      measured: '全库有效 TPS 响应',
      scanTime: '扫描耗时',
      tpsFormula: '每轮 tok/s = 该轮所有已计时模型响应的输出 tokens 总和 ÷ 生成耗时总和（首 token → 完成）。',
      tpsCaveat: '仅统计有用量与流式时间戳的轮次；提供商来自会话的 request header。',
      noData: '这个范围内还没有可统计的模型请求',
      noDataGlyph: '暂无',
      noDataHint: '试试放宽日期范围，或先在有模型响应的会话里完成一轮对话。',
      loadError: '读取统计失败',
      retry: '重试',
      providerTable: '按提供商',
      providerTableNote: '平均 TPS 按输出 tokens 加权；首 token 取成功响应的步骤开始→首 token；错误率为失败尝试 ÷（成功响应 + 失败尝试）。',
      shareOverall: '整体占比',
      turnSampleNote: '同一轮内若切换提供商或模型，会按提供商拆成多个计时样本。',
      avgTps: '平均 TPS',
      medianTps: '中位 TPS',
      p90Tps: 'P90',
      turns: '轮次',
      responses: '响应',
      tokens: '输出 tokens',
      decodeTime: '生成耗时',
      share: 'Token 占比',
      daily: '每日平均 TPS',
      dailyNote: '按每轮开始日期聚合；空缺表示当天没有可统计的轮次。',
      hourly: '一天中的平均 TPS',
      hourlyNote: '把所选范围内所有日期按轮次开始小时合并。',
      heatmap: '每天 × 时段平均 TPS',
      heatmapNote: '每格为 2 小时窗口内的加权平均 TPS；颜色按 P90 截断，最深为前 10% 的速度；最新日期在上。',
      heatmapTruncated: '范围过长，仅显示最近 {shown} / {total} 天。',
      hourSlot: '{start}:00–{end}:00',
      hourLabel: '{hour}:00',
      day: '日期',
      hour: '时段',
      legendHint: '点图例可隐藏或显示提供商',
      rangeAll: '全部时间',
      rangeLabel: '{from} 至 {to}',
      turnsCount: '{count} 轮',
      requestsCount: '{count} 请求',
      responsesCount: '{count} 次成功响应',
      successesCount: '{count} 成功',
      unknownProvider: '未记录提供商',
      models: '模型',
      activeDays: '活跃天数',
      providersCount: '提供商',
      chartEmpty: '暂无数据',
      heatLegendLow: '慢',
      heatLegendHigh: '快',
      scanFailed: '扫描会话失败',
      sessionFailures: '{count} 个会话读取失败',
      filterByProvider: '筛选 {provider}',
      clearFilter: '取消筛选',
      selected: '已筛选',
      tableAria: '按模型提供商的吞吐、延迟与错误率汇总',
      chartAria: 'TPS 折线图',
      dailyAria: '每日平均 TPS 折线图',
      hourlyAria: '一天中的平均 TPS 折线图',
      dataTable: '数据表',
      heatmapAria: '每天时段平均 TPS 热力图',
      dateRange: '日期范围',
      presets: '快捷范围',
      kpiAvg: '所选范围平均 TPS',
      kpiTtft: '平均首 token',
      kpiErrorRate: '请求错误率',
      kpiTurns: '轮次',
      kpiTokens: '输出 tokens',
      kpiProviders: '提供商',
      ttft: '首 token',
      ttftAvg: '平均首 token',
      ttftP90: 'P90 首 token',
      ttftMeasured: '首 token 样本',
      errorRate: '错误率',
      errors: '失败尝试',
      requests: '请求数',
      successes: '成功响应',
      errorCodes: '错误码',
      errorBreakdown: '错误码分布',
      errorBreakdownNote: '所选范围内失败模型尝试的错误码；按次数排序，显示前 5 个及其余。',
      otherErrors: '其他',
      noErrors: '无错误',
      ttftChart: '每日平均首 token 时间',
      ttftChartNote: '按每次模型响应的步骤开始日期聚合；只统计成功流式响应。',
      ttftAria: '每日平均首 token 时间折线图',
      ttftFormula: '首 token 时间 = 步骤开始 → 第一个文本/推理/工具参数 token；只统计成功流式响应。',
      errorFormula: '错误率 = 失败的模型尝试 ÷（成功响应 + 失败尝试）；用户取消与未完成尝试不计入。',
      refreshTitle: '重新扫描所有会话的持久化日志',
      autoRefresh: '数据每 2 分钟自动检查一次',
      noMeasurements: '没有计时数据',
      tooltipNoValue: '无数据',
      showAll: '查看全部提供商',
      detail: '统计口径',
      refreshFailed: '刷新失败，显示上次结果',
      moreProviders: '图表显示前 6 个提供商，表格包含全部。',
    }

    const EN = {
      panel: 'Provider statistics',
      title: 'Provider statistics',
      subtitle: 'Throughput, first-token latency, and request error rate across sessions, split by provider, date, and time slot.',
      refresh: 'Refresh data',
      refreshing: 'Refreshing…',
      refreshingShort: 'Refreshing in background',
      last7: 'Last 7 days',
      last30: 'Last 30 days',
      last90: 'Last 90 days',
      allTime: 'All time',
      from: 'From',
      to: 'To',
      provider: 'Provider',
      allProviders: 'All providers',
      scanProgress: 'Scanning session logs… {done} / {total}',
      scanHint: 'The first visit reads every durable session log; later scans only re-read sessions that changed.',
      scanCached: 'Reused {count} unchanged sessions',
      updated: 'Updated {time}',
      timezoneNote: 'Bucketed by {zone}',
      summary: 'Scanned {sessions} sessions · {turns} turns · {responses} model responses',
      rangeSummary: 'Selected range · {turns} turns · {responses} successful responses · {errors} failed',
      librarySummary: 'All sessions · {sessions} scanned · {percent}% TPS timing coverage',
      allTimeRange: 'All time ({from} to {to})',
      coverage: 'Timing coverage {percent}%',
      coverageLabel: 'TPS timing coverage',
      excluded: 'All sessions: {count} responses excluded (no usage, no first-token time, interrupted, or invalid)',
      excludedLabel: 'Excluded',
      measured: 'TPS-measured responses',
      scanTime: 'Scan time',
      tpsFormula: 'Per-turn tok/s = sum of output tokens across measured model responses in the turn ÷ sum of generation windows (first token → completion).',
      tpsCaveat: 'Only turns with usage and stream timestamps count; the provider comes from each session’s request header.',
      noData: 'No model requests in this range',
      noDataGlyph: 'No data',
      noDataHint: 'Try a wider date range, or finish a turn in a session with model responses.',
      loadError: 'Could not load statistics',
      retry: 'Retry',
      providerTable: 'By provider',
      providerTableNote: 'Average TPS is token-weighted; TTFT is step start → first token for successful streams; error rate = failed attempts ÷ (successful responses + failed attempts).',
      shareOverall: 'Share of all',
      turnSampleNote: 'A turn that changes provider or model is split into one timing sample per provider.',
      avgTps: 'Avg TPS',
      medianTps: 'Median TPS',
      p90Tps: 'P90',
      turns: 'Turns',
      responses: 'Responses',
      tokens: 'Output tokens',
      decodeTime: 'Generation time',
      share: 'Token share',
      daily: 'Daily average TPS',
      dailyNote: 'Aggregated by each turn’s start date; gaps mean no measured turns that day.',
      hourly: 'Average TPS by time of day',
      hourlyNote: 'All dates in the selected range combined by each turn’s start hour.',
      heatmap: 'Daily × time-slot average TPS',
      heatmapNote: 'Each cell is the weighted average over a two-hour window; the colour scale is P90-capped (darkest = top 10% speed); newest date first.',
      heatmapTruncated: 'Range too long; showing the latest {shown} of {total} days.',
      hourSlot: '{start}:00–{end}:00',
      hourLabel: '{hour}:00',
      day: 'Date',
      hour: 'Hour',
      legendHint: 'Click a legend item to hide or show a provider',
      rangeAll: 'All time',
      rangeLabel: '{from} to {to}',
      turnsCount: '{count} turns',
      requestsCount: '{count} requests',
      responsesCount: '{count} successful responses',
      successesCount: '{count} ok',
      unknownProvider: 'Unknown provider',
      models: 'Models',
      activeDays: 'Active days',
      providersCount: 'Providers',
      chartEmpty: 'No data',
      heatLegendLow: 'Slow',
      heatLegendHigh: 'Fast',
      scanFailed: 'Session scan failed',
      sessionFailures: '{count} sessions could not be read',
      filterByProvider: 'Filter by {provider}',
      clearFilter: 'Clear filter',
      selected: 'Filtered',
      tableAria: 'Provider throughput, latency, and error summary',
      chartAria: 'TPS line chart',
      dailyAria: 'Daily average TPS line chart',
      hourlyAria: 'Average TPS by time of day line chart',
      dataTable: 'Data table',
      heatmapAria: 'Daily time-slot average TPS heatmap',
      dateRange: 'Date range',
      presets: 'Quick ranges',
      kpiAvg: 'Average TPS in range',
      kpiTtft: 'Average TTFT',
      kpiErrorRate: 'Request error rate',
      kpiTurns: 'Turns',
      kpiTokens: 'Output tokens',
      kpiProviders: 'Providers',
      ttft: 'TTFT',
      ttftAvg: 'Average TTFT',
      ttftP90: 'P90 TTFT',
      ttftMeasured: 'TTFT samples',
      errorRate: 'Error rate',
      errors: 'Failed attempts',
      requests: 'Requests',
      successes: 'Successful responses',
      errorCodes: 'Error codes',
      errorBreakdown: 'Error breakdown',
      errorBreakdownNote: 'Failure codes for model attempts in the selected range, ordered by count: top five plus the remainder.',
      otherErrors: 'Other',
      noErrors: 'No errors',
      ttftChart: 'Daily average TTFT',
      ttftChartNote: 'Aggregated by each model response’s step start date; successful streams only.',
      ttftAria: 'Daily average TTFT line chart',
      ttftFormula: 'TTFT = step start → first text, reasoning, or tool-argument token; successful streams only.',
      errorFormula: 'Error rate = failed model attempts ÷ (successful responses + failed attempts); user cancellations and incomplete attempts are excluded.',
      refreshTitle: 'Re-scan every durable session log',
      autoRefresh: 'Data is checked automatically every 2 minutes',
      noMeasurements: 'No timing data',
      tooltipNoValue: 'No data',
      showAll: 'Show all providers',
      detail: 'How it is measured',
      refreshFailed: 'Refresh failed; showing the previous result',
      moreProviders: 'Charts show the top 6 providers; the table includes all.',
    }

    const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/

    function pad2(value) {
      return String(value).padStart(2, '0')
    }

    function localDateKey(date = new Date()) {
      return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
    }

    function addDaysKey(key, days) {
      const [year, month, day] = key.split('-').map(Number)
      const date = new Date(Date.UTC(year, month - 1, day + days))
      return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
    }

    function startOfLocalDay(key) {
      const [year, month, day] = key.split('-').map(Number)
      return new Date(year, month - 1, day, 0, 0, 0, 0).getTime()
    }

    function shortDate(key) {
      return DATE_KEY.test(key) ? key.slice(5) : key
    }

    function weekday(key) {
      if (!DATE_KEY.test(key)) return ''
      const [year, month, day] = key.split('-').map(Number)
      const date = new Date(Date.UTC(year, month - 1, day))
      return new Intl.DateTimeFormat(localeTag(), { weekday: 'short', timeZone: 'UTC' }).format(date)
    }

    function localeTag() {
      return typeof document !== 'undefined' && document.documentElement.lang
        ? document.documentElement.lang
        : 'en'
    }

    function dateKeyInZone(timestamp, zone) {
      try {
        const parts = new Intl.DateTimeFormat('en-CA', {
          timeZone: zone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(new Date(timestamp))
        const values = {}
        for (const part of parts) if (part.type !== 'literal') values[part.type] = part.value
        return `${values.year}-${values.month}-${values.day}`
      } catch {
        return localDateKey(new Date(timestamp))
      }
    }

    function tickDateLabel(timestamp, zone) {
      return shortDate(dateKeyInZone(timestamp, zone))
    }

    function createTranslator(props) {
      const fallback = ZH
      const t = typeof props.t === 'function' ? props.t : (key, values) => interpolate(fallback[key] ?? key, values)
      return (key, values) => {
        const text = t(key, values)
        return text === key ? interpolate(fallback[key] ?? key, values) : text
      }
    }

    function interpolate(template, values) {
      if (values === undefined || values === null) return template
      return String(template).replace(/\{(\w+)\}/g, (match, name) => {
        const value = values[name]
        return value === undefined || value === null ? match : String(value)
      })
    }

    function providerLabel(provider, t) {
      return provider === undefined || provider === null || provider === 'unknown' || provider === ''
        ? t('unknownProvider')
        : provider
    }

    function formatNumber(value, digits = 1) {
      if (!Number.isFinite(value)) return '—'
      return new Intl.NumberFormat(localeTag(), {
        maximumFractionDigits: digits,
        minimumFractionDigits: 0,
      }).format(value)
    }

    function formatTps(value) {
      if (!Number.isFinite(value) || value <= 0) return '—'
      return formatNumber(value, value >= 100 ? 0 : 1)
    }

    function formatCompact(value) {
      if (!Number.isFinite(value)) return '—'
      if (value >= 1_000_000) return `${formatNumber(value / 1_000_000, 1)}M`
      if (value >= 1_000) return `${formatNumber(value / 1_000, 1)}k`
      return formatNumber(value, 0)
    }

    function formatSeconds(ms) {
      if (!Number.isFinite(ms) || ms <= 0) return '—'
      const seconds = ms / 1000
      if (seconds >= 3600) return `${formatNumber(seconds / 3600, 1)} h`
      if (seconds >= 60) return `${formatNumber(seconds / 60, 1)} min`
      return `${formatNumber(seconds, 1)} s`
    }

    function formatLatency(ms) {
      if (!Number.isFinite(ms) || ms < 0) return '—'
      if (ms >= 999.5) return `${formatNumber(ms / 1000, ms >= 10_000 ? 1 : 2)} s`
      return `${formatNumber(ms, 0)} ms`
    }

    function formatPercent(value) {
      if (!Number.isFinite(value)) return '—'
      return `${formatNumber(value * 100, 1)}%`
    }

    function formatDateTime(timestamp) {
      if (!Number.isFinite(timestamp)) return '—'
      return new Intl.DateTimeFormat(localeTag(), {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(new Date(timestamp))
    }

    function formatHour(hour) {
      return `${pad2(hour)}:00`
    }

    function clamp(value, min, max) {
      return Math.max(min, Math.min(max, value))
    }

    function niceScale(value) {
      if (!Number.isFinite(value) || value <= 0) return { max: 10, step: 5 }
      const rough = value / 3
      const base = 10 ** Math.floor(Math.log10(rough))
      const normalized = rough / base
      const step = (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10) * base
      return { max: Math.ceil(value / step) * step, step }
    }

    function timeZone() {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      } catch {
        return 'UTC'
      }
    }

    async function fetchJson(path, signal) {
      const response = await fetch(path, {
        signal,
        headers: { accept: 'application/json' },
        credentials: 'same-origin',
      })
      let body
      try {
        body = await response.json()
      } catch {
        body = undefined
      }
      if (!response.ok) {
        throw new Error(body?.error ?? `HTTP ${response.status}`)
      }
      if (body === undefined) throw new Error('Empty response')
      return body
    }

    function useProviderData(from, to, provider) {
      const [state, setState] = useState({
        phase: 'loading',
        data: null,
        error: null,
        progress: null,
        loading: true,
      })
      const sequence = useRef(0)
      const controller = useRef(null)
      const zone = useMemo(timeZone, [])

      const queryUrl = useCallback((force) => {
        const params = new URLSearchParams()
        if (from) params.set('from', from)
        if (to) params.set('to', to)
        if (provider) params.set('provider', provider)
        params.set('tz', zone)
        if (force) params.set('refresh', '1')
        return `${API}/query?${params.toString()}`
      }, [from, to, provider, zone])

      const run = useCallback(async (force = false) => {
        const id = sequence.current + 1
        sequence.current = id
        controller.current?.abort()
        const next = new AbortController()
        controller.current = next
        setState(previous => ({ ...previous, loading: true, error: null }))
        try {
          const body = await fetchJson(queryUrl(force), next.signal)
          if (sequence.current !== id) return
          if (body.status === 'scanning') {
            setState({
              phase: 'scanning',
              data: null,
              error: null,
              progress: body.progress ?? null,
              loading: false,
            })
            return
          }
          if (body.status === 'error') {
            setState(previous => ({
              ...previous,
              phase: previous.data ? 'ready' : 'error',
              loading: false,
              error: body.error ?? 'Statistics unavailable',
            }))
            return
          }
          setState({ phase: 'ready', data: body, error: body.warning ?? null, progress: null, loading: false })
        } catch (error) {
          if (next.signal.aborted || sequence.current !== id) return
          setState(previous => ({
            ...previous,
            phase: previous.data ? 'ready' : 'error',
            loading: false,
            error: error instanceof Error ? error.message : String(error),
          }))
        }
      }, [queryUrl])

      useEffect(() => {
        void run(false)
        return () => {
          sequence.current += 1
          controller.current?.abort()
        }
      }, [run])

      useEffect(() => {
        if (state.phase !== 'scanning') return undefined
        let stopped = false
        let failures = 0
        let busy = false
        const poll = async () => {
          if (stopped || busy) return
          busy = true
          try {
            const status = await fetchJson(`${API}/status`, controller.current?.signal)
            if (stopped) return
            failures = 0
            if (status.status === 'ready') {
              void run(false)
              return
            }
            if (status.status === 'error') {
              setState(previous => ({
                ...previous,
                phase: 'error',
                loading: false,
                error: status.error ?? 'Session scan failed',
              }))
              return
            }
            setState(previous => ({ ...previous, progress: status.progress ?? previous.progress }))
          } catch (error) {
            if (stopped) return
            failures += 1
            if (failures >= 3) {
              setState(previous => ({
                ...previous,
                phase: 'error',
                loading: false,
                error: error instanceof Error ? error.message : String(error),
              }))
            }
          } finally {
            busy = false
          }
        }
        void poll()
        const timer = setInterval(() => { void poll() }, 900)
        return () => {
          stopped = true
          clearInterval(timer)
        }
      }, [state.phase, run])

      useEffect(() => {
        if (state.data?.refreshing !== true) return undefined
        const timer = setTimeout(() => { void run(false) }, 2500)
        return () => clearTimeout(timer)
      }, [state.data?.refreshing, run])

      useEffect(() => {
        const timer = setInterval(() => { void run(false) }, 120_000)
        return () => clearInterval(timer)
      }, [run])

      return [state, useCallback(() => { void run(true) }, [run])]
    }

    function useElementWidth(initial = 720) {
      const ref = useRef(null)
      const [width, setWidth] = useState(initial)
      useEffect(() => {
        const element = ref.current
        if (element === null || typeof ResizeObserver === 'undefined') return undefined
        const observer = new ResizeObserver(entries => {
          const next = entries[0]?.contentRect?.width
          if (typeof next === 'number' && next > 0) setWidth(next)
        })
        observer.observe(element)
        setWidth(element.getBoundingClientRect().width || initial)
        return () => observer.disconnect()
      }, [initial])
      return [ref, Math.max(240, width)]
    }

    function ProviderPage(props) {
      const t = createTranslator(props)
      const today = useMemo(() => localDateKey(), [])
      const [range, setRange] = useState(() => ({ from: addDaysKey(today, -29), to: today }))
      const [provider, setProvider] = useState(null)
      const [state, refresh] = useProviderData(range.from, range.to, provider)
      const data = state.data
      const scan = data?.scan
      const busy = state.loading || data?.refreshing === true

      useEffect(() => {
        if (provider === null || data === undefined || data === null) return
        if (!data.providers.some(entry => entry.provider === provider)) setProvider(null)
      }, [provider, data])

      const colorMap = useMemo(() => {
        const map = new Map()
        const providers = data?.providers ?? []
        providers.forEach((entry, index) => { map.set(entry.provider, PALETTE[index % PALETTE.length]) })
        return map
      }, [data])

      const colorFor = useCallback(providerId => colorMap.get(providerId) ?? PALETTE[0], [colorMap])
      const chartProviders = useMemo(() => {
        if (data === undefined || data === null) return []
        const usable = data.providers.filter(entry => entry.tokens > 0)
        if (data.provider !== null) return usable
        return usable.slice(0, 6)
      }, [data])
      const latencyProviders = useMemo(() => {
        if (data === undefined || data === null) return []
        const usable = data.providers.filter(entry => entry.ttftMeasured > 0)
        if (data.provider !== null) return usable
        return usable.slice(0, 6)
      }, [data])

      const presets = useMemo(() => [
        { id: '7', label: t('last7'), from: addDaysKey(today, -6), to: today },
        { id: '30', label: t('last30'), from: addDaysKey(today, -29), to: today },
        { id: '90', label: t('last90'), from: addDaysKey(today, -89), to: today },
        { id: 'all', label: t('allTime'), from: '', to: '' },
      ], [t, today])

      const presetActive = id => id === 'all'
        ? range.from === '' && range.to === ''
        : range.from === addDaysKey(today, id === '7' ? -6 : id === '30' ? -29 : -89) && range.to === today

      const updateFrom = value => {
        setRange(previous => {
          const next = { ...previous, from: value }
          if (value !== '' && next.to !== '' && value > next.to) next.to = value
          return next
        })
      }
      const updateTo = value => {
        setRange(previous => {
          const next = { ...previous, to: value }
          if (value !== '' && next.from !== '' && value < next.from) next.from = value
          return next
        })
      }

      const toggleProvider = providerId => {
        setProvider(current => current === providerId ? null : providerId)
      }

      return h('div', { className: 'tpsx-page' },
        h('div', { className: 'tpsx-shell' },
          h(PageHeader, { t, state, refresh, busy }),
          h(FilterBar, {
            t, range, today, presets, presetActive, updateFrom, updateTo,
            setPreset: preset => setRange({ from: preset.from, to: preset.to }),
            providers: data?.providers ?? [], provider, toggleProvider,
            zone: data?.timeZone ?? timeZone(),
            resolvedRange: data?.range,
          }),
          busy ? h('div', { className: 'tpsx-busy-bar', role: 'progressbar', 'aria-label': t('refreshing') }) : null,
          state.error !== null && data !== null
            ? h('div', { className: 'tpsx-inline-error', role: 'status' },
                h('strong', null, t('refreshFailed')),
                h('span', null, state.error),
              )
            : null,
          state.phase === 'error' && data === null
            ? h(ErrorState, { t, error: state.error, retry: refresh })
            : state.phase === 'scanning' && data === null
              ? h(ScanningState, { t, progress: state.progress })
              : state.phase === 'loading' && data === null
                ? h(LoadingState, { t })
                : data !== null
                  ? h(Dashboard, {
                      t, data, scan, chartProviders, latencyProviders, colorFor, provider, toggleProvider,
                    })
                  : h(LoadingState, { t }),
        ),
      )
    }

    function PageHeader({ t, state, refresh, busy }) {
      const data = state.data
      return h('header', { className: 'tpsx-header' },
        h('div', { className: 'tpsx-heading' },
          h('div', { className: 'tpsx-eyebrow' }, 'TPS · TTFT · ERR'),
          h('div', { className: 'tpsx-title-row' },
            h('h1', { className: 'tpsx-title' }, t('title')),
            data?.refreshing === true
              ? h('span', { className: 'tpsx-pill tpsx-pill-live' },
                  h('span', { className: 'tpsx-pulse' }),
                  t('refreshingShort'))
              : null,
          ),
          h('p', { className: 'tpsx-subtitle' }, t('subtitle')),
        ),
        h('div', { className: 'tpsx-header-actions' },
          data !== null && data !== undefined
            ? h('div', { className: 'tpsx-updated' },
                h('span', null, t('updated', { time: formatDateTime(data.generatedAt) })),
                h('span', { className: 'tpsx-dot-sep' }, '·'),
                h('span', null, t('timezoneNote', { zone: data.timeZone })),
              )
            : null,
          h('button', {
            type: 'button',
            className: 'tpsx-button tpsx-button-primary',
            onClick: refresh,
            disabled: busy,
            title: t('refreshTitle'),
          },
            h(RefreshIcon, { size: 14, spinning: busy }),
            h('span', null, t('refresh')),
          ),
        ),
      )
    }

    function FilterBar({ t, range, today, presets, presetActive, updateFrom, updateTo, setPreset, providers, provider, toggleProvider, zone, resolvedRange }) {
      return h('section', { className: 'tpsx-filterbar', 'aria-label': t('dateRange') },
        h('div', { className: 'tpsx-filter-group' },
          h('span', { className: 'tpsx-filter-label' }, t('dateRange')),
          h('div', { className: 'tpsx-date-fields' },
            h('label', { className: 'tpsx-date-field' },
              h('span', null, t('from')),
              h('input', {
                type: 'date',
                value: range.from,
                max: range.to || today,
                onChange: event => updateFrom(event.currentTarget.value),
                'aria-label': t('from'),
              }),
            ),
            h('span', { className: 'tpsx-date-arrow', 'aria-hidden': 'true' }, '→'),
            h('label', { className: 'tpsx-date-field' },
              h('span', null, t('to')),
              h('input', {
                type: 'date',
                value: range.to,
                min: range.from || undefined,
                max: today,
                onChange: event => updateTo(event.currentTarget.value),
                'aria-label': t('to'),
              }),
            ),
          ),
          range.from === '' && range.to === '' && resolvedRange !== undefined && resolvedRange !== null
            ? h('span', { className: 'tpsx-resolved-range' }, t('allTimeRange', { from: resolvedRange.from, to: resolvedRange.to }))
            : null,
        ),
        h('div', { className: 'tpsx-filter-group tpsx-filter-presets' },
          h('span', { className: 'tpsx-filter-label' }, t('presets')),
          h('div', { className: 'tpsx-chip-row' },
            presets.map(preset => h('button', {
              key: preset.id,
              type: 'button',
              className: presetActive(preset.id) ? 'tpsx-chip tpsx-chip-active' : 'tpsx-chip',
              onClick: () => setPreset(preset),
              'aria-pressed': presetActive(preset.id),
            }, preset.label)),
          ),
        ),
        providers.length > 0
          ? h('div', { className: 'tpsx-filter-group tpsx-filter-providers' },
              h('span', { className: 'tpsx-filter-label' }, t('provider')),
              h('div', { className: 'tpsx-chip-row' },
                h('button', {
                  type: 'button',
                  className: provider === null ? 'tpsx-chip tpsx-chip-active' : 'tpsx-chip',
                  onClick: () => { if (provider !== null) toggleProvider(provider) },
                  'aria-pressed': provider === null,
                }, t('allProviders')),
                providers.map(entry => h('button', {
                  key: entry.provider,
                  type: 'button',
                  className: provider === entry.provider ? 'tpsx-chip tpsx-chip-active' : 'tpsx-chip',
                  onClick: () => toggleProvider(entry.provider),
                  'aria-pressed': provider === entry.provider,
                  title: t('filterByProvider', { provider: providerLabel(entry.provider, t) }),
                }, providerLabel(entry.provider, t))),
              ),
            )
          : null,
        h('span', { className: 'tpsx-zone' }, zone),
      )
    }

    function Dashboard({ t, data, scan, chartProviders, latencyProviders, colorFor, provider, toggleProvider }) {
      if (data.totals.turns === 0 && data.totals.requests === 0) {
        return h('div', { className: 'tpsx-stack' },
          h(EmptyState, { t, data }),
          h(MeasurementNote, { t }),
        )
      }
      return h('div', { className: 'tpsx-stack' },
        h(StatsBand, { t, data, scan }),
        h(ProviderTable, { t, data, provider, toggleProvider, colorFor }),
        h('div', { className: 'tpsx-two-col' },
          h(MeasurementNote, { t, scan }),
          h(ErrorBreakdown, { t, totals: data.totals }),
        ),
        h(LineCard, {
          t,
          title: t('daily'),
          note: data.provider === null && data.providers.length > 6 ? `${t('dailyNote')} · ${t('moreProviders')}` : t('dailyNote'),
          aria: t('dailyAria'),
          zone: data.timeZone,
          series: chartProviders.map(entry => ({
            key: entry.provider,
            label: providerLabel(entry.provider, t),
            color: colorFor(entry.provider),
            points: data.daily.points.map(point => {
              const value = point.providers[entry.provider]
              return value === undefined
                ? { x: point.ts, y: null }
                : { x: point.ts, y: value.avgTps, turns: value.turns, tokens: value.tokens, decodeMs: value.decodeMs }
            }),
          })),
          xKind: 'date',
          range: [data.range.fromTs, data.range.toTs],
          t,
        }),
        h(LineCard, {
          t,
          title: t('ttftChart'),
          note: t('ttftChartNote'),
          aria: t('ttftAria'),
          zone: data.timeZone,
          metric: 'ttft',
          series: latencyProviders.map(entry => ({
            key: entry.provider,
            label: providerLabel(entry.provider, t),
            color: colorFor(entry.provider),
            points: data.daily.points.map(point => {
              const value = point.providers[entry.provider]
              return value === undefined || value.ttftMeasured === 0
                ? { x: point.ts, y: null }
                : { x: point.ts, y: value.ttftAvgMs, turns: value.turns, requests: value.requests, errors: value.errors }
            }),
          })),
          xKind: 'date',
          range: [data.range.fromTs, data.range.toTs],
          t,
        }),
        h(LineCard, {
          t,
          title: t('hourly'),
          note: data.provider === null && data.providers.length > 6 ? `${t('hourlyNote')} · ${t('moreProviders')}` : t('hourlyNote'),
          aria: t('hourlyAria'),
          zone: data.timeZone,
          series: chartProviders.map(entry => ({
            key: entry.provider,
            label: providerLabel(entry.provider, t),
            color: colorFor(entry.provider),
            points: data.hourly.points.map(point => {
              const value = point.providers[entry.provider]
              return value === undefined
                ? { x: point.hour, y: null }
                : { x: point.hour, y: value.avgTps, turns: value.turns, tokens: value.tokens, decodeMs: value.decodeMs }
            }),
          })),
          xKind: 'hour',
          range: [0, 23],
          t,
        }),
        h(HeatmapCard, { t, data }),
      )
    }

    function StatsBand({ t, data, scan }) {
      const totals = data.totals
      const excluded = (scan?.noUsage ?? 0) + (scan?.noTiming ?? 0) + (scan?.interrupted ?? 0) + (scan?.invalid ?? 0)
      return h('section', { className: 'tpsx-stats-band', 'aria-label': t('tableAria') },
        h('div', { className: 'tpsx-kpi tpsx-kpi-hero' },
          h('div', { className: 'tpsx-kpi-label' }, t('kpiAvg')),
          h('div', { className: 'tpsx-kpi-value' },
            formatTps(totals.avgTps),
            h('span', { className: 'tpsx-kpi-unit' }, 'tok/s'),
          ),
          h('div', { className: 'tpsx-kpi-foot' },
            h('span', null, t('medianTps') + ' ' + formatTps(totals.medianTps)),
            h('span', { className: 'tpsx-dot-sep' }, '·'),
            h('span', null, t('p90Tps') + ' ' + formatTps(totals.p90Tps)),
          ),
        ),
        h(KpiCard, {
          label: t('kpiTtft'),
          value: totals.ttftMeasured > 0 ? formatLatency(totals.ttftAvgMs) : '—',
          foot: t('ttftP90') + ' ' + (totals.ttftMeasured > 0 ? formatLatency(totals.ttftP90Ms) : '—'),
        }),
        h(KpiCard, {
          label: t('kpiErrorRate'),
          value: totals.requests > 0 ? formatPercent(totals.errorRate) : '—',
          foot: `${formatNumber(totals.errors, 0)} / ${formatNumber(totals.requests, 0)}`,
        }),
        h(KpiCard, { label: t('kpiTurns'), value: formatNumber(totals.turns, 0), foot: t('responsesCount', { count: formatNumber(totals.successes, 0) }) }),
        h(KpiCard, { label: t('kpiTokens'), value: formatCompact(totals.tokens), foot: `${t('decodeTime')} ${formatSeconds(totals.decodeMs)}` }),
        h('div', { className: 'tpsx-scan-note' },
          h('div', { className: 'tpsx-scan-line' },
            h('span', { className: 'tpsx-scan-strong' }, t('rangeSummary', {
              turns: formatNumber(totals.turns, 0),
              responses: formatNumber(totals.successes, 0),
              errors: formatNumber(totals.errors, 0),
            })),
            h('span', { className: 'tpsx-scan-muted' }, t('librarySummary', {
              sessions: formatNumber(scan?.sessions ?? 0, 0),
              percent: formatNumber((scan?.coverage ?? 0) * 100, 0),
            })),
          ),
          excluded > 0 ? h('div', { className: 'tpsx-scan-sub' }, t('excluded', { count: formatNumber(excluded, 0) })) : null,
          (scan?.failed ?? 0) > 0 ? h('div', { className: 'tpsx-scan-warn' }, t('sessionFailures', { count: formatNumber(scan.failed, 0) })) : null,
        ),
      )
    }

    function KpiCard({ label, value, foot }) {
      return h('div', { className: 'tpsx-kpi' },
        h('div', { className: 'tpsx-kpi-label' }, label),
        h('div', { className: 'tpsx-kpi-value' }, value),
        foot !== undefined ? h('div', { className: 'tpsx-kpi-foot' }, foot) : null,
      )
    }

    function ProviderTable({ t, data, provider, toggleProvider, colorFor }) {
      const totals = data.totals
      return h('section', { className: 'tpsx-card tpsx-provider-card' },
        h('div', { className: 'tpsx-card-head' },
          h('div', null,
            h('h2', { className: 'tpsx-card-title' }, t('providerTable')),
            h('p', { className: 'tpsx-card-note' }, t('providerTableNote')),
          ),
          data.provider !== null
            ? h('button', {
                type: 'button',
                className: 'tpsx-text-button',
                onClick: () => toggleProvider(data.provider),
              }, t('clearFilter'))
            : null,
        ),
        h('div', { className: 'tpsx-table-wrap tpsx-provider-table-wrap' },
          h('table', { className: 'tpsx-table', 'aria-label': t('tableAria') },
            h('thead', null,
              h('tr', null,
                h('th', { scope: 'col' }, t('provider')),
                h('th', { scope: 'col', className: 'tpsx-num' }, t('avgTps')),
                h('th', { scope: 'col', className: 'tpsx-num' }, t('ttft')),
                h('th', { scope: 'col', className: 'tpsx-num' }, t('errorRate')),
                h('th', { scope: 'col', className: 'tpsx-num' }, t('turns')),
                h('th', { scope: 'col', className: 'tpsx-num' }, t('tokens')),
                h('th', { scope: 'col', className: 'tpsx-num' }, t('decodeTime')),
                h('th', { scope: 'col', className: 'tpsx-share-col' }, data.provider !== null ? t('shareOverall') : t('share')),
              ),
            ),
            h('tbody', null,
              data.providers.map(entry => {
                const active = provider === entry.provider
                const errorTitle = entry.errorCodes.length > 0
                  ? entry.errorCodes.map(code => `${code.code} × ${code.count}`).join('\n')
                  : t('noErrors')
                return h('tr', {
                  key: entry.provider,
                  className: active ? 'tpsx-tr tpsx-tr-active' : 'tpsx-tr',
                },
                  h('td', { className: 'tpsx-provider-cell' },
                    h('button', {
                      type: 'button',
                      className: 'tpsx-provider-button',
                      onClick: () => toggleProvider(entry.provider),
                      'aria-pressed': active,
                      title: t('filterByProvider', { provider: providerLabel(entry.provider, t) }),
                    },
                      h('span', { className: 'tpsx-swatch', style: { background: colorFor(entry.provider) } }),
                      h('span', { className: 'tpsx-provider-name' }, providerLabel(entry.provider, t)),
                      active ? h('span', { className: 'tpsx-mini-tag' }, t('selected')) : null,
                    ),
                    entry.models.length > 0
                      ? h('div', { className: 'tpsx-model-list' },
                          entry.models.slice(0, 3).map(model => h('span', {
                            key: model.model || 'unknown',
                            className: 'tpsx-model',
                          }, model.model || t('unknownProvider'))),
                          entry.models.length > 3
                            ? h('span', { className: 'tpsx-model tpsx-model-more' }, `+${entry.models.length - 3}`)
                            : null,
                        )
                      : null,
                  ),
                  h('td', { className: 'tpsx-num' },
                    h('span', { className: 'tpsx-metric-strong' }, formatTps(entry.avgTps)),
                    h('span', { className: 'tpsx-metric-sub' },
                      `${t('medianTps')} ${formatTps(entry.medianTps)} · ${t('p90Tps')} ${formatTps(entry.p90Tps)}`),
                  ),
                  h('td', { className: 'tpsx-num', title: entry.ttftMeasured > 0 ? `${t('ttftMeasured')}: ${entry.ttftMeasured}` : t('noMeasurements') },
                    h('span', { className: 'tpsx-metric-strong' }, entry.ttftMeasured > 0 ? formatLatency(entry.ttftAvgMs) : '—'),
                    h('span', { className: 'tpsx-metric-sub' },
                      entry.ttftMeasured > 0 ? `${t('p90Tps')} ${formatLatency(entry.ttftP90Ms)}` : t('noMeasurements')),
                  ),
                  h('td', { className: 'tpsx-num', title: errorTitle },
                    h('span', { className: entry.errors > 0 ? 'tpsx-metric-strong tpsx-metric-error' : 'tpsx-metric-strong' },
                      entry.requests > 0 ? formatPercent(entry.errorRate) : '—'),
                    h('span', { className: 'tpsx-metric-sub' },
                      `${formatNumber(entry.errors, 0)} / ${formatNumber(entry.requests, 0)}`),
                  ),
                  h('td', { className: 'tpsx-num' },
                    h('span', { className: 'tpsx-metric-strong' }, formatNumber(entry.turns, 0)),
                    h('span', { className: 'tpsx-metric-sub' }, t('successesCount', { count: formatNumber(entry.successes, 0) })),
                  ),
                  h('td', { className: 'tpsx-num' }, formatCompact(entry.tokens)),
                  h('td', { className: 'tpsx-num tpsx-muted' }, formatSeconds(entry.decodeMs)),
                  h('td', { className: 'tpsx-share-col' },
                    h('div', { className: 'tpsx-share' },
                      h('div', { className: 'tpsx-share-track' },
                        h('div', {
                          className: 'tpsx-share-fill',
                          style: { width: `${clamp(entry.share * 100, 0, 100)}%`, background: colorFor(entry.provider) },
                        }),
                      ),
                      h('span', { className: 'tpsx-share-value' }, formatPercent(entry.share)),
                    ),
                  ),
                )
              }),
            ),
          ),
        ),
        h('div', { className: 'tpsx-mobile-providers' },
          data.providers.map(entry => {
            const active = provider === entry.provider
            const errorTitle = entry.errorCodes.length > 0
              ? entry.errorCodes.map(code => `${code.code} × ${code.count}`).join('\n')
              : t('noErrors')
            return h('div', { key: entry.provider, className: active ? 'tpsx-mobile-provider tpsx-mobile-provider-active' : 'tpsx-mobile-provider' },
              h('button', {
                type: 'button',
                className: 'tpsx-provider-button',
                onClick: () => toggleProvider(entry.provider),
                'aria-pressed': active,
              },
                h('span', { className: 'tpsx-swatch', style: { background: colorFor(entry.provider) } }),
                h('span', { className: 'tpsx-provider-name' }, providerLabel(entry.provider, t)),
                active ? h('span', { className: 'tpsx-mini-tag' }, t('selected')) : null,
              ),
              h('div', { className: 'tpsx-mobile-metrics' },
                h('div', { className: 'tpsx-mobile-metric' },
                  h('span', { className: 'tpsx-mobile-label' }, t('avgTps')),
                  h('strong', null, formatTps(entry.avgTps)),
                  h('span', { className: 'tpsx-mobile-sub' }, `${t('medianTps')} ${formatTps(entry.medianTps)} · ${t('p90Tps')} ${formatTps(entry.p90Tps)}`),
                ),
                h('div', { className: 'tpsx-mobile-metric' },
                  h('span', { className: 'tpsx-mobile-label' }, t('ttft')),
                  h('strong', null, entry.ttftMeasured > 0 ? formatLatency(entry.ttftAvgMs) : '—'),
                  h('span', { className: 'tpsx-mobile-sub' }, entry.ttftMeasured > 0 ? `P90 ${formatLatency(entry.ttftP90Ms)}` : t('noMeasurements')),
                ),
                h('div', { className: 'tpsx-mobile-metric' },
                  h('span', { className: 'tpsx-mobile-label' }, t('errorRate')),
                  h('strong', { className: entry.errors > 0 ? 'tpsx-metric-error' : undefined }, entry.requests > 0 ? formatPercent(entry.errorRate) : '—'),
                  h('span', { className: 'tpsx-mobile-sub', title: errorTitle }, `${formatNumber(entry.errors, 0)} / ${formatNumber(entry.requests, 0)}`),
                ),
                h('div', { className: 'tpsx-mobile-metric' },
                  h('span', { className: 'tpsx-mobile-label' }, t('turns')),
                  h('strong', null, formatNumber(entry.turns, 0)),
                  h('span', { className: 'tpsx-mobile-sub' }, t('successesCount', { count: formatNumber(entry.successes, 0) })),
                ),
                h('div', { className: 'tpsx-mobile-metric' },
                  h('span', { className: 'tpsx-mobile-label' }, t('tokens')),
                  h('strong', null, formatCompact(entry.tokens)),
                  h('span', { className: 'tpsx-mobile-sub' }, formatSeconds(entry.decodeMs)),
                ),
                h('div', { className: 'tpsx-mobile-metric' },
                  h('span', { className: 'tpsx-mobile-label' }, t('share')),
                  h('strong', null, formatPercent(entry.share)),
                  h('span', { className: 'tpsx-mobile-sub' }, `${formatNumber(entry.models.length, 0)} ${t('models')}`),
                ),
              ),
            )
          }),
        ),
        data.provider !== null
          ? h('div', { className: 'tpsx-card-foot' },
              t('filterByProvider', { provider: providerLabel(data.provider, t) }) + ' · '
              + t('turnsCount', { count: formatNumber(totals.turns, 0) }) + ' · '
              + t('errorRate') + ' ' + (totals.requests > 0 ? formatPercent(totals.errorRate) : '—'))
          : null,
      )
    }

    function MeasurementNote({ t, scan }) {
      const excluded = (scan?.noUsage ?? 0) + (scan?.noTiming ?? 0) + (scan?.interrupted ?? 0) + (scan?.invalid ?? 0)
      return h('section', { className: 'tpsx-card tpsx-note-card' },
        h('div', { className: 'tpsx-card-head' },
          h('h2', { className: 'tpsx-card-title' }, t('detail')),
        ),
        h('p', { className: 'tpsx-formula' }, t('tpsFormula')),
        h('p', { className: 'tpsx-formula' }, t('ttftFormula')),
        h('p', { className: 'tpsx-formula' }, t('errorFormula')),
        h('p', { className: 'tpsx-card-note' }, t('tpsCaveat')),
        h('p', { className: 'tpsx-card-note' }, t('turnSampleNote')),
        h('p', { className: 'tpsx-card-note' }, t('autoRefresh')),
        scan !== undefined
          ? h('dl', { className: 'tpsx-facts' },
              h('div', null, h('dt', null, t('measured')), h('dd', null, `${formatNumber(scan.measuredResponses, 0)} / ${formatNumber(scan.responses, 0)}`)),
              h('div', null, h('dt', null, t('coverageLabel')), h('dd', null, formatPercent(scan.coverage ?? 0))),
              h('div', null, h('dt', null, t('ttftMeasured')), h('dd', null, `${formatNumber(scan.ttftMeasured, 0)} / ${formatNumber((scan.requests ?? 0) - (scan.errors ?? 0), 0)}`)),
              h('div', null, h('dt', null, t('errorRate')), h('dd', null, `${formatNumber(scan.errors, 0)} / ${formatNumber(scan.requests, 0)} · ${formatPercent(scan.errorRate ?? 0)}`)),
              excluded > 0
                ? h('div', null, h('dt', null, t('excludedLabel')), h('dd', null, formatNumber(excluded, 0)))
                : null,
              h('div', null, h('dt', null, t('scanTime')), h('dd', null, formatSeconds(scan.durationMs ?? 0))),
            )
          : null,
      )
    }

    function ErrorBreakdown({ t, totals }) {
      const codes = Array.isArray(totals.errorCodes) ? totals.errorCodes : []
      const shown = codes.reduce((sum, entry) => sum + entry.count, 0)
      const other = Math.max(0, totals.errors - shown)
      const rows = other > 0 ? [...codes, { code: t('otherErrors'), count: other }] : codes
      const max = rows.reduce((value, entry) => Math.max(value, entry.count), 0)
      return h('section', { className: 'tpsx-card tpsx-error-card-panel' },
        h('div', { className: 'tpsx-card-head' },
          h('div', null,
            h('h2', { className: 'tpsx-card-title' }, t('errorBreakdown')),
            h('p', { className: 'tpsx-card-note' }, t('errorBreakdownNote')),
          ),
          h('span', { className: 'tpsx-mini-pill' }, `${t('errors')} ${formatNumber(totals.errors, 0)} / ${formatNumber(totals.requests, 0)}`),
        ),
        rows.length === 0
          ? h('div', { className: 'tpsx-error-empty' }, t('noErrors'))
          : h('ul', { className: 'tpsx-error-list' },
              rows.map(code => h('li', { key: code.code, className: 'tpsx-error-row' },
                h('span', { className: 'tpsx-error-code' }, code.code),
                h('span', { className: 'tpsx-error-track' },
                  h('span', {
                    className: 'tpsx-error-fill',
                    style: { width: `${max > 0 ? (code.count / max) * 100 : 0}%` },
                  }),
                ),
                h('span', { className: 'tpsx-error-count' }, formatNumber(code.count, 0)),
                h('span', { className: 'tpsx-error-share' }, formatPercent(totals.errors > 0 ? code.count / totals.errors : 0)),
              )),
            ),
      )
    }

    function LineCard({ t, title, note, aria, series, xKind, range, zone, metric = 'tps' }) {
      return h('section', { className: 'tpsx-card' },
        h('div', { className: 'tpsx-card-head' },
          h('div', null,
            h('h2', { className: 'tpsx-card-title' }, title),
            h('p', { className: 'tpsx-card-note' }, note),
          ),
          h('span', { className: 'tpsx-card-hint' }, t('legendHint')),
        ),
        h(LineChart, { t, series, xKind, range, aria, zone, metric }),
      )
    }

    function LineChart({ t, series, xKind, range, aria, zone, metric = 'tps' }) {
      const [container, width] = useElementWidth()
      const keys = series.map(entry => entry.key).join('\u0000')
      const [hidden, setHidden] = useState(() => new Set())
      const [hover, setHover] = useState(null)
      useEffect(() => {
        setHidden(new Set())
        setHover(null)
      }, [keys, range?.[0], range?.[1], xKind])
      const visible = series.filter(entry => !hidden.has(entry.key))
      const height = 276
      const compact = width < 560
      const margin = { top: 16, right: compact ? 12 : 22, bottom: 34, left: compact ? 38 : 48 }
      const plotWidth = Math.max(10, width - margin.left - margin.right)
      const plotHeight = height - margin.top - margin.bottom
      const anyData = visible.some(entry => entry.points.some(point => Number.isFinite(point.y)))
      const xValues = useMemo(() => {
        const values = new Set()
        for (const entry of visible) for (const point of entry.points) values.add(point.x)
        return [...values].sort((left, right) => left - right)
      }, [visible])
      let xMin = range?.[0] ?? (xValues[0] ?? 0)
      let xMax = range?.[1] ?? (xValues.at(-1) ?? 1)
      if (xKind === 'date' && xMax > xMin) xMax -= 1
      if (xKind === 'date' && xValues.length === 1
        && (range === undefined || (range[1] - range[0]) <= 129_600_000)) {
        xMin = xValues[0] - 43_200_000
        xMax = xValues[0] + 43_200_000
      }
      if (xMax <= xMin) xMax = xMin + 1
      let maxY = 0
      for (const entry of visible) for (const point of entry.points) if (Number.isFinite(point.y)) maxY = Math.max(maxY, point.y)
      const yScaleConfig = niceScale(maxY * 1.08)
      const yMax = yScaleConfig.max
      const xScale = value => margin.left + ((value - xMin) / (xMax - xMin)) * plotWidth
      const yScale = value => margin.top + plotHeight - (value / yMax) * plotHeight
      const yTicks = []
      for (let value = 0; value <= yMax + yScaleConfig.step / 1000; value += yScaleConfig.step) yTicks.push(value)
      const dateTicks = useMemo(() => {
        if (xKind !== 'date') return []
        const span = Math.max(1, Math.round((xMax - xMin) / 86_400_000))
        const count = span <= 1 ? 1 : span <= 7 ? span : Math.min(6, Math.max(2, Math.round(span / 5)))
        if (count === 1) return [{ value: xMin + (xMax - xMin) / 2, anchor: 'middle' }]
        const ticks = []
        for (let index = 0; index < count; index += 1) {
          const ratio = count === 1 ? 0.5 : index / (count - 1)
          ticks.push({
            value: xMin + (xMax - xMin) * ratio,
            anchor: index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle',
          })
        }
        return ticks
      }, [xKind, xMin, xMax])
      const hourTicks = useMemo(() => {
        if (xKind !== 'hour') return []
        return [0, 4, 8, 12, 16, 20, 23].map(value => ({ value, anchor: value === 0 ? 'start' : value === 23 ? 'end' : 'middle' }))
      }, [xKind])
      const ticks = xKind === 'date' ? dateTicks : hourTicks

      const onMove = event => {
        const svg = event.currentTarget.ownerSVGElement
        const rect = (svg ?? event.currentTarget).getBoundingClientRect()
        const px = clamp(event.clientX - rect.left, margin.left, margin.left + plotWidth)
        const target = xMin + ((px - margin.left) / plotWidth) * (xMax - xMin)
        let nearest = xValues[0] ?? xMin
        let distance = Infinity
        for (const value of xValues) {
          const next = Math.abs(value - target)
          if (next < distance) { distance = next; nearest = value }
        }
        const x = xScale(nearest)
        setHover({ value: nearest, x })
      }

      const tooltipRows = hover === null
        ? []
        : visible.map(entry => ({
            key: entry.key,
            label: entry.label,
            color: entry.color,
            point: entry.points.find(point => point.x === hover.value) ?? null,
          }))
      const tooltipLeft = hover === null ? 0 : clamp(hover.x + 12, 8, Math.max(8, width - 248))
      const tooltipLabel = hover === null
        ? ''
        : xKind === 'date'
          ? `${dateKeyInZone(hover.value, zone)} · ${weekday(dateKeyInZone(hover.value, zone))}`
          : `${pad2(hover.value)}:00–${pad2((hover.value + 1) % 24)}:00`

      return h('div', { className: 'tpsx-chart', ref: container },
        h('div', { className: 'tpsx-legend', role: 'group', 'aria-label': t('provider') },
          series.map(entry => h('button', {
            key: entry.key,
            type: 'button',
            className: hidden.has(entry.key) ? 'tpsx-legend-item tpsx-legend-off' : 'tpsx-legend-item',
            onClick: () => setHidden(previous => {
              const next = new Set(previous)
              if (next.has(entry.key)) next.delete(entry.key)
              else next.add(entry.key)
              return next
            }),
            'aria-pressed': !hidden.has(entry.key),
          },
            h('span', { className: 'tpsx-legend-dot', style: { background: entry.color } }),
            h('span', null, entry.label),
          )),
        ),
        h('div', { className: 'tpsx-chart-canvas', style: { height } },
          anyData
            ? h('svg', {
                width,
                height,
                viewBox: `0 0 ${width} ${height}`,
                role: 'img',
                tabIndex: 0,
                'aria-label': aria,
              },
              h('title', null, aria),
              h('desc', null, `${series.map(entry => entry.label).join(', ')}. ${metric === 'ttft' ? t('ttft') : t('avgTps')} up to ${metric === 'ttft' ? formatLatency(maxY) : `${formatTps(maxY)} tok/s`}.`),
              yTicks.map((tick, index) => h('g', { key: `y-${index}` },
                h('line', {
                  x1: margin.left, x2: margin.left + plotWidth,
                  y1: yScale(tick), y2: yScale(tick),
                  style: { stroke: 'var(--dsw-alias-border-l1, rgba(127,127,127,.18))', strokeWidth: 1 },
                }),
                h('text', {
                  x: margin.left - 8, y: yScale(tick) + 4,
                  textAnchor: 'end',
                  style: { fill: 'var(--dsw-alias-label-tertiary, #888)', fontSize: 10 },
                }, metric === 'ttft' ? formatLatency(tick) : formatNumber(tick, Number.isInteger(tick) ? 0 : 1)),
              )),
              ticks.map((tick, index) => h('text', {
                key: `x-${index}`,
                x: xScale(tick.value),
                y: height - 10,
                textAnchor: tick.anchor,
                style: { fill: 'var(--dsw-alias-label-tertiary, #888)', fontSize: 10 },
              }, xKind === 'date'
                ? tickDateLabel(tick.value, zone)
                : pad2(tick.value))),
              visible.map(entry => h('path', {
                key: entry.key,
                d: linePath(entry.points, xScale, yScale),
                fill: 'none',
                style: { stroke: entry.color, strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round' },
              })),
              visible.map(entry => entry.points.filter(point => Number.isFinite(point.y)).map(point => (
                (entry.points.length <= 32 || xKind === 'hour')
                  ? h('circle', {
                      key: `${entry.key}-${point.x}`,
                      cx: xScale(point.x),
                      cy: yScale(point.y),
                      r: 2.6,
                      style: { fill: entry.color, stroke: 'var(--dsw-alias-bg-layer-1, #fff)', strokeWidth: 1 },
                    })
                  : null
              ))),
              hover !== null
                ? h('g', { style: { pointerEvents: 'none' } },
                    h('line', {
                      x1: hover.x, x2: hover.x,
                      y1: margin.top, y2: margin.top + plotHeight,
                      style: { stroke: 'var(--dsw-alias-label-tertiary, #888)', strokeWidth: 1, strokeDasharray: '3 3' },
                    }),
                    tooltipRows.map(row => row.point !== null && Number.isFinite(row.point.y)
                      ? h('circle', {
                          key: `hover-${row.key}`,
                          cx: hover.x,
                          cy: yScale(row.point.y),
                          r: 3.8,
                          style: { fill: row.color, stroke: 'var(--dsw-alias-bg-layer-1, #fff)', strokeWidth: 1.5 },
                        })
                      : null),
                  )
                : null,
              h('rect', {
                x: margin.left,
                y: margin.top,
                width: plotWidth,
                height: plotHeight,
                fill: 'transparent',
                style: { cursor: 'crosshair' },
                onPointerMove: onMove,
                onPointerDown: onMove,
                onPointerLeave: () => setHover(null),
              }),
            )
            : h('div', { className: 'tpsx-chart-empty' }, t('chartEmpty')),
          hover !== null
            ? h('div', {
                className: 'tpsx-tooltip',
                style: { left: tooltipLeft },
                role: 'status',
              },
                h('div', { className: 'tpsx-tooltip-title' }, tooltipLabel),
                tooltipRows.map(row => {
                  const measured = row.point !== null && Number.isFinite(row.point.y)
                  return h('div', { key: row.key, className: 'tpsx-tooltip-row' },
                    h('span', { className: 'tpsx-legend-dot', style: { background: row.color } }),
                    h('span', { className: 'tpsx-tooltip-label' }, row.label),
                    h('span', { className: 'tpsx-tooltip-value' }, measured
                      ? (metric === 'ttft' ? formatLatency(row.point.y) : `${formatTps(row.point.y)} tok/s`)
                      : t('tooltipNoValue')),
                    measured
                      ? h('span', { className: 'tpsx-tooltip-meta' },
                          metric === 'ttft'
                            ? t('requestsCount', { count: formatNumber(row.point.requests ?? 0, 0) })
                            : t('turnsCount', { count: formatNumber(row.point.turns ?? 0, 0) }))
                      : null,
                  )
                }),
              )
            : null,
        ),
        anyData ? h(ChartDataTable, { t, series: visible, xKind, zone, metric }) : null,
      )
    }

    function ChartDataTable({ t, series, xKind, zone, metric = 'tps' }) {
      const values = new Set()
      for (const entry of series) for (const point of entry.points) values.add(point.x)
      const xValues = [...values].sort((left, right) => left - right)
      return h('details', { className: 'tpsx-data-details' },
        h('summary', null, t('dataTable')),
        h('div', { className: 'tpsx-data-scroll' },
          h('table', { className: 'tpsx-data-table', 'aria-label': t('dataTable') },
            h('thead', null,
              h('tr', null,
                h('th', { scope: 'col' }, xKind === 'date' ? t('day') : t('hour')),
                series.map(entry => h('th', { key: entry.key, scope: 'col' }, `${entry.label} (${metric === 'ttft' ? 'TTFT' : 'tok/s'})`)),
              ),
            ),
            h('tbody', null,
              xValues.map(value => {
                const key = xKind === 'date' ? dateKeyInZone(value, zone) : pad2(value)
                return h('tr', { key: value },
                  h('th', { scope: 'row' }, key),
                  series.map(entry => {
                    const point = entry.points.find(candidate => candidate.x === value)
                    return h('td', { key: entry.key }, point !== null && point !== undefined && Number.isFinite(point.y)
                      ? (metric === 'ttft' ? formatLatency(point.y) : formatTps(point.y))
                      : '—')
                  }),
                )
              }),
            ),
          ),
        ),
      )
    }

    function linePath(points, xScale, yScale) {
      let path = ''
      let open = false
      for (const point of points) {
        if (!Number.isFinite(point.y)) {
          open = false
          continue
        }
        path += `${open ? 'L' : 'M'}${xScale(point.x).toFixed(1)},${yScale(point.y).toFixed(1)}`
        open = true
      }
      return path
    }

    function HeatmapCard({ t, data }) {
      const heatmap = data.heatmap
      const values = []
      for (const row of heatmap.rows) {
        for (const cell of row.cells) if (cell !== null) values.push(cell.avgTps)
      }
      values.sort((left, right) => left - right)
      const max = values[Math.min(values.length - 1, Math.floor(values.length * 0.9))] ?? 0
      const slots = 24 / heatmap.slotHours
      const activeLabel = data.provider === null ? t('allProviders') : providerLabel(data.provider, t)
      return h('section', { className: 'tpsx-card tpsx-heat-card' },
        h('div', { className: 'tpsx-card-head' },
          h('div', null,
            h('h2', { className: 'tpsx-card-title' }, t('heatmap')),
            h('p', { className: 'tpsx-card-note' }, t('heatmapNote')),
          ),
          h('div', { className: 'tpsx-heat-meta' },
            h('span', { className: 'tpsx-mini-pill' }, activeLabel),
            heatmap.truncated
              ? h('span', { className: 'tpsx-mini-pill tpsx-warn' }, t('heatmapTruncated', { shown: heatmap.shownDays, total: heatmap.totalDays }))
              : null,
          ),
        ),
        heatmap.rows.length === 0
          ? h('div', { className: 'tpsx-chart-empty' }, t('chartEmpty'))
          : h('div', { className: 'tpsx-heat-wrap' },
              h('div', { className: 'tpsx-heat-scroll', style: { maxHeight: Math.min(480, 56 + heatmap.rows.length * 24) } },
                h('table', { className: 'tpsx-heat-table', 'aria-label': t('heatmapAria') },
                  h('thead', null,
                    h('tr', null,
                      h('th', { scope: 'col', className: 'tpsx-heat-date' }, t('day')),
                      Array.from({ length: slots }, (_, slot) => h('th', { key: slot, scope: 'col', className: 'tpsx-heat-hour' },
                        `${pad2(slot * heatmap.slotHours)}–${pad2((slot + 1) * heatmap.slotHours)}`,
                      )),
                    ),
                  ),
                  h('tbody', null,
                    heatmap.rows.map(row => h('tr', { key: row.date },
                      h('th', { scope: 'row', className: 'tpsx-heat-date' },
                        h('span', { className: 'tpsx-heat-day' }, shortDate(row.date)),
                        h('span', { className: 'tpsx-heat-weekday' }, weekday(row.date)),
                      ),
                      row.cells.map((cell, slot) => {
                        const label = cell === null
                          ? `${row.date} ${pad2(slot * heatmap.slotHours)}:00 · ${t('noMeasurements')}`
                          : `${row.date} ${pad2(slot * heatmap.slotHours)}:00–${pad2((slot + 1) * heatmap.slotHours)}:00 · ${formatTps(cell.avgTps)} tok/s · ${t('turnsCount', { count: formatNumber(cell.turns, 0) })}`
                        return h('td', {
                          key: slot,
                          className: cell === null ? 'tpsx-heat-cell tpsx-heat-empty' : 'tpsx-heat-cell',
                          style: cell === null ? undefined : heatCellStyle(cell.avgTps, max),
                          title: label,
                          'aria-label': label,
                        }, cell !== null && max > 0
                          ? h('span', { className: 'tpsx-heat-value' }, formatNumber(cell.avgTps, 0))
                          : null)
                      }),
                    )),
                  ),
                ),
              ),
              h('div', { className: 'tpsx-heat-legend' },
                h('span', null, t('heatLegendLow')),
                h('span', { className: 'tpsx-heat-scale' },
                  [0.12, 0.3, 0.5, 0.7, 0.9].map((ratio, index) => h('span', {
                    key: index,
                    className: 'tpsx-heat-swatch',
                    style: heatCellStyle(max * ratio, max),
                  })),
                ),
                h('span', null, t('heatLegendHigh')),
              ),
            ),
      )
    }

    function heatCellStyle(value, max) {
      const ratio = max > 0 ? clamp(value / max, 0, 1) : 0
      const intensity = Math.round(10 + Math.pow(ratio, 0.72) * 80)
      return {
        background: `color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) ${intensity}%, var(--dsw-alias-bg-layer-2, #f1f3f7))`,
      }
    }

    function ScanningState({ t, progress }) {
      const done = Number.isFinite(progress?.scanned) ? progress.scanned : 0
      const total = Number.isFinite(progress?.total) ? progress.total : 0
      const ratio = total > 0 ? clamp(done / total, 0, 1) : 0
      return h('div', { className: 'tpsx-empty-card tpsx-scan-card', role: 'status', 'aria-live': 'polite' },
        h('div', { className: 'tpsx-scan-orb' },
          h('span', { className: 'tpsx-pulse tpsx-pulse-large' }),
        ),
        h('h2', null, t('scanProgress', { done: formatNumber(done, 0), total: formatNumber(total, 0) })),
        h('p', null, t('scanHint')),
        h('div', { className: 'tpsx-progress' },
          h('div', { className: 'tpsx-progress-fill', style: { width: `${total > 0 ? ratio * 100 : 18}%` } }),
        ),
        progress?.cached > 0
          ? h('div', { className: 'tpsx-scan-sub' }, t('scanCached', { count: formatNumber(progress.cached, 0) }))
          : null,
      )
    }

    function LoadingState({ t }) {
      return h('div', { className: 'tpsx-stack', 'aria-busy': 'true', role: 'status', 'aria-live': 'polite' },
        h('div', { className: 'tpsx-skeleton-band' },
          [0, 1, 2, 3].map(index => h('div', { key: index, className: 'tpsx-skeleton tpsx-skeleton-kpi' })),
        ),
        h('div', { className: 'tpsx-skeleton tpsx-skeleton-chart' }),
        h('span', { className: 'tpsx-visually-hidden' }, t('refreshing')),
      )
    }

    function ErrorState({ t, error, retry }) {
      return h('div', { className: 'tpsx-empty-card tpsx-error-card', role: 'alert' },
        h('div', { className: 'tpsx-error-mark', 'aria-hidden': 'true' }, '!'),
        h('h2', null, t('loadError')),
        h('p', { className: 'tpsx-error-message' }, error ?? ''),
        h('button', { type: 'button', className: 'tpsx-button tpsx-button-primary', onClick: retry }, t('retry')),
      )
    }

    function EmptyState({ t, data }) {
      return h('div', { className: 'tpsx-empty-card' },
        h('div', { className: 'tpsx-empty-glyph', 'aria-hidden': 'true' },
          h('span', null, t('noDataGlyph')),
        ),
        h('h2', null, t('noData')),
        h('p', null, t('noDataHint')),
        data !== null
          ? h('div', { className: 'tpsx-empty-meta' },
              h('span', null, t('rangeLabel', { from: data.range.from, to: data.range.to })),
              h('span', { className: 'tpsx-dot-sep' }, '·'),
              h('span', null, t('rangeSummary', { turns: '0', responses: '0', errors: '0' })),
            )
          : null,
      )
    }

    function RefreshIcon({ size = 14, spinning = false }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': 'true',
        className: spinning ? 'tpsx-spin' : undefined,
      },
        h('path', {
          d: 'M20 12a8 8 0 1 1-2.4-5.7',
          stroke: 'currentColor',
          strokeWidth: 2,
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M20 4v6h-6',
          stroke: 'currentColor',
          strokeWidth: 2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    function PanelIcon({ size = 18 }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': 'true',
      },
        h('path', {
          d: 'M4 16a8 8 0 0 1 16 0',
          stroke: 'currentColor',
          strokeOpacity: 0.35,
          strokeWidth: 2,
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M4 16a8 8 0 0 1 10.3-7.5',
          stroke: 'currentColor',
          strokeWidth: 2,
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M12 16l4-5',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
        }),
        h('circle', { cx: 12, cy: 16, r: 2, fill: 'currentColor' }),
      )
    }

    const STYLE = `
.tpsx-page {
  box-sizing: border-box;
  height: 100%;
  overflow: auto;
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dsw-alias-label-primary, #111);
  font-family: var(--dsw-font-family, system-ui, sans-serif);
}
.tpsx-page *, .tpsx-page *::before, .tpsx-page *::after { box-sizing: border-box; }
.tpsx-page button { font: inherit; }
.tpsx-page button:focus-visible, .tpsx-page input:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #4d6bfe));
  outline-offset: 2px;
}
.tpsx-shell {
  max-width: 1180px;
  margin: 0 auto;
  padding: calc(var(--dsh-frame-top-clearance, 0px) + 24px) 24px 48px;
}
.tpsx-stack { display: flex; flex-direction: column; gap: 16px; }
.tpsx-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 20px;
}
.tpsx-heading { min-width: 0; }
.tpsx-eyebrow {
  color: var(--dsw-alias-state-business-primary, #4d6bfe);
  font-size: 10px;
  font-weight: 750;
  letter-spacing: .16em;
  text-transform: uppercase;
}
.tpsx-title-row { display: flex; align-items: center; gap: 10px; margin-top: 3px; }
.tpsx-title {
  margin: 0;
  font-size: 24px;
  line-height: 1.2;
  letter-spacing: -.025em;
  font-weight: 680;
}
.tpsx-subtitle {
  max-width: 72ch;
  margin: 7px 0 0;
  color: var(--dsw-alias-label-secondary, #555);
  font-size: 13px;
  line-height: 1.55;
}
.tpsx-header-actions { display: flex; align-items: center; gap: 14px; flex: none; padding-top: 8px; }
.tpsx-updated {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--dsw-alias-label-tertiary, #888);
  font-size: 10.5px;
  white-space: nowrap;
}
.tpsx-dot-sep { opacity: .55; }
.tpsx-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--dsw-alias-border-l2, #ddd);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1, #fff);
  color: var(--dsw-alias-label-primary, #111);
  font-size: 12px;
  cursor: pointer;
  transition: background-color .16s ease, border-color .16s ease, opacity .16s ease;
}
.tpsx-button:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, #f3f4f6); }
.tpsx-button:disabled { opacity: .6; cursor: default; }
.tpsx-button-primary {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-state-business-primary, #4d6bfe));
  color: var(--dsw-alias-label-primary-foreground, #fff);
}
.tpsx-button-primary:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-button-primary-fill, #4d6bfe) 88%, #000);
}
.tpsx-filterbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 14px 22px;
  padding: 13px 15px;
  border: 1px solid var(--dsw-alias-border-l2, #ddd);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1, #fff);
}
.tpsx-filter-group { display: flex; align-items: center; gap: 9px; min-width: 0; }
.tpsx-filter-label {
  color: var(--dsw-alias-label-tertiary, #888);
  font-size: 10px;
  font-weight: 650;
  letter-spacing: .06em;
  text-transform: uppercase;
  white-space: nowrap;
}
.tpsx-date-fields { display: flex; align-items: center; gap: 6px; }
.tpsx-date-field { display: flex; align-items: center; gap: 5px; }
.tpsx-date-field > span {
  color: var(--dsw-alias-label-tertiary, #888);
  font-size: 10.5px;
}
.tpsx-date-field input {
  height: 30px;
  padding: 0 7px;
  border: 1px solid var(--dsw-alias-border-l2, #ddd);
  border-radius: 7px;
  background: var(--dsw-alias-bg-layer-2, #f7f7f8);
  color: var(--dsw-alias-label-primary, #111);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}
.tpsx-date-arrow { color: var(--dsw-alias-label-tertiary, #999); font-size: 11px; }
.tpsx-resolved-range { color: var(--dsw-alias-label-secondary, #666); font-size: 11.5px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.tpsx-chip-row { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.tpsx-chip {
  height: 26px;
  padding: 0 9px;
  border: 1px solid var(--dsw-alias-border-l2, #ddd);
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #555);
  font-size: 11px;
  line-height: 24px;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color .16s ease, border-color .16s ease, color .16s ease;
}
.tpsx-chip:hover { background: var(--dsw-alias-interactive-bg-hover, #f3f4f6); color: var(--dsw-alias-label-primary, #111); }
.tpsx-chip-active, .tpsx-chip-active:hover {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-state-business-primary, #4d6bfe));
  color: var(--dsw-alias-label-primary-foreground, #fff);
}
.tpsx-zone {
  margin-left: auto;
  color: var(--dsw-alias-label-tertiary, #999);
  font-family: var(--ds-font-family-code, ui-monospace, monospace);
  font-size: 10px;
  white-space: nowrap;
}
.tpsx-busy-bar {
  position: relative;
  height: 2px;
  margin: 10px 0 0;
  overflow: hidden;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4d6bfe) 12%, transparent);
}
.tpsx-inline-error {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  margin-top: 10px;
  padding: 8px 11px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary, #d33) 30%, var(--dsw-alias-border-l2, #ddd));
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #d33) 6%, transparent);
  color: var(--dsw-alias-state-error-primary, #d33);
  font-size: 10.5px;
}
.tpsx-inline-error span { color: var(--dsw-alias-label-secondary, #666); overflow-wrap: anywhere; }
.tpsx-busy-bar::after {
  position: absolute;
  inset: 0;
  width: 36%;
  border-radius: inherit;
  background: var(--dsw-alias-state-business-primary, #4d6bfe);
  content: "";
  animation: tpsx-indeterminate 1.15s ease-in-out infinite;
}
@keyframes tpsx-indeterminate {
  0% { transform: translateX(-110%); }
  100% { transform: translateX(310%); }
}
.tpsx-stats-band {
  display: grid;
  grid-template-columns: 1.5fr repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.tpsx-kpi {
  display: flex;
  flex-direction: column;
  min-height: 106px;
  padding: 15px 16px 13px;
  border: 1px solid var(--dsw-alias-border-l2, #ddd);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1, #fff);
}
.tpsx-kpi-label {
  color: var(--dsw-alias-label-secondary, #666);
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: .02em;
}
.tpsx-kpi-value {
  margin-top: 6px;
  font-size: 29px;
  font-weight: 690;
  line-height: 1.05;
  letter-spacing: -.03em;
  font-variant-numeric: tabular-nums;
}
.tpsx-kpi-hero .tpsx-kpi-value { font-size: 38px; color: var(--dsw-alias-state-business-primary, #4d6bfe); }
.tpsx-kpi-unit { margin-left: 5px; font-size: 11px; font-weight: 500; letter-spacing: 0; color: var(--dsw-alias-label-tertiary, #888); }
.tpsx-kpi-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 7px;
  margin-top: auto;
  padding-top: 8px;
  color: var(--dsw-alias-label-tertiary, #888);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}
.tpsx-scan-note {
  grid-column: 1 / -1;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 9px 13px;
  border: 1px solid var(--dsw-alias-border-l1, #eee);
  border-radius: 9px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2, #f7f7f8) 64%, transparent);
}
.tpsx-scan-line { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 16px; }
.tpsx-scan-strong { color: var(--dsw-alias-label-secondary, #555); font-size: 11px; }
.tpsx-scan-muted { color: var(--dsw-alias-label-tertiary, #999); font-size: 10.5px; font-variant-numeric: tabular-nums; }
.tpsx-scan-sub { color: var(--dsw-alias-label-tertiary, #999); font-size: 10.5px; }
.tpsx-scan-warn { color: var(--dsw-alias-state-warn-label, #b45309); font-size: 10.5px; }
.tpsx-mobile-provider { padding: 10px 0; border-bottom: 1px solid var(--dsw-alias-border-l1, #eee); }
.tpsx-mobile-provider:first-child { padding-top: 0; }
.tpsx-mobile-provider:last-child { padding-bottom: 0; border-bottom: 0; }
.tpsx-mobile-provider-active { background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4d6bfe) 5%, transparent); border-radius: 8px; padding-left: 8px; padding-right: 8px; }
.tpsx-mobile-metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px 12px; margin-top: 8px; }
.tpsx-mobile-metric { display: flex; flex-direction: column; min-width: 0; }
.tpsx-mobile-label { color: var(--dsw-alias-label-tertiary, #888); font-size: 9px; letter-spacing: .03em; text-transform: uppercase; }
.tpsx-mobile-metric strong { margin-top: 1px; font-size: 14px; font-weight: 680; font-variant-numeric: tabular-nums; }
.tpsx-mobile-sub { overflow: hidden; margin-top: 1px; color: var(--dsw-alias-label-tertiary, #888); font-size: 9.5px; text-overflow: ellipsis; white-space: nowrap; }
.tpsx-two-col { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(260px, .85fr); gap: 16px; align-items: start; }
.tpsx-card {
  min-width: 0;
  padding: 17px 18px 16px;
  border: 1px solid var(--dsw-alias-border-l2, #ddd);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1, #fff);
}
.tpsx-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 13px;
}
.tpsx-card-title { margin: 0; font-size: 14.5px; font-weight: 650; letter-spacing: -.01em; }
.tpsx-card-note { max-width: 74ch; margin: 4px 0 0; color: var(--dsw-alias-label-secondary, #666); font-size: 11px; line-height: 1.5; }
.tpsx-card-hint { flex: none; color: var(--dsw-alias-label-tertiary, #999); font-size: 10px; padding-top: 2px; }
.tpsx-card-foot {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--dsw-alias-border-l1, #eee);
  color: var(--dsw-alias-label-tertiary, #888);
  font-size: 10.5px;
}
.tpsx-table-wrap { width: 100%; overflow-x: auto; }
.tpsx-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.tpsx-table th {
  padding: 0 8px 8px;
  border-bottom: 1px solid var(--dsw-alias-border-l2, #ddd);
  color: var(--dsw-alias-label-tertiary, #888);
  font-size: 10px;
  font-weight: 650;
  letter-spacing: .045em;
  text-align: left;
  text-transform: uppercase;
  white-space: nowrap;
}
.tpsx-table td { padding: 9px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1, #eee); vertical-align: middle; }
.tpsx-table tbody tr:last-child td { border-bottom: 0; }
.tpsx-tr { transition: background-color .14s ease; }
.tpsx-tr:hover { background: var(--dsw-alias-interactive-bg-hover, #f7f7f8); }
.tpsx-tr-active { background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4d6bfe) 6%, transparent); }
.tpsx-table .tpsx-num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.tpsx-metric-strong { display: block; font-weight: 650; }
.tpsx-metric-sub { display: block; margin-top: 2px; color: var(--dsw-alias-label-tertiary, #888); font-size: 9.5px; font-weight: 400; letter-spacing: 0; }
.tpsx-metric-error { color: var(--dsw-alias-state-error-primary, #d33); }
.tpsx-strong { font-weight: 650; }
.tpsx-muted { color: var(--dsw-alias-label-secondary, #666); }
.tpsx-provider-cell { min-width: 190px; }
.tpsx-mobile-providers { display: none; }
.tpsx-provider-button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary, #111);
  font-size: 11.5px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.tpsx-provider-button:hover .tpsx-provider-name { text-decoration: underline; text-underline-offset: 2px; }
.tpsx-swatch { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.tpsx-provider-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tpsx-mini-tag {
  padding: 0 4px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4d6bfe) 12%, transparent);
  color: var(--dsw-alias-state-business-primary, #4d6bfe);
  font-size: 8px;
  font-weight: 600;
}
.tpsx-model-list { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 4px; padding-left: 15px; }
.tpsx-model {
  max-width: 150px;
  overflow: hidden;
  padding: 0 4px;
  border-radius: 3px;
  background: var(--dsw-alias-bg-skeleton, rgba(127,127,127,.12));
  color: var(--dsw-alias-label-tertiary, #888);
  font-family: var(--ds-font-family-code, ui-monospace, monospace);
  font-size: 9.5px;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tpsx-share-col { width: 106px; }
.tpsx-share { display: flex; align-items: center; gap: 6px; }
.tpsx-share-track { width: 72px; height: 4px; overflow: hidden; border-radius: 999px; background: var(--dsw-alias-bg-skeleton, rgba(127,127,127,.16)); }
.tpsx-share-fill { height: 100%; border-radius: inherit; }
.tpsx-share-value { min-width: 32px; color: var(--dsw-alias-label-tertiary, #999); font-size: 10px; text-align: right; font-variant-numeric: tabular-nums; }
.tpsx-note-card { position: static; }
.tpsx-formula { margin: 0 0 9px; color: var(--dsw-alias-label-primary, #111); font-size: 12px; line-height: 1.65; }
.tpsx-facts { display: flex; flex-direction: column; gap: 7px; margin: 14px 0 0; padding-top: 11px; border-top: 1px solid var(--dsw-alias-border-l1, #eee); }
.tpsx-facts > div { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.tpsx-facts dt { color: var(--dsw-alias-label-tertiary, #888); font-size: 10px; }
.tpsx-facts dd { margin: 0; color: var(--dsw-alias-label-secondary, #555); font-size: 10.5px; text-align: right; }
.tpsx-error-list { display: flex; flex-direction: column; gap: 9px; margin: 0; padding: 0; list-style: none; }
.tpsx-error-row { display: grid; grid-template-columns: minmax(74px, auto) minmax(40px, 1fr) auto auto; align-items: center; gap: 8px; font-size: 10.5px; }
.tpsx-error-code { overflow: hidden; color: var(--dsw-alias-label-primary, #111); font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.tpsx-error-track { height: 5px; overflow: hidden; border-radius: 999px; background: var(--dsw-alias-bg-skeleton, rgba(127,127,127,.16)); }
.tpsx-error-fill { display: block; height: 100%; border-radius: inherit; background: var(--dsw-alias-state-error-primary, #ef4444); }
.tpsx-error-count { font-variant-numeric: tabular-nums; text-align: right; }
.tpsx-error-share { min-width: 34px; color: var(--dsw-alias-label-tertiary, #888); font-variant-numeric: tabular-nums; text-align: right; }
.tpsx-error-empty { padding: 22px 8px; color: var(--dsw-alias-label-tertiary, #888); font-size: 11.5px; text-align: center; }
.tpsx-chart { position: relative; min-width: 0; }
.tpsx-legend { display: flex; flex-wrap: wrap; gap: 3px 8px; margin: -3px 0 4px; }
.tpsx-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 4px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #555);
  font-size: 10.5px;
  cursor: pointer;
}
.tpsx-legend-item:hover { background: var(--dsw-alias-interactive-bg-hover, #f3f4f6); }
.tpsx-legend-off { opacity: .34; }
.tpsx-legend-off .tpsx-legend-dot { box-shadow: inset 0 0 0 1px var(--dsw-alias-bg-layer-1, #fff); }
.tpsx-legend-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
.tpsx-chart-canvas { position: relative; width: 100%; }
.tpsx-chart-canvas svg { display: block; overflow: visible; }
.tpsx-chart-canvas svg:focus-visible { outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #4d6bfe)); outline-offset: 2px; border-radius: 4px; }
.tpsx-chart-empty {
  display: grid;
  place-items: center;
  height: 160px;
  color: var(--dsw-alias-label-tertiary, #999);
  font-size: 11.5px;
}
.tpsx-tooltip {
  position: absolute;
  top: 8px;
  z-index: 5;
  min-width: 188px;
  max-width: 236px;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l3, #ccc);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2, #fff);
  box-shadow: 0 8px 24px color-mix(in srgb, #000 14%, transparent);
  color: var(--dsw-alias-label-primary, #111);
  font-size: 10.5px;
  pointer-events: none;
}
.tpsx-tooltip-title {
  margin-bottom: 5px;
  padding-bottom: 5px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, #eee);
  color: var(--dsw-alias-label-secondary, #555);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}
.tpsx-tooltip-row { display: flex; align-items: center; gap: 5px; line-height: 1.7; }
.tpsx-tooltip-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tpsx-tooltip-value { font-weight: 650; font-variant-numeric: tabular-nums; white-space: nowrap; }
.tpsx-tooltip-meta { color: var(--dsw-alias-label-tertiary, #999); font-size: 9.5px; white-space: nowrap; }
.tpsx-data-details { margin-top: 11px; padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l1, #eee); }
.tpsx-data-details > summary { width: max-content; cursor: pointer; color: var(--dsw-alias-label-secondary, #666); font-size: 10.5px; line-height: 1.5; }
.tpsx-data-details > summary:hover { color: var(--dsw-alias-label-primary, #111); }
.tpsx-data-scroll { max-height: 260px; margin-top: 7px; overflow: auto; border: 1px solid var(--dsw-alias-border-l1, #eee); border-radius: 7px; }
.tpsx-data-table { width: 100%; border-collapse: collapse; font-size: 10.5px; font-variant-numeric: tabular-nums; }
.tpsx-data-table th, .tpsx-data-table td { padding: 3px 7px; border-bottom: 1px solid var(--dsw-alias-border-l1, #eee); white-space: nowrap; }
.tpsx-data-table thead th { position: sticky; top: 0; z-index: 1; background: var(--dsw-alias-bg-layer-1, #fff); color: var(--dsw-alias-label-tertiary, #888); font-weight: 650; text-align: right; }
.tpsx-data-table thead th:first-child, .tpsx-data-table tbody th { text-align: left; }
.tpsx-data-table tbody th { color: var(--dsw-alias-label-secondary, #666); font-weight: 500; }
.tpsx-data-table td { color: var(--dsw-alias-label-primary, #111); text-align: right; }
.tpsx-data-table tr:last-child th, .tpsx-data-table tr:last-child td { border-bottom: 0; }
.tpsx-heat-card .tpsx-card-head { align-items: flex-start; }
.tpsx-heat-meta { display: flex; flex-wrap: wrap; gap: 5px; justify-content: flex-end; }
.tpsx-mini-pill {
  padding: 1px 6px;
  border: 1px solid var(--dsw-alias-border-l2, #ddd);
  border-radius: 999px;
  color: var(--dsw-alias-label-secondary, #666);
  font-size: 9.5px;
  white-space: nowrap;
}
.tpsx-mini-pill.tpsx-warn { color: var(--dsw-alias-state-warn-label, #b45309); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-label, #b45309) 35%, transparent); }
.tpsx-heat-scroll {
  width: 100%;
  overflow: auto;
  border: 1px solid var(--dsw-alias-border-l1, #eee);
  border-radius: 8px;
  scrollbar-gutter: stable;
}
.tpsx-heat-table { width: 100%; min-width: 520px; table-layout: fixed; border-collapse: separate; border-spacing: 3px; padding: 4px; font-size: 9.5px; }
.tpsx-heat-table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 2px 1px 4px;
  background: var(--dsw-alias-bg-layer-1, #fff);
  color: var(--dsw-alias-label-tertiary, #999);
  font-size: 8.5px;
  font-weight: 650;
  text-align: center;
  white-space: nowrap;
}
.tpsx-heat-table thead th.tpsx-heat-date { left: 0; z-index: 3; text-align: left; }
.tpsx-heat-date {
  position: sticky;
  left: 0;
  z-index: 1;
  width: 64px;
  min-width: 64px;
  max-width: 64px;
  padding: 0 5px 0 3px;
  background: var(--dsw-alias-bg-layer-1, #fff);
  text-align: left;
  white-space: nowrap;
}
.tpsx-heat-day { display: block; color: var(--dsw-alias-label-secondary, #666); font-size: 9.5px; font-variant-numeric: tabular-nums; }
.tpsx-heat-weekday { display: block; color: var(--dsw-alias-label-tertiary, #999); font-size: 9px; line-height: 1.15; }
.tpsx-heat-cell {
  height: 22px;
  padding: 0;
  border-radius: 4px;
  text-align: center;
  vertical-align: middle;
  font-variant-numeric: tabular-nums;
  cursor: default;
}
.tpsx-heat-empty { background: color-mix(in srgb, var(--dsw-alias-label-secondary, #888) 9%, transparent); }
.tpsx-heat-value { display: inline-block; padding: 0 2px; border-radius: 3px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1, #fff) 82%, transparent); color: var(--dsw-alias-label-primary, #111); font-size: 9.5px; font-weight: 650; line-height: 1.3; }
.tpsx-heat-legend { display: flex; align-items: center; justify-content: flex-end; gap: 5px; padding-top: 8px; color: var(--dsw-alias-label-tertiary, #999); font-size: 9.5px; }
.tpsx-heat-scale { display: inline-flex; gap: 2px; }
.tpsx-heat-swatch { width: 13px; height: 9px; border-radius: 2px; }
.tpsx-empty-card {
  max-width: 700px;
  margin: 40px auto;
  padding: 40px 42px;
  border: 1px solid var(--dsw-alias-border-l2, #ddd);
  border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1, #fff);
  text-align: center;
}
.tpsx-empty-card h2 { margin: 16px 0 0; font-size: 19px; font-weight: 650; letter-spacing: -.015em; }
.tpsx-empty-card p { max-width: 52ch; margin: 9px auto 0; color: var(--dsw-alias-label-secondary, #666); font-size: 12px; line-height: 1.6; }
.tpsx-empty-glyph {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  color: var(--dsw-alias-state-business-primary, #4d6bfe);
  font-size: 30px;
  font-weight: 720;
  letter-spacing: -.04em;
}
.tpsx-empty-meta { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 16px; color: var(--dsw-alias-label-tertiary, #999); font-size: 10.5px; }
.tpsx-scan-card { text-align: center; }
.tpsx-scan-orb { display: grid; place-items: center; width: 54px; height: 54px; margin: 0 auto; border-radius: 50%; background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4d6bfe) 10%, transparent); }
.tpsx-pulse {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--dsw-alias-state-business-primary, #4d6bfe);
  animation: tpsx-pulse 1.25s ease-in-out infinite;
}
.tpsx-pulse-large { width: 16px; height: 16px; }
@keyframes tpsx-pulse {
  0%, 100% { opacity: .35; transform: scale(.78); }
  50% { opacity: 1; transform: scale(1); }
}
.tpsx-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 9.5px;
  font-weight: 550;
  white-space: nowrap;
}
.tpsx-pill-live {
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary, #4d6bfe) 28%, transparent);
  color: var(--dsw-alias-state-business-primary, #4d6bfe);
}
.tpsx-pill-live .tpsx-pulse { width: 5px; height: 5px; }
.tpsx-progress { width: min(420px, 100%); height: 5px; margin: 18px auto 0; overflow: hidden; border-radius: 999px; background: var(--dsw-alias-bg-skeleton, rgba(127,127,127,.16)); }
.tpsx-progress-fill { height: 100%; border-radius: inherit; background: var(--dsw-alias-state-business-primary, #4d6bfe); transition: width .3s ease; }
.tpsx-error-card .tpsx-error-mark {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  margin: 0 auto;
  border-radius: 50%;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #d33) 12%, transparent);
  color: var(--dsw-alias-state-error-primary, #d33);
  font-size: 21px;
  font-weight: 700;
}
.tpsx-error-message { font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 11px !important; overflow-wrap: anywhere; }
.tpsx-skeleton-band { display: grid; grid-template-columns: 1.5fr repeat(4, 1fr); gap: 10px; }
.tpsx-skeleton { border-radius: 12px; background: linear-gradient(100deg, var(--dsw-alias-bg-skeleton, rgba(127,127,127,.12)) 20%, var(--dsw-alias-bg-layer-1, #fff) 40%, var(--dsw-alias-bg-skeleton, rgba(127,127,127,.12)) 60%); background-size: 220% 100%; animation: tpsx-shimmer 1.4s linear infinite; }
.tpsx-skeleton-kpi { height: 106px; }
.tpsx-skeleton-chart { height: 300px; margin-top: 16px; }
@keyframes tpsx-shimmer { 0% { background-position: 120% 0; } 100% { background-position: -120% 0; } }
.tpsx-spin { animation: tpsx-spin .9s linear infinite; }
@keyframes tpsx-spin { to { transform: rotate(360deg); } }
.tpsx-visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
@media (max-width: 1120px) {
  .tpsx-stats-band, .tpsx-skeleton-band { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .tpsx-kpi-hero { grid-column: span 2; }
}
@media (max-width: 1080px) {
  .tpsx-two-col { grid-template-columns: 1fr; }
  .tpsx-note-card { position: static; }
}
@media (max-width: 900px) {
  .tpsx-stats-band, .tpsx-skeleton-band { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tpsx-kpi-hero { grid-column: span 2; }
  .tpsx-header { flex-direction: column; gap: 12px; }
  .tpsx-header-actions { padding-top: 0; }
  .tpsx-zone { margin-left: 0; width: 100%; }
}
@media (max-width: 800px) {
  .tpsx-provider-table-wrap { display: none; }
  .tpsx-mobile-providers { display: block; }
}
@media (max-width: 640px) {
  .tpsx-shell { padding: calc(var(--dsh-frame-top-clearance, 0px) + 16px) 14px 36px; }
  .tpsx-title { font-size: 22px; }
  .tpsx-stats-band, .tpsx-skeleton-band { grid-template-columns: 1fr; }
  .tpsx-kpi-hero { grid-column: auto; }
  .tpsx-kpi { min-height: 90px; }
  .tpsx-kpi-hero .tpsx-kpi-value { font-size: 33px; }
  .tpsx-filterbar { align-items: flex-start; }
  .tpsx-filter-group { width: 100%; align-items: flex-start; flex-direction: column; gap: 5px; }
  .tpsx-filter-presets .tpsx-chip-row, .tpsx-filter-providers .tpsx-chip-row { width: 100%; }
  .tpsx-date-fields { width: 100%; }
  .tpsx-date-field { flex: 1; min-width: 0; }
  .tpsx-date-field input { width: 100%; min-width: 0; }
  .tpsx-heat-cell { width: 28px; }
  .tpsx-table { font-size: 10.5px; }
  .tpsx-table th, .tpsx-table td { padding-left: 5px; padding-right: 5px; }
  .tpsx-empty-card { margin: 18px auto; padding: 28px 20px; }
}
@media (prefers-reduced-motion: reduce) {
  .tpsx-page *, .tpsx-page *::before, .tpsx-page *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; transition-duration: .001ms !important; }
}
`

    function applyStyle() {
      const id = 'dsh-provider-statistic/styles'
      const existing = document.querySelector(`style[data-plugin-css="${id}"]`)
      if (existing !== null) {
        existing.textContent = STYLE
        return () => { existing.remove() }
      }
      const style = document.createElement('style')
      style.dataset.plugin = 'dsh-provider-statistic'
      style.dataset.pluginCss = id
      style.textContent = STYLE
      document.head.appendChild(style)
      return () => { style.remove() }
    }

    /**
     * Register the dictionary, the sidebar entry, and its main-column page.
     * @param {any} ctx - client plugin context.
     */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'dsh-provider-statistic: dictionaries')
      ctx.effect(applyStyle, 'dsh-provider-statistic: styles')
      const t = ctx.locale.bind(NS)
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 30,
        label: () => t('panel'),
        locale: NS,
      }, PanelIcon))
      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        locale: NS,
      }, ProviderPage))
    }

    return {
      name: 'dsh-provider-statistic',
      inject: ['slots', 'locale'],
      apply,
    }
  },
})
