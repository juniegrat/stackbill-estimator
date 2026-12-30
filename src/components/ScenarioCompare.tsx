/** Side-by-side A/B of the current estimate against another scenario, with a
 *  delta column. Rows are computed by the caller (layers + totals) so this stays
 *  a dumb presentational table.
 */
export interface CompareRow {
  label: string
  current: number
  compare: number
  /** Render bold (totals / price rows). */
  emphasis?: boolean
  /** Price/revenue deltas have no universal good/bad direction. */
  deltaTone?: 'cost' | 'neutral'
}

export function ScenarioCompare({
  rows,
  currentLabel,
  compareLabel,
  format,
}: {
  rows: CompareRow[]
  currentLabel: string
  compareLabel: string
  format: (usd: number) => string
}) {
  return (
    <div className="overflow-x-auto overscroll-x-contain">
      <table className="w-full min-w-[20rem] table-fixed border-collapse text-sm">
        <caption className="sr-only">
          {currentLabel} / {compareLabel}
        </caption>
        <colgroup>
          <col className="w-[40%]" />
          <col className="w-[20%]" />
          <col className="w-[20%]" />
          <col className="w-[20%]" />
        </colgroup>
        <thead>
          <tr className="border-border border-b text-[11px] text-muted-foreground">
            <th scope="col" aria-label="Metric" className="pb-1.5 text-left font-normal" />
            <th scope="col" className="truncate pb-1.5 text-right font-normal" title={currentLabel}>
              {currentLabel}
            </th>
            <th scope="col" className="truncate pb-1.5 text-right font-normal" title={compareLabel}>
              {compareLabel}
            </th>
            <th scope="col" className="pb-1.5 text-right font-normal">
              Δ
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const delta = r.compare - r.current
            const deltaColor =
              r.deltaTone === 'neutral' || Math.abs(delta) < 0.005
                ? 'text-muted-foreground'
                : delta < 0
                  ? 'text-[var(--positive)]'
                  : 'text-destructive'
            const sign = delta > 0.005 ? '+' : ''
            return (
              <tr key={r.label} className={r.emphasis ? 'border-border border-t font-semibold' : ''}>
                <th
                  scope="row"
                  className={`truncate py-1 pr-2 text-left font-normal ${
                    r.emphasis ? 'font-semibold' : 'text-muted-foreground'
                  }`}
                  title={r.label}
                >
                  {r.label}
                </th>
                <td className="whitespace-nowrap py-1 text-right tnum">{format(r.current)}</td>
                <td className="whitespace-nowrap py-1 text-right tnum">{format(r.compare)}</td>
                <td className={`whitespace-nowrap py-1 text-right text-xs tnum ${deltaColor}`}>
                  {Math.abs(delta) < 0.005 ? '—' : `${sign}${format(delta)}`}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
