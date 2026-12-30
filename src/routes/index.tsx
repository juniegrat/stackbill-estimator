import { createFileRoute } from '@tanstack/react-router'
import { Calculator, Check, ExternalLink, FileDown, RotateCcw, Share2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useIntl } from 'react-intl'
import { CostDrivers } from '#/components/CostDrivers'
import { DecisionBrief } from '#/components/DecisionBrief'
import { PortagePanel } from '#/components/PortagePanel'
import { RadialCostGraph } from '#/components/RadialCostGraph'
import { type CompareRow, ScenarioCompare } from '#/components/ScenarioCompare'
import { ScenarioPanel } from '#/components/ScenarioPanel'
import { SensitivityPanel } from '#/components/SensitivityPanel'
import {
  Card,
  CardSection,
  CompositionBar,
  ConfidenceBadge,
  DriverField,
  PriceInput,
  Segmented,
  Stat,
  ThemeToggle,
  Toggle,
  VerifiedBadge,
} from '#/components/ui'
import { AnimatedTabs } from '#/components/ui/animated-tabs'
import { Reveal } from '#/components/ui/spotlight'
import { CATALOG_ASSUMPTIONS, SEAT_BENCHMARKS } from '#/cost/catalog'
import { estimate, lineCost, priceOf } from '#/cost/engine'
import { computeScenarioInsights } from '#/cost/insights'
import { CONTRAST_PRESET, PRESETS, selectionForPreset } from '#/cost/presets'
import { decodeShare, encodeShare } from '#/cost/share'
import { type CostLine, type Driver, type DriverKey, LAYER_META, LAYERS, type Resource } from '#/cost/types'
import { useEstimator } from '#/cost/useEstimator'
import { useScenarioB } from '#/cost/useScenarioB'
import { useCatalogT } from '#/i18n/catalog-i18n'
import { useLocale } from '#/i18n/LocaleProvider'
import { money, num } from '#/lib/format'

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): { s?: string } => ({
    s: typeof search.s === 'string' ? search.s : undefined,
  }),
  component: Home,
})

const CORE_DRIVER_KEYS = new Set<DriverKey>([
  'staffUsers',
  'siteCount',
  'portalUsers',
  'transactions',
  'gmv',
  'kycChecks',
])

function Home() {
  const e = useEstimator()
  const b = useScenarioB()
  const { state, est, catalog } = e
  const intl = useIntl()
  const t = useCatalogT()
  const { locale, setLocale } = useLocale()
  const tr = (id: string, defaultMessage: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id, defaultMessage }, values)
  const cur = state.displayCurrency
  const m = (usd: number, decimals?: number) => money(usd, cur, catalog.fxUsdToEur, { decimals })
  const lc = (r: Resource) => lineCost(r, state.profile, state.priceOverrides)
  const lineDetailT = (line: CostLine): string => {
    const { resource, quantity } = line
    if (resource.rule.type === 'flat') return resource.provider
    if (resource.rule.type === 'percent')
      return tr('short.cardVolume', '{pct}% of card volume', {
        pct: priceOf(resource, state.priceOverrides),
      })
    return `${num(quantity)} ${t.shortUnit(resource.unit.replace('per ', '').replace('/mo', ''))}`
  }
  const [compView, setCompView] = useState<'radial' | 'bar'>('bar')
  const [copied, setCopied] = useState(false)
  const [shareError, setShareError] = useState(false)
  const [compareWith, setCompareWith] = useState<string>(CONTRAST_PRESET.name)
  const [mode, setMode] = useState<'single' | 'ab'>('single')
  const [stackView, setStackView] = useState<'selected' | 'all'>('selected')
  const [view, setView] = useState<'run' | 'portage'>('run')
  const importedShare = useRef(false)

  // Hydrate the saved view first; a share snapshot (when present) wins below.
  useEffect(() => {
    try {
      const saved = localStorage.getItem('stackbill-mode')
      if (saved === 'ab' || saved === 'single') setMode(saved)
    } catch {
      /* ignore */
    }
  }, [])

  // Static hosting prerenders `/` without its query string. Import the real
  // browser URL after mount so direct share links cannot hydrate as defaults.
  useEffect(() => {
    if (importedShare.current) return
    importedShare.current = true
    const token = new URL(window.location.href).searchParams.get('s')
    if (!token) return
    const snapshot = decodeShare(token)
    if (!snapshot) return
    e.importState(snapshot.a)
    if (snapshot.b) b.importState(snapshot.b)
    setMode(snapshot.mode)
  }, [b.importState, e.importState])

  function changeMode(next: 'single' | 'ab') {
    setMode(next)
    try {
      localStorage.setItem('stackbill-mode', next)
    } catch {
      /* ignore */
    }
  }

  function swapScenarios() {
    const a = e.state
    const bs = b.state
    e.copyFrom(bs)
    b.copyFrom(a)
  }

  async function copyLink() {
    const url = new URL(window.location.href)
    url.searchParams.set('s', encodeShare({ a: e.state, b: b.state, mode }))
    try {
      if (!navigator.clipboard) throw new Error('Clipboard API unavailable')
      await navigator.clipboard.writeText(url.toString())
      setShareError(false)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
      setShareError(true)
      window.setTimeout(() => setShareError(false), 2500)
    }
  }

  const segments = LAYERS.map((l) => ({
    key: l,
    label: t.layer(l),
    value: est.breakdown.byLayer[l],
    color: LAYER_META[l].cssVar,
  }))

  const radialItems = est.breakdown.lines.map((l) => ({
    key: l.resource.key,
    label: t.resourceName(l.resource),
    value: l.monthlyUSD,
    layer: l.resource.layer,
  }))

  const driverLines = est.breakdown.lines.map((l) => ({
    value: l.monthlyUSD,
    driver: l.resource.driver,
    layer: l.resource.layer,
  }))
  const driverLabels = Object.fromEntries(catalog.drivers.map((d) => [d.key, t.driverLabel(d)])) as Partial<
    Record<DriverKey, string>
  >
  const insights = useMemo(
    () => computeScenarioInsights(catalog, state.profile, state.selection, state.priceOverrides),
    [catalog, state.profile, state.selection, state.priceOverrides],
  )
  const topSensitivity = insights.sensitivities[0]
  const coreDrivers = catalog.drivers.filter((driver) => CORE_DRIVER_KEYS.has(driver.key))
  const advancedDrivers = catalog.drivers.filter((driver) => !CORE_DRIVER_KEYS.has(driver.key))
  const displayDriverValue = (driver: Driver): number => {
    const value = state.profile[driver.key]
    return driver.key === 'gmv' && cur === 'EUR' ? value * catalog.fxUsdToEur : value
  }
  const storeDriverValue = (driver: Driver, value: number) =>
    e.setProfileValue(driver.key, driver.key === 'gmv' && cur === 'EUR' ? value / catalog.fxUsdToEur : value)
  const displayDriverUnit = (driver: Driver): string => (driver.key === 'gmv' ? `${cur}/mo` : t.unit(driver.unit))
  const displayDriverScale = (driver: Driver, value: number | undefined): number | undefined =>
    value == null || driver.key !== 'gmv' || cur !== 'EUR' ? value : value * catalog.fxUsdToEur

  // A/B comparison: estimate another preset under the same pricing settings.
  const cmpPreset = PRESETS.find((p) => p.name === compareWith) ?? CONTRAST_PRESET
  const cmpEst = useMemo(
    () => estimate(catalog, cmpPreset.profile, selectionForPreset(catalog, cmpPreset), {}, state.pricing),
    [catalog, cmpPreset, state.pricing],
  )
  const compareRows: CompareRow[] = [
    ...LAYERS.map((l) => ({
      label: t.layer(l),
      current: est.breakdown.byLayer[l],
      compare: cmpEst.breakdown.byLayer[l],
    })),
    {
      label: tr('compare.operating', 'Platform run cost'),
      current: est.breakdown.marginableMonthly,
      compare: cmpEst.breakdown.marginableMonthly,
      emphasis: true,
    },
    {
      label: tr('compare.passThrough', 'Client pass-through'),
      current: est.breakdown.passThroughMonthly,
      compare: cmpEst.breakdown.passThroughMonthly,
    },
    {
      label: tr('compare.total', 'Total cost / mo'),
      current: est.breakdown.costMonthly,
      compare: cmpEst.breakdown.costMonthly,
      emphasis: true,
    },
    {
      label: tr('compare.platformPrice', 'Platform fee / mo'),
      current: est.pricing.platformPriceMonthly,
      compare: cmpEst.pricing.platformPriceMonthly,
      emphasis: true,
      deltaTone: 'neutral',
    },
    {
      label: tr('compare.price', 'Customer outlay / mo'),
      current: est.pricing.priceMonthly,
      compare: cmpEst.pricing.priceMonthly,
      emphasis: true,
      deltaTone: 'neutral',
    },
  ]

  // A/B mode: App A (this estimate) vs App B (the second editable scenario).
  const abRows: CompareRow[] = [
    ...LAYERS.map((l) => ({
      label: t.layer(l),
      current: est.breakdown.byLayer[l],
      compare: b.est.breakdown.byLayer[l],
    })),
    {
      label: tr('compare.operating', 'Platform run cost'),
      current: est.breakdown.marginableMonthly,
      compare: b.est.breakdown.marginableMonthly,
      emphasis: true,
    },
    {
      label: tr('compare.passThrough', 'Client pass-through'),
      current: est.breakdown.passThroughMonthly,
      compare: b.est.breakdown.passThroughMonthly,
    },
    {
      label: tr('compare.total', 'Total cost / mo'),
      current: est.breakdown.costMonthly,
      compare: b.est.breakdown.costMonthly,
      emphasis: true,
    },
    {
      label: tr('compare.platformPrice', 'Platform fee / mo'),
      current: est.pricing.platformPriceMonthly,
      compare: b.est.pricing.platformPriceMonthly,
      emphasis: true,
      deltaTone: 'neutral',
    },
    {
      label: tr('compare.price', 'Customer outlay / mo'),
      current: est.pricing.priceMonthly,
      compare: b.est.pricing.priceMonthly,
      emphasis: true,
      deltaTone: 'neutral',
    },
  ]
  const abDelta = b.est.breakdown.costMonthly - est.breakdown.costMonthly
  const abSavingsMonthly = Math.abs(abDelta)
  const abAdvantage = abDelta > 0.005 ? 'A' : abDelta < -0.005 ? 'B' : null
  const abDeltaColor =
    Math.abs(abDelta) < 0.005 ? 'text-muted-foreground' : abDelta < 0 ? 'text-[var(--positive)]' : 'text-destructive'

  return (
    <main className="mx-auto min-h-dvh w-full max-w-[1720px] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      {/* Header */}
      <header className="mb-5 flex min-w-0 flex-wrap items-center justify-between gap-4 sm:mb-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Calculator aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate font-bold text-lg tracking-tight">{tr('app.title', 'Stackbill')}</h1>
            <p className="truncate text-muted-foreground text-xs">
              {tr('app.tagline', 'Decision-grade cost, pricing, and migration models for any stack')}
            </p>
          </div>
        </div>
        <div
          role="toolbar"
          aria-label={tr('toolbar.aria', 'Estimator controls')}
          className="no-print flex w-full min-w-0 items-center gap-2 overflow-x-auto pb-1 lg:w-auto lg:overflow-visible lg:pb-0"
        >
          <Segmented
            size="sm"
            options={[
              { value: 'single', label: tr('ab.mode.single', 'Single') },
              { value: 'ab', label: tr('ab.mode.compare', 'A/B') },
            ]}
            value={mode}
            onChange={changeMode}
          />
          <Segmented
            size="sm"
            options={[
              { value: 'fr', label: 'FR' },
              { value: 'en', label: 'EN' },
            ]}
            value={locale}
            onChange={setLocale}
          />
          <Segmented
            size="sm"
            options={[
              { value: 'EUR', label: '€ EUR' },
              { value: 'USD', label: '$ USD' },
            ]}
            value={cur}
            onChange={(v) => e.setDisplayCurrency(v)}
          />
          <button
            type="button"
            onClick={copyLink}
            title={
              shareError
                ? tr('share.error', 'Could not copy the link')
                : tr('share.tooltip', 'Copy a shareable snapshot of this estimate')
            }
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-2.5 py-2 text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground"
          >
            {copied ? (
              <Check aria-hidden="true" className="size-3.5 text-[var(--positive)]" />
            ) : (
              <Share2 aria-hidden="true" className="size-3.5" />
            )}
            {shareError
              ? tr('btn.copyFailed', 'Copy failed')
              : copied
                ? tr('btn.copied', 'Copied')
                : tr('btn.share', 'Share')}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-2.5 py-2 text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground"
          >
            <FileDown aria-hidden="true" className="size-3.5" /> {tr('btn.export', 'PDF')}
          </button>
          <button
            type="button"
            onClick={e.reset}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-2.5 py-2 text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground"
          >
            <RotateCcw aria-hidden="true" className="size-3.5" /> {tr('btn.reset', 'Reset')}
          </button>
          <ThemeToggle />
        </div>
      </header>

      {/* View switch: monthly run cost vs one-time legacy portage */}
      <div className="no-print mb-5 sm:mb-6">
        <AnimatedTabs
          id="view"
          options={[
            { value: 'run', label: tr('view.run', 'Monthly cost') },
            { value: 'portage', label: tr('view.portage', 'Migration') },
          ]}
          value={view}
          onChange={setView}
        />
      </div>

      {view === 'portage' ? (
        <PortagePanel currency={cur} fxUsdToEur={catalog.fxUsdToEur} />
      ) : (
        <>
          {/* Preset bar (single mode only) */}
          {mode === 'single' && (
            <div className="no-print mb-5 sm:mb-6">
              <label className="flex items-center gap-2 sm:hidden">
                <span className="shrink-0 text-muted-foreground text-xs">{tr('scenario.label', 'Scenario:')}</span>
                <select
                  value={state.presetName}
                  onChange={(event) => e.applyPreset(event.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
                >
                  {PRESETS.map((preset) => (
                    <option key={preset.name} value={preset.name}>
                      {t.presetName(preset.name)}
                    </option>
                  ))}
                  {state.presetName === 'Custom' && <option value="Custom">{tr('scenario.custom', 'Custom')}</option>}
                </select>
              </label>
              <div className="hidden flex-wrap items-center gap-2 sm:flex">
                <span className="text-muted-foreground text-xs">{tr('scenario.label', 'Scenario:')}</span>
                {PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    aria-pressed={state.presetName === p.name}
                    onClick={() => e.applyPreset(p.name)}
                    title={t.presetDesc(p.name, p.description)}
                    className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
                      state.presetName === p.name
                        ? 'border-primary bg-accent text-accent-foreground'
                        : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    {t.presetName(p.name)}
                  </button>
                ))}
                {state.presetName === 'Custom' && (
                  <span className="rounded-lg border border-border border-dashed px-3 py-1.5 text-muted-foreground text-sm">
                    {tr('scenario.custom', 'Custom')}
                  </span>
                )}
              </div>
            </div>
          )}

          {mode === 'single' && (
            <Reveal>
              <DecisionBrief
                scenarioName={t.presetName(state.presetName)}
                totalCostMonthly={est.breakdown.costMonthly}
                totalCostAnnual={est.breakdown.costAnnual}
                platformCostMonthly={est.breakdown.marginableMonthly}
                passThroughMonthly={est.breakdown.passThroughMonthly}
                platformPriceMonthly={est.pricing.platformPriceMonthly}
                customerPriceMonthly={est.pricing.priceMonthly}
                lowMonthly={insights.lowMonthly}
                highMonthly={insights.highMonthly}
                confidenceScore={insights.confidenceScore}
                confidenceLevel={insights.confidenceLevel}
                sourceCoverage={insights.sourceCoverage}
                sensitivity={
                  topSensitivity
                    ? {
                        label: driverLabels[topSensitivity.driver] ?? topSensitivity.driver,
                        monthlyImpact: topSensitivity.monthlyImpact,
                      }
                    : undefined
                }
                format={m}
              />
            </Reveal>
          )}

          {/* ── A/B compare mode ─────────────────────────────────────── */}
          {mode === 'ab' && (
            <div className="space-y-6">
              <div className="z-20 lg:sticky lg:top-2">
                <Card className="px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-sm">
                        {abAdvantage
                          ? tr('ab.advantage', 'Scenario {scenario} costs {value}/mo less', {
                              scenario: abAdvantage,
                              value: m(abSavingsMonthly),
                            })
                          : tr('ab.equal', 'Both scenarios have the same monthly cost')}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {abAdvantage
                          ? tr('ab.annualAdvantage', '{value} annual cost advantage · compare scope before approving', {
                              value: m(abSavingsMonthly * 12),
                            })
                          : tr('ab.hint', 'Two deployments side by side — edit each column')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm tnum">
                      <span>
                        <span className="text-muted-foreground text-xs">A </span>
                        <span className="font-semibold">{m(est.breakdown.costMonthly)}</span>
                      </span>
                      <span>
                        <span className="text-muted-foreground text-xs">B </span>
                        <span className="font-semibold">{m(b.est.breakdown.costMonthly)}</span>
                      </span>
                      <span className={abDeltaColor}>
                        Δ {abDelta > 0.005 ? '+' : ''}
                        {Math.abs(abDelta) < 0.005 ? '—' : m(abDelta)}
                      </span>
                      <button
                        type="button"
                        onClick={swapScenarios}
                        className="rounded-lg border border-border px-2.5 py-1.5 text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground"
                      >
                        {tr('ab.swap', 'Swap A/B')}
                      </button>
                    </div>
                  </div>
                </Card>
              </div>

              <div className="grid items-start gap-6 lg:grid-cols-2">
                <ScenarioPanel
                  label={tr('ab.appA', 'A')}
                  accent
                  state={e.state}
                  est={est}
                  m={m}
                  displayCurrency={cur}
                  fxUsdToEur={catalog.fxUsdToEur}
                  headerExtra={
                    <button
                      type="button"
                      onClick={() => b.copyFrom(e.state)}
                      className="shrink-0 rounded-lg border border-border px-2.5 py-1.5 text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground"
                    >
                      {tr('ab.copyToB', 'Copy A → B')}
                    </button>
                  }
                  onPreset={e.applyPreset}
                  onDriver={e.setProfileValue}
                  onSelectExclusive={e.selectExclusive}
                  onToggle={e.toggle}
                  onMargin={e.setMargin}
                />
                <ScenarioPanel
                  label={tr('ab.appB', 'B')}
                  state={b.state}
                  est={b.est}
                  m={m}
                  displayCurrency={cur}
                  fxUsdToEur={catalog.fxUsdToEur}
                  headerExtra={
                    <button
                      type="button"
                      onClick={b.reset}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <RotateCcw aria-hidden="true" className="size-3.5" /> {tr('btn.reset', 'Reset')}
                    </button>
                  }
                  onPreset={b.applyPreset}
                  onDriver={b.setProfileValue}
                  onSelectExclusive={b.selectExclusive}
                  onToggle={b.toggle}
                  onMargin={b.setMargin}
                />
              </div>

              <Card>
                <CardSection title={tr('ab.summary', 'A vs B')}>
                  <ScenarioCompare
                    rows={abRows}
                    currentLabel={tr('ab.appA', 'A')}
                    compareLabel={tr('ab.appB', 'B')}
                    format={(usd) => m(usd, 0)}
                  />
                </CardSection>
              </Card>
            </div>
          )}

          {mode === 'single' && (
            <div className="single-workspace grid items-start gap-6 lg:grid-cols-[1fr_minmax(340px,400px)] xl:grid-cols-[1fr_380px]">
              {/* ── Settings: profile + stack ──────────────────────────── */}
              <div className="no-print grid min-w-0 items-start gap-6 xl:grid-cols-2">
                <Card className="min-w-0 w-full">
                  <div className="border-border border-b px-4 py-3 sm:px-5">
                    <h2 className="font-semibold text-sm">{tr('profile.title', 'Deployment profile')}</h2>
                    <p className="text-muted-foreground text-xs">
                      {tr('profile.desc', 'What this deployment has to handle each month')}
                    </p>
                  </div>
                  <CardSection
                    title={tr('profile.core', 'Core workload')}
                    hint={tr('profile.coreHint', 'The assumptions that most often change the decision')}
                  >
                    <div className="grid min-w-0 gap-x-6 gap-y-6 sm:grid-cols-2">
                      {coreDrivers.map((driver) => (
                        <DriverField
                          key={driver.key}
                          label={t.driverLabel(driver)}
                          hint={t.driverHint(driver)}
                          unit={displayDriverUnit(driver)}
                          value={displayDriverValue(driver)}
                          onChange={(value) => storeDriverValue(driver, value)}
                          max={displayDriverScale(driver, driver.max)}
                          step={displayDriverScale(driver, driver.step)}
                        />
                      ))}
                    </div>
                  </CardSection>
                  <details className="group border-border border-b px-4 py-3 sm:px-5">
                    <summary className="cursor-pointer font-semibold text-sm">
                      {tr('profile.advanced', 'Advanced assumptions')}
                      <span className="ml-2 font-normal text-muted-foreground text-xs">
                        {tr('profile.advancedCount', '{count} drivers', { count: advancedDrivers.length })}
                      </span>
                    </summary>
                    <div className="mt-5 space-y-6">
                      {(['usage', 'data', 'payments', 'ai'] as Driver['section'][]).map((section) => {
                        const drivers = advancedDrivers.filter((driver) => driver.section === section)
                        if (drivers.length === 0) return null
                        return (
                          <section key={section} aria-labelledby={`advanced-${section}`}>
                            <h3
                              id={`advanced-${section}`}
                              className="mb-3 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide"
                            >
                              {t.section(section)}
                            </h3>
                            <div className="grid min-w-0 gap-x-6 gap-y-6 sm:grid-cols-2">
                              {drivers.map((driver) => (
                                <DriverField
                                  key={driver.key}
                                  label={t.driverLabel(driver)}
                                  hint={t.driverHint(driver)}
                                  unit={displayDriverUnit(driver)}
                                  value={displayDriverValue(driver)}
                                  onChange={(value) => storeDriverValue(driver, value)}
                                  max={displayDriverScale(driver, driver.max)}
                                  step={displayDriverScale(driver, driver.step)}
                                />
                              ))}
                            </div>
                          </section>
                        )
                      })}
                    </div>
                  </details>
                </Card>

                <Card className="min-w-0 w-full">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-border border-b px-4 py-3 sm:px-5">
                    <div className="min-w-0">
                      <h2 className="font-semibold text-sm">{tr('stack.title', 'Stack & services')}</h2>
                      <p className="text-muted-foreground text-xs">
                        {tr(
                          'stack.desc',
                          'Review selected services or browse alternatives. List prices remain editable in USD.',
                        )}
                      </p>
                    </div>
                    <Segmented
                      size="sm"
                      options={[
                        { value: 'selected', label: tr('stack.selected', 'Selected') },
                        { value: 'all', label: tr('stack.all', 'All options') },
                      ]}
                      value={stackView}
                      onChange={setStackView}
                    />
                  </div>
                  {catalog.groups.map((group) => {
                    const allMembers = catalog.resources.filter((resource) => resource.group === group.key)
                    const members =
                      stackView === 'selected'
                        ? allMembers.filter((resource) => state.selection[resource.key])
                        : allMembers
                    if (members.length === 0) return null
                    return (
                      <CardSection key={group.key} title={t.groupLabel(group)} hint={t.groupHint(group)}>
                        <div className="flex flex-col gap-1.5">
                          {members.map((r) => {
                            const on = Boolean(state.selection[r.key])
                            const cost = lc(r)
                            const name = t.resourceName(r)
                            return (
                              <div
                                key={r.key}
                                className={`grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 rounded-lg border px-3 py-2 sm:grid-cols-[auto_minmax(0,1fr)_auto] ${
                                  on ? 'border-border bg-background/50' : 'border-transparent opacity-65'
                                }`}
                              >
                                <div className="shrink-0">
                                  {group.mode === 'exclusive' ? (
                                    <button
                                      type="button"
                                      aria-label={tr('stack.select', 'Select {name}', { name })}
                                      aria-pressed={on}
                                      onClick={() => e.selectExclusive(r.key)}
                                      className={`flex size-6 items-center justify-center rounded-full border transition-colors ${
                                        on ? 'border-primary' : 'border-muted-foreground/40 hover:border-foreground'
                                      }`}
                                    >
                                      {on && <span className="size-2.5 rounded-full bg-primary" />}
                                    </button>
                                  ) : (
                                    <Toggle label={name} on={on} onClick={() => e.toggle(r.key)} />
                                  )}
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                    <span className="font-medium text-sm leading-snug">{name}</span>
                                    <ConfidenceBadge level={r.confidence} />
                                    <VerifiedBadge date={r.verifiedDate} />
                                    {r.passThrough && (
                                      <span className="rounded border border-sky-500/25 bg-sky-500/10 px-1 py-px text-[9px] font-medium text-sky-700 uppercase tracking-wide dark:text-sky-300">
                                        {tr('stack.passThrough', 'pass-through')}
                                      </span>
                                    )}
                                    {state.priceOverrides[r.key] != null && (
                                      <span className="rounded border border-primary/30 bg-primary/10 px-1 py-px text-[9px] font-medium text-accent-foreground uppercase tracking-wide">
                                        {tr('stack.override', 'override')}
                                      </span>
                                    )}
                                    {r.sourceUrl && (
                                      <a
                                        href={r.sourceUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        aria-label={tr('stack.source', 'Open pricing source for {name}', { name })}
                                        className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                                      >
                                        <ExternalLink aria-hidden="true" className="size-3" />
                                      </a>
                                    )}
                                  </div>
                                  {r.notes && (
                                    <p className="mt-0.5 text-[11px] text-muted-foreground leading-snug">
                                      {t.resourceNotes(r)}
                                    </p>
                                  )}
                                </div>

                                <div className="col-start-2 flex min-w-0 items-center justify-between gap-2 sm:col-start-3 sm:row-start-1 sm:justify-end">
                                  <PriceInput
                                    label={tr('stack.priceFor', 'USD unit price for {name}', { name })}
                                    value={state.priceOverrides[r.key]}
                                    placeholder={r.unitPriceUSD}
                                    onChange={(value) => e.setOverride(r.key, value)}
                                  />
                                  <div className="w-20 shrink-0 text-right font-medium text-sm tnum">
                                    {on ? m(cost) : '—'}
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </CardSection>
                    )
                  })}
                </Card>
              </div>

              {/* ── Results ────────────────────────────────────────────── */}
              <div id="decision-details" className="min-w-0 scroll-mt-6 self-start lg:sticky lg:top-6 lg:h-fit">
                <Card>
                  <CardSection title={tr('result.title', 'Cost-plus result')}>
                    <div className="grid grid-cols-2 gap-2">
                      <Stat
                        label={tr('stat.cost', 'Platform cost / mo')}
                        value={m(est.breakdown.marginableMonthly)}
                        sub={tr('stat.perYear', '{value} / yr', { value: m(est.breakdown.marginableMonthly * 12) })}
                      />
                      <Stat
                        label={tr('stat.price', 'Platform fee / mo')}
                        value={m(est.pricing.platformPriceMonthly)}
                        accent
                        sub={tr('stat.perYear', '{value} / yr', { value: m(est.pricing.platformPriceAnnual) })}
                      />
                      <Stat
                        label={tr('stat.margin', 'Margin / mo')}
                        value={m(est.pricing.profitMonthly)}
                        sub={tr('stat.pctOfPrice', '{pct}% of price', {
                          pct: num((est.pricing.profitMonthly / (est.pricing.platformPriceMonthly || 1)) * 100),
                        })}
                      />
                      <Stat
                        label={tr('stat.perSeat', 'Price / staff seat')}
                        value={m(est.pricing.pricePerStaffUser, 2)}
                        sub={tr('stat.seats', '{n} seats', { n: state.profile.staffUsers })}
                      />
                    </div>

                    {est.breakdown.passThroughMonthly > 0.005 && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-xs">
                        <span className="text-muted-foreground">
                          {tr(
                            'pricing.passThroughLine',
                            'Client pass-through is added unchanged after platform pricing',
                          )}
                        </span>
                        <span className="font-semibold tnum">
                          {m(est.pricing.platformPriceMonthly)} + {m(est.breakdown.passThroughMonthly)} ={' '}
                          {m(est.pricing.priceMonthly)}
                        </span>
                      </div>
                    )}

                    <div className="mt-4 rounded-lg border border-border p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-medium text-sm">{tr('pricing.title', 'Pricing')}</span>
                        <Segmented
                          size="sm"
                          options={[
                            { value: 'markup', label: tr('pricing.markup', 'Markup') },
                            { value: 'margin', label: tr('pricing.margin', 'Margin') },
                          ]}
                          value={state.pricing.mode}
                          onChange={(v) => e.setMargin({ mode: v })}
                        />
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          aria-label={tr('pricing.slider', 'Pricing percentage')}
                          min={0}
                          max={state.pricing.mode === 'margin' ? 90 : 200}
                          step={1}
                          value={state.pricing.pct}
                          onChange={(ev) => e.setMargin({ pct: ev.target.valueAsNumber })}
                          className="flex-1"
                        />
                        <span className="w-14 text-right font-semibold text-sm tnum">{num(state.pricing.pct)}%</span>
                      </div>
                      <p className="mt-1.5 text-[11px] text-muted-foreground">
                        {state.pricing.mode === 'markup'
                          ? tr(
                              'pricing.formula.markup',
                              'Platform fee = operating cost × (1 + markup); pass-through added at cost',
                            )
                          : tr(
                              'pricing.formula.margin',
                              'Platform fee = operating cost ÷ (1 − margin); pass-through added at cost',
                            )}
                      </p>
                    </div>
                  </CardSection>

                  {/* Composition */}
                  <CardSection
                    title={tr('comp.title', 'Cost composition')}
                    right={
                      <Segmented
                        size="sm"
                        options={[
                          { value: 'radial', label: 'Radial' },
                          { value: 'bar', label: tr('comp.bar', 'Bar') },
                        ]}
                        value={compView}
                        onChange={setCompView}
                      />
                    }
                  >
                    {compView === 'radial' ? (
                      <RadialCostGraph
                        layers={segments}
                        items={radialItems}
                        total={est.breakdown.costMonthly}
                        format={(usd) => m(usd)}
                      />
                    ) : (
                      <CompositionBar segments={segments} />
                    )}
                    <div className="mt-3 flex flex-col gap-1.5">
                      {segments.map((s) => (
                        <div key={s.key} className="flex items-center gap-2 text-sm">
                          <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
                          <span className="flex-1 text-muted-foreground">{s.label}</span>
                          <span className="font-medium tnum">{m(s.value)}</span>
                        </div>
                      ))}
                    </div>
                  </CardSection>

                  <CardSection
                    title={tr('sensitivity.title', 'Workload sensitivity')}
                    hint={tr('sensitivity.hint', 'Exact impact of increasing one live assumption by 10%')}
                  >
                    <SensitivityPanel items={insights.sensitivities} labels={driverLabels} format={(usd) => m(usd)} />
                  </CardSection>

                  {/* Current cost distribution by billing driver. */}
                  <CardSection
                    title={tr('drivers.title', 'Cost distribution')}
                    hint={tr('drivers.hint', 'Current spend grouped by billing driver')}
                  >
                    <CostDrivers
                      lines={driverLines}
                      driverLabels={driverLabels}
                      total={est.breakdown.costMonthly}
                      format={(usd) => m(usd)}
                    />
                  </CardSection>

                  {/* Breakdown */}
                  <CardSection title={tr('lines.title', 'Line items')}>
                    <div className="flex flex-col gap-3">
                      {LAYERS.map((layer) => {
                        const lines = est.breakdown.lines.filter((l) => l.resource.layer === layer)
                        if (lines.length === 0) return null
                        return (
                          <div key={layer}>
                            <div className="mb-1 flex items-center justify-between">
                              <span className="font-semibold text-[11px] text-muted-foreground uppercase tracking-wide">
                                {t.layer(layer)}
                              </span>
                              <span className="font-semibold text-[11px] text-muted-foreground tnum">
                                {m(est.breakdown.byLayer[layer])}
                              </span>
                            </div>
                            {lines.map((line) => (
                              <div key={line.resource.key} className="flex items-baseline gap-2 py-0.5 text-sm">
                                <span className="min-w-0 truncate">{t.resourceName(line.resource)}</span>
                                {line.resource.passThrough && (
                                  <span className="shrink-0 rounded bg-sky-500/10 px-1 text-[9px] font-medium text-sky-700 uppercase dark:text-sky-300">
                                    {tr('stack.passThroughShort', 'P/T')}
                                  </span>
                                )}
                                <span className="shrink-0 text-[11px] text-muted-foreground">{lineDetailT(line)}</span>
                                <span className="ml-auto shrink-0 font-medium tnum">{m(line.monthlyUSD)}</span>
                              </div>
                            ))}
                          </div>
                        )
                      })}
                    </div>
                  </CardSection>

                  {/* Scenario comparison (A/B) */}
                  <CardSection
                    title={tr('compare.title', 'Compare scenarios')}
                    hint={tr('compare.hint', 'This estimate vs another preset under the same pricing policy')}
                    right={
                      <select
                        value={compareWith}
                        onChange={(ev) => setCompareWith(ev.target.value)}
                        aria-label={tr('compare.aria', 'Comparison scenario')}
                        className="rounded-md border border-input bg-background px-2 py-1 text-xs outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
                      >
                        {PRESETS.map((p) => (
                          <option key={p.name} value={p.name}>
                            {t.presetName(p.name)}
                          </option>
                        ))}
                      </select>
                    }
                  >
                    <ScenarioCompare
                      rows={compareRows}
                      currentLabel={t.presetName(state.presetName)}
                      compareLabel={t.presetName(compareWith)}
                      format={(usd) => m(usd, 0)}
                    />
                  </CardSection>

                  {/* Sell-side benchmarks */}
                  <CardSection
                    title={tr('bench.title', 'Per-seat sanity check')}
                    hint={tr('bench.hint', 'Your price/seat vs comparable ERPs (reference only — not added to cost)')}
                  >
                    <Benchmarks pricePerSeatUSD={est.pricing.pricePerStaffUser} fmt={(usd) => m(usd, 0)} />
                  </CardSection>

                  <details className="px-4 py-3 text-sm sm:px-5">
                    <summary className="cursor-pointer font-medium text-muted-foreground text-xs hover:text-foreground">
                      {tr('method.title', 'Method & assumptions')}
                    </summary>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-muted-foreground">
                      {CATALOG_ASSUMPTIONS.map((a, i) => (
                        <li key={a}>{t.assumption(i, a)}</li>
                      ))}
                      <li>
                        {tr(
                          'method.dataset',
                          'Full sourced dataset: src/cost/catalog.research.json (reference); live catalog verified against vendor pages July 2026.',
                        )}
                      </li>
                    </ul>
                  </details>
                </Card>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  )
}

function Benchmarks({ pricePerSeatUSD, fmt }: { pricePerSeatUSD: number; fmt: (usd: number) => string }) {
  const intl = useIntl()
  const max = Math.max(pricePerSeatUSD, ...SEAT_BENCHMARKS.map((b) => b.perSeatUSD)) || 1
  const rows: { name: string; usd: number; you?: boolean }[] = [
    {
      name: intl.formatMessage({ id: 'bench.you', defaultMessage: 'Your price / seat' }),
      usd: pricePerSeatUSD,
      you: true,
    },
    ...SEAT_BENCHMARKS.map((b) => ({ name: b.name, usd: b.perSeatUSD })),
  ]
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => (
        <div key={r.name} className="flex items-center gap-2">
          <span className={`w-32 shrink-0 text-xs ${r.you ? 'font-semibold' : 'text-muted-foreground'}`}>{r.name}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full"
              style={{ width: `${(r.usd / max) * 100}%`, background: r.you ? 'var(--primary)' : 'var(--layer-seat)' }}
            />
          </div>
          <span className="w-16 shrink-0 text-right text-xs tnum">{fmt(r.usd)}</span>
        </div>
      ))}
    </div>
  )
}
