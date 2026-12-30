import { useIntl } from 'react-intl'
import type { DriverKey } from '#/cost/types'

export interface SensitivityItem {
  driver: DriverKey
  monthlyImpact: number
  impactPct: number
}

export function SensitivityPanel({
  items,
  labels,
  format,
}: {
  items: SensitivityItem[]
  labels: Partial<Record<DriverKey, string>>
  format: (usd: number) => string
}) {
  const intl = useIntl()
  const top = items.filter((item) => item.monthlyImpact > 0.005).slice(0, 4)
  const max = top[0]?.monthlyImpact || 1

  if (top.length === 0) {
    return (
      <p className="text-muted-foreground text-xs">
        {intl.formatMessage({
          id: 'sensitivity.stable',
          defaultMessage: 'No usage-based exposure at the current workload.',
        })}
      </p>
    )
  }

  return (
    <div className="space-y-3">
      {top.map((item) => {
        const label = labels[item.driver] ?? item.driver
        return (
          <div key={item.driver}>
            <div className="mb-1.5 flex items-baseline gap-2 text-xs">
              <span className="min-w-0 flex-1 truncate font-medium" title={label}>
                {label}
              </span>
              <span className="shrink-0 text-muted-foreground">
                {intl.formatMessage({ id: 'sensitivity.stress', defaultMessage: '+10% usage' })}
              </span>
              <span className="w-20 shrink-0 text-right font-semibold tnum">+{format(item.monthlyImpact)}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${Math.max(2, (item.monthlyImpact / max) * 100)}%` }}
              />
            </div>
          </div>
        )
      })}
      <p className="text-[11px] text-muted-foreground">
        {intl.formatMessage({
          id: 'sensitivity.method',
          defaultMessage: 'Exact scenario recalculation; all other assumptions stay constant.',
        })}
      </p>
    </div>
  )
}
