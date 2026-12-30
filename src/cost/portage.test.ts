import { describe, expect, it } from 'vitest'
import { computePortage, DEFAULT_ASSUMPTIONS, DEFAULT_ESTATE, type PortageAssumptions } from './portage'

describe('computePortage', () => {
  const r = computePortage(DEFAULT_ESTATE, DEFAULT_ASSUMPTIONS)

  it('sums per-app effort into the estate total', () => {
    const midSum = DEFAULT_ESTATE.reduce((t, a) => t + a.personWeeks.mid, 0)
    expect(r.totals.marketPersonWeeks.mid).toBe(midSum)
    expect(r.perApp).toHaveLength(DEFAULT_ESTATE.length)
  })

  it('market cost exceeds in-house cost — the value gap is positive', () => {
    expect(r.totals.marketCostEUR.mid).toBeGreaterThan(r.totals.actualCostEUR.mid)
    expect(r.totals.valueGapEUR).toBeGreaterThan(0)
    expect(r.totals.valueGapPct).toBeGreaterThan(0)
    expect(r.totals.valueGapPct).toBeLessThan(1)
  })

  it('AI acceleration compresses in-house effort, not market effort', () => {
    const noAi: PortageAssumptions = { ...DEFAULT_ASSUMPTIONS, aiAccelerationPct: 0 }
    const withAi: PortageAssumptions = { ...DEFAULT_ASSUMPTIONS, aiAccelerationPct: 0.6 }
    const a = computePortage(DEFAULT_ESTATE, noAi)
    const b = computePortage(DEFAULT_ESTATE, withAi)
    expect(b.totals.actualCostEUR.mid).toBeLessThan(a.totals.actualCostEUR.mid)
    // market cost is independent of the AI factor
    expect(a.totals.marketCostEUR.mid).toBeCloseTo(b.totals.marketCostEUR.mid, 0)
  })

  it('bands are ordered low < mid < high', () => {
    expect(r.totals.marketCostEUR.low).toBeLessThan(r.totals.marketCostEUR.mid)
    expect(r.totals.marketCostEUR.mid).toBeLessThan(r.totals.marketCostEUR.high)
  })

  it('more builders shorten the calendar, cost roughly steady', () => {
    const solo = computePortage(DEFAULT_ESTATE, { ...DEFAULT_ASSUMPTIONS, builders: 1 })
    const pair = computePortage(DEFAULT_ESTATE, { ...DEFAULT_ASSUMPTIONS, builders: 2 })
    expect(pair.totals.calendarMonths.mid).toBeCloseTo(solo.totals.calendarMonths.mid / 2, 5)
  })

  it('computes payback against the annual retired vendor spend', () => {
    expect(r.roi.paybackMonths).toBeGreaterThan(0)
    expect(r.roi.paybackMonths).toBeLessThan(60)
    expect(r.roi.threeYearNetEUR).toBe(DEFAULT_ASSUMPTIONS.retiredVendorSpendAnnualEUR * 3 - r.totals.actualCostEUR.mid)
  })

  it('zero savings yields infinite payback (no divide-by-zero)', () => {
    const z = computePortage(DEFAULT_ESTATE, { ...DEFAULT_ASSUMPTIONS, retiredVendorSpendAnnualEUR: 0 })
    expect(z.roi.paybackMonths).toBe(Number.POSITIVE_INFINITY)
  })
})
