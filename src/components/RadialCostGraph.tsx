/** Radial sunburst of cost composition.
 *
 *  Inner ring = cost layers (infra / saas / seat / ai), outer ring = the
 *  individual line items within each layer (tonal shades of the layer colour).
 *  The centre shows the monthly total, or the hovered slice's value + share.
 *  Pure SVG — no chart dependency, theme-safe via the same CSS layer vars the
 *  composition bar uses.
 */
import { useState } from 'react'
import { useIntl } from 'react-intl'
import type { Layer } from '#/cost/types'

export interface RadialLayer {
  key: Layer
  label: string
  value: number
  color: string
}

export interface RadialItem {
  key: string
  label: string
  value: number
  layer: Layer
}

const CX = 120
const CY = 120
const R_LAYER_IN = 54
const R_LAYER_OUT = 78
const R_ITEM_IN = 84
const R_ITEM_OUT = 108
const PAD_LAYER = 2.4 // degrees of gap between layer slices
const PAD_ITEM = 1.1 // degrees of gap between item slices
const PATH_PRECISION = 4

function pathNumber(value: number): string {
  const fixed = value.toFixed(PATH_PRECISION)
  if (fixed === '0.0000' || fixed === '-0.0000') return '0'
  return fixed.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
}

function polar(r: number, angleDeg: number): [number, number] {
  const a = ((angleDeg - 90) * Math.PI) / 180
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)]
}

/** SVG path for an annular sector (donut slice) from a0→a1 degrees. */
function annular(rIn: number, rOut: number, a0: number, a1: number): string {
  const large = a1 - a0 > 180 ? 1 : 0
  const [ox0, oy0] = polar(rOut, a0)
  const [ox1, oy1] = polar(rOut, a1)
  const [ix1, iy1] = polar(rIn, a1)
  const [ix0, iy0] = polar(rIn, a0)
  return [
    `M ${pathNumber(ox0)} ${pathNumber(oy0)}`,
    `A ${rOut} ${rOut} 0 ${large} 1 ${pathNumber(ox1)} ${pathNumber(oy1)}`,
    `L ${pathNumber(ix1)} ${pathNumber(iy1)}`,
    `A ${rIn} ${rIn} 0 ${large} 0 ${pathNumber(ix0)} ${pathNumber(iy0)}`,
    'Z',
  ].join(' ')
}

interface Arc {
  id: string
  ring: 'layer' | 'item'
  layerKey: Layer
  label: string
  value: number
  color: string
  fillOpacity: number
  d: string
}

interface Hover {
  id: string
  kind: 'layer' | 'item'
  layerKey: Layer
  label: string
  value: number
}

export function RadialCostGraph({
  layers,
  items,
  total,
  format,
}: {
  layers: RadialLayer[]
  items: RadialItem[]
  total: number
  format: (usd: number) => string
}) {
  const intl = useIntl()
  const [hover, setHover] = useState<Hover | null>(null)
  const grandTotal = total > 0 ? total : 0
  const active = layers.filter((l) => l.value > 0)

  const layerArcs: Arc[] = []
  const itemArcs: Arc[] = []

  if (grandTotal > 0) {
    let cursor = 0
    for (const seg of active) {
      const sweep = (seg.value / grandTotal) * 360
      const start = cursor
      const end = cursor + sweep
      const padL = Math.min(PAD_LAYER, sweep * 0.4) / 2
      layerArcs.push({
        id: `layer:${seg.key}`,
        ring: 'layer',
        layerKey: seg.key,
        label: seg.label,
        value: seg.value,
        color: seg.color,
        fillOpacity: 0.95,
        d: annular(R_LAYER_IN, R_LAYER_OUT, start + padL, end - padL),
      })

      const members = items.filter((i) => i.layer === seg.key).sort((a, b) => b.value - a.value)
      let ic = start
      members.forEach((it, idx) => {
        const isweep = (it.value / grandTotal) * 360
        if (isweep > 0.05) {
          const padI = Math.min(PAD_ITEM, isweep * 0.4) / 2
          itemArcs.push({
            id: `item:${it.key}`,
            ring: 'item',
            layerKey: seg.key,
            label: it.label,
            value: it.value,
            color: seg.color,
            fillOpacity: Math.max(0.42, 0.9 - idx * 0.13),
            d: annular(R_ITEM_IN, R_ITEM_OUT, ic + padI, ic + isweep - padI),
          })
        }
        ic += isweep
      })
      cursor = end
    }
  }

  const isLit = (arc: Arc): boolean => {
    if (!hover) return true
    if (hover.kind === 'layer') return arc.layerKey === hover.layerKey
    return arc.id === hover.id || (arc.ring === 'layer' && arc.layerKey === hover.layerKey)
  }

  const centreValue = hover ? hover.value : grandTotal
  const sharePct = grandTotal > 0 ? Math.round((centreValue / grandTotal) * 100) : 0

  return (
    <div className="flex justify-center py-1">
      <svg
        viewBox="0 0 240 240"
        className="radial-in h-auto w-full max-w-[260px]"
        role="img"
        aria-label={intl.formatMessage({
          id: 'comp.aria',
          defaultMessage: 'Cost composition by layer and line item',
        })}
      >
        {grandTotal <= 0 ? (
          <circle
            cx={CX}
            cy={CY}
            r={(R_LAYER_IN + R_ITEM_OUT) / 2}
            fill="none"
            stroke="var(--muted)"
            strokeWidth={R_ITEM_OUT - R_LAYER_IN}
          />
        ) : (
          // biome-ignore lint/a11y/noStaticElementInteractions: decorative chart hover; every value is also in the legend, the line-item list, and each slice's <title>
          <g onMouseLeave={() => setHover(null)}>
            {[...layerArcs, ...itemArcs].map((arc) => (
              // biome-ignore lint/a11y/noStaticElementInteractions: decorative chart hover; every value is also in the legend, the line-item list, and each slice's <title>
              <path
                key={arc.id}
                d={arc.d}
                fill={arc.color}
                fillOpacity={arc.fillOpacity}
                stroke="var(--card)"
                strokeWidth={1}
                opacity={isLit(arc) ? 1 : 0.26}
                style={{ transition: 'opacity 200ms ease', cursor: 'pointer' }}
                onMouseEnter={() =>
                  setHover({
                    id: arc.id,
                    kind: arc.ring,
                    layerKey: arc.layerKey,
                    label: arc.label,
                    value: arc.value,
                  })
                }
              >
                <title>{`${arc.label}: ${format(arc.value)}`}</title>
              </path>
            ))}
          </g>
        )}

        <foreignObject x={CX - 50} y={CY - 30} width={100} height={60}>
          <div className="flex h-full flex-col items-center justify-center text-center leading-none">
            <span className="font-bold text-base text-foreground tnum tracking-tight">
              {grandTotal > 0 ? format(centreValue) : '—'}
            </span>
            <span className="mt-1 line-clamp-1 max-w-[92px] px-1 text-[10px] text-muted-foreground">
              {hover
                ? `${hover.label} · ${sharePct}%`
                : intl.formatMessage({ id: 'comp.totalPerMo', defaultMessage: 'total / mo' })}
            </span>
          </div>
        </foreignObject>
      </svg>
    </div>
  )
}
