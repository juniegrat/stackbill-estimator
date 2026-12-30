/** Compact per-scenario stack editor for A/B mode: each exclusive group is a
 *  <select> of providers, each optional group a row of toggle chips. Every option
 *  shows its monthly cost for this scenario so trade-offs are visible inline.
 */
import { catalog } from '#/cost/catalog'
import type { Resource, Selection } from '#/cost/types'
import { useCatalogT } from '#/i18n/catalog-i18n'
import { cn } from '#/lib/utils'

export function CompactStack({
  selection,
  costOf,
  onSelectExclusive,
  onToggle,
  m,
}: {
  selection: Selection
  costOf: (r: Resource) => number
  onSelectExclusive: (key: string) => void
  onToggle: (key: string) => void
  m: (usd: number) => string
}) {
  const t = useCatalogT()
  return (
    <div className="flex flex-col gap-2.5">
      {catalog.groups.map((group) => {
        const members = catalog.resources.filter((r) => r.group === group.key)
        if (members.length === 0) return null

        if (group.mode === 'exclusive') {
          const selected = members.find((r) => selection[r.key])
          return (
            <label key={group.key} className="flex flex-col gap-1">
              <span className="text-[11px] text-muted-foreground">{t.groupLabel(group)}</span>
              <select
                value={selected?.key ?? ''}
                onChange={(ev) => onSelectExclusive(ev.target.value)}
                className="rounded-md border border-input bg-background px-2 py-1.5 text-xs outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
              >
                {members.map((r) => (
                  <option key={r.key} value={r.key}>
                    {t.resourceName(r)} · {m(costOf(r))}
                  </option>
                ))}
              </select>
            </label>
          )
        }

        return (
          <div key={group.key} className="flex flex-col gap-1">
            <span className="text-[11px] text-muted-foreground">{t.groupLabel(group)}</span>
            <div className="flex flex-wrap gap-1.5">
              {members.map((r) => {
                const on = Boolean(selection[r.key])
                return (
                  <button
                    key={r.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => onToggle(r.key)}
                    className={cn(
                      'min-h-8 rounded-md border px-2 py-1 text-[11px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
                      on
                        ? 'border-primary bg-accent text-accent-foreground'
                        : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    {t.resourceName(r)} · {m(costOf(r))}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
