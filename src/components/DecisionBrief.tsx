import { ArrowUpRight, CircleGauge, ReceiptText, ShieldCheck } from 'lucide-react'
import { useIntl } from 'react-intl'
import { AnimatedNumber } from '#/components/ui/animated-number'
import { cn } from '#/lib/utils'

export interface DecisionBriefProps {
  scenarioName: string
  totalCostMonthly: number
  totalCostAnnual: number
  platformCostMonthly: number
  passThroughMonthly: number
  platformPriceMonthly: number
  customerPriceMonthly: number
  lowMonthly: number
  highMonthly: number
  confidenceScore: number
  confidenceLevel: 'high' | 'medium' | 'low'
  sourceCoverage: number
  sensitivity?: { label: string; monthlyImpact: number }
  format: (usd: number, decimals?: number) => string
}

const CONFIDENCE_DOT: Record<DecisionBriefProps['confidenceLevel'], string> = {
  high: 'bg-emerald-500',
  medium: 'bg-amber-500',
  low: 'bg-rose-500',
}

export function DecisionBrief({
  scenarioName,
  totalCostMonthly,
  totalCostAnnual,
  platformCostMonthly,
  passThroughMonthly,
  platformPriceMonthly,
  customerPriceMonthly,
  lowMonthly,
  highMonthly,
  confidenceScore,
  confidenceLevel,
  sourceCoverage,
  sensitivity,
  format,
}: DecisionBriefProps) {
  const intl = useIntl()
  const f = (id: string, defaultMessage: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id, defaultMessage }, values)
  const hasRange = Math.abs(highMonthly - lowMonthly) > 0.005
  const hasPassThrough = passThroughMonthly > 0.005

  return (
    <section
      aria-labelledby="decision-brief-title"
      className="decision-sheen relative mb-6 overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-border border-b px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2 py-1 font-semibold text-[10px] text-accent-foreground uppercase tracking-[0.12em]">
            <CircleGauge aria-hidden="true" className="size-3" />
            {f('brief.eyebrow', 'Live decision brief')}
          </span>
          <span className="truncate text-muted-foreground text-xs" title={scenarioName}>
            {scenarioName}
          </span>
        </div>
        <div
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/70 px-2 py-1 text-[11px]"
          title={f('brief.confidenceDetail', '{score}% cost-weighted confidence · {source}% source coverage', {
            score: Math.round(confidenceScore * 100),
            source: Math.round(sourceCoverage * 100),
          })}
        >
          <span className={cn('size-1.5 rounded-full', CONFIDENCE_DOT[confidenceLevel])} />
          <span className="text-muted-foreground">{f('brief.confidence', 'Model confidence')}</span>
          <span className="font-semibold tnum">{Math.round(confidenceScore * 100)}%</span>
          <span className="hidden text-muted-foreground sm:inline">
            · {f('brief.sourced', '{value}% sourced', { value: Math.round(sourceCoverage * 100) })}
          </span>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1.05fr_1.25fr_1fr]">
        <div className="border-border p-4 sm:p-5 lg:border-r">
          <p className="font-medium text-muted-foreground text-xs">{f('brief.monthlyTco', 'Total monthly cost')}</p>
          <div className="mt-1 flex items-end gap-2">
            <AnimatedNumber
              value={totalCostMonthly}
              format={format}
              className="font-extrabold text-4xl tnum tracking-[-0.04em] sm:text-5xl"
            />
            <span className="mb-1 text-muted-foreground text-sm">/mo</span>
          </div>
          <p className="mt-2 text-muted-foreground text-xs tnum">
            {f('brief.annualBudget', '{value} annual run-rate', { value: format(totalCostAnnual) })}
          </p>
          <div className="mt-4 inline-flex max-w-full items-center gap-2 rounded-lg border border-border bg-background/60 px-2.5 py-2 text-xs">
            <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
            <span className="truncate text-muted-foreground">
              {hasRange
                ? f('brief.planningRange', 'Evidence range {low}–{high}', {
                    low: format(lowMonthly),
                    high: format(highMonthly),
                  })
                : f('brief.pointEstimate', 'Point estimate · no explicit price range')}
            </span>
          </div>
        </div>

        <dl className="grid grid-cols-2 border-border lg:border-r">
          <Metric
            label={f('brief.platformCost', 'Platform run cost')}
            value={platformCostMonthly}
            format={format}
            hint={f('brief.marginEligible', 'margin-bearing')}
          />
          <Metric
            label={f('brief.passThrough', 'Client pass-through')}
            value={passThroughMonthly}
            format={format}
            hint={hasPassThrough ? f('brief.atCost', 're-invoiced at cost') : f('brief.none', 'none')}
          />
          <Metric
            label={f('brief.platformPrice', 'Platform fee')}
            value={platformPriceMonthly}
            format={format}
            hint={f('brief.beforePassThrough', 'before pass-through')}
          />
          <Metric
            label={f('brief.customerOutlay', 'Customer outlay')}
            value={customerPriceMonthly}
            format={format}
            hint={f('brief.totalInvoice', 'total monthly invoice')}
          />
        </dl>

        <div className="flex flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-center gap-2 text-muted-foreground text-xs">
              <ReceiptText aria-hidden="true" className="size-3.5" />
              {f('brief.signal', 'Decision signal')}
            </div>
            <p className="mt-2 font-semibold text-base leading-snug">
              {hasPassThrough
                ? f('brief.passThroughSignal', 'Keep {value}/mo outside the platform margin.', {
                    value: format(passThroughMonthly),
                  })
                : sensitivity
                  ? f('brief.sensitivitySignal', '+10% {driver} adds {value}/mo.', {
                      driver: sensitivity.label,
                      value: format(sensitivity.monthlyImpact),
                    })
                  : f('brief.stableSignal', 'The current estimate is predominantly fixed-cost.')}
            </p>
            <p className="mt-1.5 text-muted-foreground text-xs leading-relaxed">
              {hasPassThrough
                ? f(
                    'brief.passThroughHint',
                    'Acquiring fees flow through unchanged; markup applies only to operating cost.',
                  )
                : f('brief.sensitivityHint', 'Sensitivity is calculated from an exact 10% workload stress test.')}
            </p>
          </div>
          <a
            href="#decision-details"
            className="mt-4 inline-flex w-fit items-center gap-1 font-semibold text-accent-foreground text-xs hover:underline"
          >
            {f('brief.review', 'Review the model')}
            <ArrowUpRight aria-hidden="true" className="size-3" />
          </a>
        </div>
      </div>
    </section>
  )
}

function Metric({
  label,
  value,
  format,
  hint,
}: {
  label: string
  value: number
  format: (v: number) => string
  hint: string
}) {
  return (
    <div className="border-border border-b p-4 odd:border-r last:border-b-0 even:last:border-b-0 sm:p-5 lg:[&:nth-child(3)]:border-b-0">
      <dt className="text-[11px] text-muted-foreground uppercase tracking-wide">{label}</dt>
      <dd className="mt-1 font-bold text-xl tracking-tight">
        <AnimatedNumber value={value} format={format} />
      </dd>
      <dd className="mt-0.5 text-[11px] text-muted-foreground">{hint}</dd>
    </div>
  )
}
