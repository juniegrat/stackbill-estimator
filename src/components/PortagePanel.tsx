import { Building2, Cpu, Plus, Sparkles, TrendingUp, TriangleAlert, Users, X } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { AnimatedNumber } from '#/components/ui/animated-number'
import { Reveal, Spotlight } from '#/components/ui/spotlight'
import { TextEffect } from '#/components/ui/text-effect'
import {
  computePortage,
  DEFAULT_ASSUMPTIONS,
  DEFAULT_ESTATE,
  type LegacyApp,
  type PortageAssumptions,
  type SizeClass,
} from '#/cost/portage'
import type { DisplayCurrency } from '#/lib/format'

const SIZES: SizeClass[] = ['S', 'M', 'L', 'XL']

/** Typical effort band seeded when a new row is added, so a fresh row is never
 *  zero-cost. Users tune the numbers directly. */
const SIZE_SEED: Record<SizeClass, { min: number; mid: number; max: number }> = {
  S: { min: 3, mid: 5, max: 8 },
  M: { min: 6, mid: 8, max: 11 },
  L: { min: 12, mid: 16, max: 22 },
  XL: { min: 30, mid: 40, max: 52 },
}

export function PortagePanel({
  currency = 'EUR',
  fxUsdToEur = 0.92,
}: {
  currency?: DisplayCurrency
  fxUsdToEur?: number
}) {
  const intl = useIntl()
  const tr = (id: string, defaultMessage: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id, defaultMessage }, values)

  // The model is EUR-native; convert out when the app is displaying USD.
  const fmt = (eurValue: number, opts?: { compact?: boolean }) => {
    const value = currency === 'EUR' ? eurValue : eurValue / fxUsdToEur
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
      notation: opts?.compact ? 'compact' : 'standard',
    }).format(value)
  }

  const [a, setA] = useState<PortageAssumptions>(DEFAULT_ASSUMPTIONS)
  const [estate, setEstate] = useState<LegacyApp[]>(DEFAULT_ESTATE)
  const set = (patch: Partial<PortageAssumptions>) => setA((prev) => ({ ...prev, ...patch }))

  function patchApp(key: string, patch: Partial<LegacyApp>) {
    setEstate((prev) => prev.map((app) => (app.key === key ? { ...app, ...patch } : app)))
  }
  function removeApp(key: string) {
    setEstate((prev) => prev.filter((app) => app.key !== key))
  }
  function addApp() {
    setEstate((prev) => {
      // Monotonic suffix — reusing a removed row's key would collide on the React key.
      let n = prev.length + 1
      while (prev.some((app) => app.key === `app-${n}`)) n += 1
      return [
        ...prev,
        {
          key: `app-${n}`,
          name: tr('portage.newApp', 'New application'),
          size: 'M',
          personWeeks: { ...SIZE_SEED.M },
          phase: '—',
          note: '',
        },
      ]
    })
  }
  function resetEstate() {
    setEstate(DEFAULT_ESTATE)
    setA(DEFAULT_ASSUMPTIONS)
  }

  const r = computePortage(estate, a)
  const { totals, roi } = r

  const weekInput = (app: LegacyApp, band: 'min' | 'mid' | 'max') => (
    <input
      type="number"
      min={0}
      step={1}
      value={app.personWeeks[band]}
      aria-label={tr(`portage.band.${band}`, band)}
      onChange={(e) =>
        patchApp(app.key, { personWeeks: { ...app.personWeeks, [band]: Math.max(0, Number(e.target.value)) } })
      }
      className="w-12 rounded border border-border bg-transparent px-1 py-0.5 text-right text-xs tabular-nums outline-none focus:border-[var(--primary)]"
    />
  )

  return (
    <div className="space-y-6">
      {/* ── value-gap hero ── */}
      <Reveal>
        <Spotlight className="rounded-2xl border border-border bg-card p-8" size={420} strength={20}>
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.9]"
            style={{
              background:
                'radial-gradient(90% 130% at 85% 0%, color-mix(in srgb, var(--primary) 14%, transparent), transparent 60%)',
            }}
          />
          <div className="relative">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--primary)]">
              <Sparkles className="size-3.5" />
              <TextEffect per="word">{tr('portage.eyebrow', 'Migrate the whole estate · the value gap')}</TextEffect>
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-x-5 gap-y-1">
              <AnimatedNumber
                value={totals.valueGapEUR}
                format={(v) => fmt(v)}
                className="font-serif text-6xl font-semibold leading-none text-foreground"
              />
              <span className="pb-1 text-lg text-muted-foreground">
                {tr('portage.savedVs', 'saved vs. an outside agency')}
              </span>
            </div>
            <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
              {tr('portage.heroLead', 'Retiring the legacy estate onto a modern stack, sized per application.')}{' '}
              {tr('portage.heroMarket', 'The market would bill')}{' '}
              <b className="text-foreground">{fmt(totals.marketCostEUR.mid)}</b>;{' '}
              {tr('portage.heroInHouse', 'in-house, AI-accelerated on a real codebase,')}{' '}
              <b className="text-[var(--primary)]">{fmt(totals.actualCostEUR.mid)}</b> —{' '}
              <b className="text-foreground">−{Math.round(totals.valueGapPct * 100)}%</b>.
            </p>
          </div>
        </Spotlight>
      </Reveal>

      {/* ── market vs actual + roi ── */}
      <Reveal delay={0.08}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Building2 className="size-4" /> {tr('portage.marketQuote', 'Market quote')}
            </div>
            <AnimatedNumber
              value={totals.marketCostEUR.mid}
              format={(v) => fmt(v, { compact: true })}
              className="mt-1.5 block font-serif text-3xl font-semibold text-foreground"
            />
            <div className="mt-1 text-xs text-muted-foreground">
              {fmt(totals.marketCostEUR.low, { compact: true })} – {fmt(totals.marketCostEUR.high, { compact: true })} ·{' '}
              {Math.round(totals.marketPersonWeeks.mid)} {tr('portage.personWeeksShort', 'p·wk')}
            </div>
          </div>
          <div className="rounded-xl border-2 border-[var(--primary)] bg-card p-5">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Cpu className="size-4 text-[var(--primary)]" /> {tr('portage.inHouse', 'In-house · AI')}
            </div>
            <AnimatedNumber
              value={totals.actualCostEUR.mid}
              format={(v) => fmt(v, { compact: true })}
              className="mt-1.5 block font-serif text-3xl font-semibold text-[var(--primary)]"
            />
            <div className="mt-1 text-xs text-muted-foreground">
              {tr('portage.calendar', '≈ {months} calendar months · {n, plural, one {# builder} other {# builders}}', {
                months: totals.calendarMonths.mid.toFixed(1),
                n: a.builders,
              })}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <TrendingUp className="size-4" /> {tr('portage.roi', 'Return on investment')}
            </div>
            <AnimatedNumber
              value={roi.paybackMonths}
              format={(v) => (Number.isFinite(v) ? tr('portage.months', '{v} months', { v: v.toFixed(1) }) : '—')}
              className="mt-1.5 block font-serif text-3xl font-semibold text-foreground"
            />
            <div className="mt-1 text-xs text-muted-foreground">
              {tr('portage.paybackVs', 'payback vs. {amount}/yr retired*', {
                amount: fmt(roi.retiredVendorSpendAnnualEUR, { compact: true }),
              })}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Sparkles className="size-4" /> {tr('portage.threeYearNet', '3-year net value')}
            </div>
            <AnimatedNumber
              value={roi.threeYearNetEUR}
              format={(v) => fmt(v, { compact: true })}
              className="mt-1.5 block font-serif text-3xl font-semibold text-[var(--positive,#2f9e6e)]"
            />
            <div className="mt-1 text-xs text-muted-foreground">
              {tr('portage.threeYearNetHint', '3 years of savings − migration cost')}
            </div>
          </div>
        </div>
      </Reveal>

      {/* ── assumptions + estate ── */}
      <Reveal delay={0.16}>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_1fr]">
          <div className="space-y-4 rounded-xl border border-border bg-card p-5">
            <div className="text-sm font-semibold text-foreground">
              {tr('portage.assumptions', 'Assumptions — tune them live')}
            </div>
            <Slider
              label={tr('portage.dayRate', 'Market day rate')}
              icon={<Building2 className="size-3.5" />}
              value={a.marketDayRateEUR}
              min={400}
              max={1200}
              step={25}
              onChange={(v) => set({ marketDayRateEUR: v })}
              display={fmt(a.marketDayRateEUR)}
            />
            <Slider
              label={tr('portage.aiAccel', 'AI acceleration')}
              icon={<Cpu className="size-3.5" />}
              value={a.aiAccelerationPct}
              min={0}
              max={0.8}
              step={0.05}
              onChange={(v) => set({ aiAccelerationPct: v })}
              display={`${Math.round(a.aiAccelerationPct * 100)} %`}
            />
            <Slider
              label={tr('portage.builders', 'In-house builders')}
              icon={<Users className="size-3.5" />}
              value={a.builders}
              min={1}
              max={4}
              step={1}
              onChange={(v) => set({ builders: v })}
              display={`${a.builders}`}
            />
            <Slider
              label={tr('portage.builderCost', 'Builder monthly cost')}
              value={a.builderMonthlyEUR}
              min={4000}
              max={12000}
              step={250}
              onChange={(v) => set({ builderMonthlyEUR: v })}
              display={fmt(a.builderMonthlyEUR, { compact: true })}
            />
            <Slider
              label={tr('portage.riskBuffer', 'Risk buffer')}
              icon={<TriangleAlert className="size-3.5" />}
              value={a.riskBufferPct}
              min={0}
              max={0.5}
              step={0.05}
              onChange={(v) => set({ riskBufferPct: v })}
              display={`+${Math.round(a.riskBufferPct * 100)} %`}
            />
            <Slider
              label={tr('portage.retiredSpend', 'Annual vendor spend retired*')}
              icon={<TrendingUp className="size-3.5" />}
              value={a.retiredVendorSpendAnnualEUR}
              min={0}
              max={500000}
              step={25000}
              onChange={(v) => set({ retiredVendorSpendAnnualEUR: v })}
              display={fmt(a.retiredVendorSpendAnnualEUR, { compact: true })}
            />
            <button
              type="button"
              onClick={resetEstate}
              className="w-full rounded-lg border border-border py-1.5 text-xs text-muted-foreground transition hover:bg-secondary"
            >
              {tr('portage.reset', 'Reset estate and assumptions')}
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    <th className="p-3 font-medium">{tr('portage.col.app', 'Legacy application')}</th>
                    <th className="p-3 font-medium">{tr('portage.col.size', 'Size')}</th>
                    <th className="p-3 text-right font-medium">
                      {tr('portage.col.effort', 'Person-weeks (min / mid / max)')}
                    </th>
                    <th className="p-3 text-right font-medium">{tr('portage.col.market', 'Market')}</th>
                    <th className="p-3 text-right font-medium">{tr('portage.col.inHouse', 'In-house')}</th>
                    <th className="w-8 p-3" />
                  </tr>
                </thead>
                <tbody>
                  {r.perApp.map((row) => (
                    <tr key={row.app.key} className="border-b border-border/60 align-top last:border-0">
                      <td className="p-3">
                        <input
                          value={row.app.name}
                          aria-label={tr('portage.col.app', 'Legacy application')}
                          onChange={(e) => patchApp(row.app.key, { name: e.target.value })}
                          className="w-full min-w-[12rem] rounded border border-transparent bg-transparent px-1 py-0.5 font-medium text-foreground outline-none hover:border-border focus:border-[var(--primary)]"
                        />
                        <div className="mt-0.5 flex items-center gap-2 px-1">
                          <label className="flex items-center gap-1 text-[10px] text-muted-foreground">
                            <input
                              type="checkbox"
                              checked={Boolean(row.app.dataMigration)}
                              onChange={(e) => patchApp(row.app.key, { dataMigration: e.target.checked })}
                              className="size-3 accent-[var(--primary)]"
                            />
                            {tr('portage.dataMigration', 'Data migration')}
                          </label>
                          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
                            {row.app.phase}
                          </span>
                          {row.app.note ? (
                            <span className="truncate text-xs text-muted-foreground">{row.app.note}</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="p-3">
                        <select
                          value={row.app.size}
                          aria-label={tr('portage.col.size', 'Size')}
                          onChange={(e) => {
                            const size = e.target.value as SizeClass
                            patchApp(row.app.key, { size, personWeeks: { ...SIZE_SEED[size] } })
                          }}
                          className="rounded border border-border bg-transparent px-1 py-0.5 text-xs outline-none focus:border-[var(--primary)]"
                        >
                          {SIZES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="whitespace-nowrap p-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {weekInput(row.app, 'min')}
                          {weekInput(row.app, 'mid')}
                          {weekInput(row.app, 'max')}
                        </div>
                      </td>
                      <td className="p-3 text-right tabular-nums text-foreground">
                        {fmt(row.marketCostEUR.mid, { compact: true })}
                      </td>
                      <td className="p-3 text-right font-semibold tabular-nums text-[var(--primary)]">
                        {fmt(row.actualCostEUR.mid, { compact: true })}
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => removeApp(row.app.key)}
                          aria-label={tr('portage.remove', 'Remove {name}', { name: row.app.name })}
                          className="rounded p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                        >
                          <X className="size-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-secondary/50 font-semibold">
                    <td className="p-3 text-foreground" colSpan={2}>
                      {tr('portage.total', 'Estate total')}
                    </td>
                    <td className="p-3 text-right tabular-nums text-muted-foreground">
                      {Math.round(totals.marketPersonWeeks.mid)} {tr('portage.personWeeksShort', 'p·wk')}
                    </td>
                    <td className="p-3 text-right tabular-nums text-foreground">
                      {fmt(totals.marketCostEUR.mid, { compact: true })}
                    </td>
                    <td className="p-3 text-right tabular-nums text-[var(--primary)]">
                      {fmt(totals.actualCostEUR.mid, { compact: true })}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
            <button
              type="button"
              onClick={addApp}
              className="flex w-full items-center justify-center gap-1.5 border-border border-t py-2.5 text-muted-foreground text-xs transition hover:bg-secondary hover:text-foreground"
            >
              <Plus className="size-3.5" />
              {tr('portage.addApp', 'Add an application')}
            </button>
          </div>
        </div>
      </Reveal>

      <p className="text-xs text-muted-foreground">
        {tr(
          'portage.footnote',
          'Effort bands are S/M/L/XL estimates in person-weeks, not measurements — low/high are always kept. *Retired vendor spend is your own figure, unaudited. In-house cost is calendar time × monthly builder cost, not a day rate — that is the point.',
        )}
      </p>
    </div>
  )
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  display,
  icon,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (v: number) => void
  display: string
  icon?: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          {icon}
          {label}
        </span>
        <span className="font-semibold tabular-nums text-foreground">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-[var(--primary)]"
      />
    </div>
  )
}
