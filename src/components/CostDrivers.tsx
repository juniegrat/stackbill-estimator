/** "What drives cost" — ranks every selected line item by the usage driver it
 *  bills off, so the dominant lever (often the card fee on GMV) is
 *  obvious at a glance. Pure derived view of the breakdown; hand-rolled bars to
 *  match the radial graph's style.
 */
import { useIntl } from 'react-intl'
import { type DriverKey, LAYER_META, type Layer } from '#/cost/types'

export interface DriverLine {
  value: number
  driver: DriverKey
  layer: Layer
}

interface Group {
  key: string
  label: string
  value: number
  color: string
}

export function CostDrivers({
  lines,
  driverLabels,
  total,
  format,
}: {
  lines: DriverLine[]
  driverLabels: Partial<Record<DriverKey, string>>
  total: number
  format: (usd: number) => string
}) {
  const intl = useIntl()
  const byDriver = new Map<DriverKey, { value: number; layer: Layer; layerValue: number }>()
  for (const l of lines) {
    if (l.value <= 0) continue
    const g = byDriver.get(l.driver)
    if (!g) {
      byDriver.set(l.driver, { value: l.value, layer: l.layer, layerValue: l.value })
    } else {
      g.value += l.value
      // colour the bar by the layer of the biggest contributing line
      if (l.value > g.layerValue) {
        g.layer = l.layer
        g.layerValue = l.value
      }
    }
  }

  const groups: Group[] = [...byDriver.entries()]
    .map(([driver, g]) => ({
      key: driver,
      label:
        driver === 'flat'
          ? intl.formatMessage({ id: 'drivers.fixed', defaultMessage: 'Fixed / flat fees' })
          : (driverLabels[driver] ?? driver),
      value: g.value,
      color: LAYER_META[g.layer].cssVar,
    }))
    .sort((a, b) => b.value - a.value)

  if (groups.length === 0) {
    return (
      <p className="text-muted-foreground text-xs">
        {intl.formatMessage({ id: 'drivers.empty', defaultMessage: 'Nothing billed yet.' })}
      </p>
    )
  }

  const max = groups[0].value || 1
  const grand = total > 0 ? total : 1

  return (
    <div className="flex flex-col gap-2.5">
      {groups.map((g) => (
        <div key={g.key} className="flex items-center gap-2">
          <span className="w-28 shrink-0 truncate text-muted-foreground text-xs" title={g.label}>
            {g.label}
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full" style={{ width: `${(g.value / max) * 100}%`, background: g.color }} />
          </div>
          <span className="w-16 shrink-0 text-right font-medium text-xs tnum">{format(g.value)}</span>
          <span className="w-9 shrink-0 text-right text-[11px] text-muted-foreground tnum">
            {Math.round((g.value / grand) * 100)}%
          </span>
        </div>
      ))}
    </div>
  )
}
