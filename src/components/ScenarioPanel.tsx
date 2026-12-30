/** One fully-editable deployment in A/B compare mode: preset picker, live result
 *  (radial + cost/price), pricing, every profile input, and a collapsible compact
 *  stack editor. Driven by a scenario controller (state + callbacks) so it works
 *  for both the A (useEstimator) and B (useScenarioB) sides.
 */
import type { ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { catalog } from '#/cost/catalog'
import { type Estimate, lineCost } from '#/cost/engine'
import { PRESETS } from '#/cost/presets'
import { type Driver, type DriverKey, LAYER_META, LAYERS, type MarginMode, type ScenarioState } from '#/cost/types'
import { useCatalogT } from '#/i18n/catalog-i18n'
import { num } from '#/lib/format'
import { cn } from '#/lib/utils'
import { CompactStack } from './CompactStack'
import { RadialCostGraph } from './RadialCostGraph'
import { Card, CardSection, DriverField, Segmented, Stat } from './ui'

const SECTIONS: Driver['section'][] = ['usage', 'data', 'payments', 'ai']

export function ScenarioPanel({
  label,
  accent,
  state,
  est,
  m,
  displayCurrency,
  fxUsdToEur,
  headerExtra,
  onPreset,
  onDriver,
  onSelectExclusive,
  onToggle,
  onMargin,
}: {
  label: string
  accent?: boolean
  state: ScenarioState
  est: Estimate
  m: (usd: number, decimals?: number) => string
  displayCurrency: 'USD' | 'EUR'
  fxUsdToEur: number
  headerExtra?: ReactNode
  onPreset: (name: string) => void
  onDriver: (key: DriverKey, value: number) => void
  onSelectExclusive: (key: string) => void
  onToggle: (key: string) => void
  onMargin: (patch: Partial<{ mode: MarginMode; pct: number }>) => void
}) {
  const intl = useIntl()
  const t = useCatalogT()
  const f = (id: string, def: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id, defaultMessage: def }, values)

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
  const displayDriverValue = (driver: Driver): number => {
    const value = state.profile[driver.key]
    return driver.key === 'gmv' && displayCurrency === 'EUR' ? value * fxUsdToEur : value
  }
  const storeDriverValue = (driver: Driver, value: number) =>
    onDriver(driver.key, driver.key === 'gmv' && displayCurrency === 'EUR' ? value / fxUsdToEur : value)
  const displayDriverScale = (driver: Driver, value: number | undefined): number | undefined =>
    value == null || driver.key !== 'gmv' || displayCurrency !== 'EUR' ? value : value * fxUsdToEur

  return (
    <Card className="min-w-0">
      <div className="flex items-center justify-between gap-2 border-border border-b px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              'flex size-6 shrink-0 items-center justify-center rounded-md font-bold text-xs',
              accent ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground',
            )}
          >
            {label}
          </span>
          <select
            value={state.presetName}
            onChange={(ev) => onPreset(ev.target.value)}
            aria-label={f('ab.preset', 'Preset')}
            className="min-w-0 rounded-md border border-input bg-background px-2 py-1 text-xs outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
          >
            {PRESETS.map((p) => (
              <option key={p.name} value={p.name}>
                {t.presetName(p.name)}
              </option>
            ))}
            {state.presetName === 'Custom' && <option value="Custom">{f('scenario.custom', 'Custom')}</option>}
          </select>
        </div>
        {headerExtra}
      </div>

      <CardSection title={f('result.title', 'Cost-plus result')}>
        <RadialCostGraph layers={segments} items={radialItems} total={est.breakdown.costMonthly} format={(u) => m(u)} />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Stat
            label={f('stat.cost', 'Platform cost / mo')}
            value={m(est.breakdown.marginableMonthly)}
            sub={f('stat.perYear', '{value} / yr', { value: m(est.breakdown.marginableMonthly * 12) })}
          />
          <Stat
            label={f('stat.price', 'Platform fee / mo')}
            accent
            value={m(est.pricing.platformPriceMonthly)}
            sub={f('stat.perYear', '{value} / yr', { value: m(est.pricing.platformPriceAnnual) })}
          />
        </div>
        {est.breakdown.passThroughMonthly > 0.005 && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-xs">
            <span className="text-muted-foreground">{f('brief.customerOutlay', 'Customer outlay')}</span>
            <span className="font-semibold tnum">
              {m(est.pricing.priceMonthly)} · {f('brief.passThrough', 'Client pass-through')}{' '}
              {m(est.breakdown.passThroughMonthly)}
            </span>
          </div>
        )}
        <div className="mt-3 rounded-lg border border-border p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-medium text-sm">{f('pricing.title', 'Pricing')}</span>
            <Segmented
              size="sm"
              options={[
                { value: 'markup', label: f('pricing.markup', 'Markup') },
                { value: 'margin', label: f('pricing.margin', 'Margin') },
              ]}
              value={state.pricing.mode}
              onChange={(v) => onMargin({ mode: v })}
            />
          </div>
          <div className="flex items-center gap-3">
            <input
              type="range"
              aria-label={f('pricing.slider', 'Pricing percentage')}
              min={0}
              max={state.pricing.mode === 'margin' ? 90 : 200}
              step={1}
              value={state.pricing.pct}
              onChange={(ev) => onMargin({ pct: ev.target.valueAsNumber })}
              className="flex-1"
            />
            <span className="w-12 text-right font-semibold text-sm tnum">{num(state.pricing.pct)}%</span>
          </div>
        </div>
      </CardSection>

      <details className="border-border border-b px-4 py-3 sm:px-5">
        <summary className="cursor-pointer font-semibold text-sm">{f('ab.profile', 'Deployment profile')}</summary>
        <div className="mt-5 flex flex-col gap-6">
          {SECTIONS.map((section) => {
            const drivers = catalog.drivers.filter((d) => d.section === section)
            if (drivers.length === 0) return null
            return (
              <section key={section} aria-labelledby={`${label}-${section}`}>
                <h3
                  id={`${label}-${section}`}
                  className="mb-3 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide"
                >
                  {t.section(section)}
                </h3>
                <div className="grid gap-5 sm:grid-cols-2">
                  {drivers.map((driver) => (
                    <DriverField
                      key={driver.key}
                      label={t.driverLabel(driver)}
                      hint={t.driverHint(driver)}
                      unit={driver.key === 'gmv' ? `${displayCurrency}/mo` : t.unit(driver.unit)}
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

      <details className="px-4 py-3 sm:px-5">
        <summary className="cursor-pointer font-semibold text-sm">{f('ab.stack', 'Stack & services')}</summary>
        <div className="mt-3">
          <CompactStack
            selection={state.selection}
            costOf={(r) => lineCost(r, state.profile, state.priceOverrides)}
            onSelectExclusive={onSelectExclusive}
            onToggle={onToggle}
            m={(u) => m(u)}
          />
        </div>
      </details>
    </Card>
  )
}
