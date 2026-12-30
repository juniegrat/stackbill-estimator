/** Migration-project cost model — the one-time cost of retiring a legacy estate
 *  onto a modern stack.
 *
 *  Distinct from the monthly run-cost engine: this estimates a migration
 *  PROJECT (effort → cost + timeline + resources) and contrasts a market-rate
 *  agency quote against the AI-accelerated in-house cost. The value gap is the
 *  headline; every input is tunable so stakeholders can pressure-test it live.
 *
 *  Effort is expressed in person-weeks per application, sized S/M/L/XL. The
 *  shipped estate is a worked example — replace the rows with your own. Bands
 *  are estimates, not measurements; the model always surfaces low/high, never a
 *  single false-precise number.
 */

export type SizeClass = 'S' | 'M' | 'L' | 'XL'

export interface LegacyApp {
  key: string
  name: string
  size: SizeClass
  /** Full-effort person-weeks a market team would bill (min / mid / max). */
  personWeeks: { min: number; mid: number; max: number }
  phase: string
  note: string
  /** Has a real data-migration surface (rows/tables) — carries irreducible risk. */
  dataMigration?: boolean
}

/** A worked example estate, ordered by a typical decommission sequence. Edit,
 *  add, or remove rows in the UI — nothing here is load-bearing. */
export const DEFAULT_ESTATE: LegacyApp[] = [
  {
    key: 'hardening',
    name: 'Security & continuity hardening',
    size: 'M',
    personWeeks: { min: 4, mid: 5, max: 6 },
    phase: 'Phase 0',
    note: 'Closes known exposure. No dependencies — fund it first.',
  },
  {
    key: 'integration-hub',
    name: 'Core API / integration hub',
    size: 'M',
    personWeeks: { min: 6, mid: 8, max: 11 },
    phase: 'Continuous',
    note: 'Prerequisite for every downstream decommission.',
  },
  {
    key: 'storefront',
    name: 'Public storefront (legacy CMS)',
    size: 'L',
    personWeeks: { min: 14, mid: 17, max: 20 },
    phase: 'Phase 1',
    note: 'Live revenue surface. Data migration — rehearse the cutover.',
    dataMigration: true,
  },
  {
    key: 'payments',
    name: 'Payments & direct-debit service',
    size: 'L',
    personWeeks: { min: 11, mid: 14, max: 18 },
    phase: 'Phase 2',
    note: 'Daily money movement on an out-of-support framework.',
    dataMigration: true,
  },
  {
    key: 'admin-erp',
    name: 'Internal admin / mini-ERP + partner API',
    size: 'L',
    personWeeks: { min: 12, mid: 16, max: 22 },
    phase: 'Phase 3',
    note: 'Replacements largely built. Wide table surface plus a partner API.',
    dataMigration: true,
  },
  {
    key: 'partner-platform',
    name: 'Partner / advisor platform',
    size: 'L',
    personWeeks: { min: 18, mid: 24, max: 32 },
    phase: 'Phase 4',
    note: 'High component reuse. Net-new: delegated authority + commission ledger.',
  },
  {
    key: 'monolith',
    name: 'Flagship legacy monolith (multi-brand)',
    size: 'XL',
    personWeeks: { min: 32, mid: 40, max: 52 },
    phase: 'Phase 5',
    note: 'Largest surface — several payment rails and marketplaces. Do it last, once traffic has moved.',
    dataMigration: true,
  },
  {
    key: 'satellites',
    name: 'In-store displays & satellite databases',
    size: 'S',
    personWeeks: { min: 4, mid: 6, max: 9 },
    phase: 'Phase 5+',
    note: 'Long tail — display screens and sibling databases.',
  },
]

export interface PortageAssumptions {
  /** Blended market day rate an agency would bill (EUR / person-day). */
  marketDayRateEUR: number
  /** Working days per person-week used to convert person-weeks → person-days. */
  daysPerWeek: number
  /** Agency overhead + margin multiplier on raw day-cost (e.g. 1.35 = +35%). */
  agencyMarginMult: number
  /** AI acceleration: fraction of effort compressed by disciplined AI-assisted
   *  engineering on a real base (0.6 = 60% less effort). */
  aiAccelerationPct: number
  /** In-house builder fully-loaded monthly cost (EUR / month). */
  builderMonthlyEUR: number
  /** How many builders run the in-house portage (1 today = the bus-factor risk). */
  builders: number
  /** Contingency / risk buffer applied to both sides (e.g. 0.2 = +20%). */
  riskBufferPct: number
  /** Annual third-party spend the finished migration lets you retire. */
  retiredVendorSpendAnnualEUR: number
}

export const DEFAULT_ASSUMPTIONS: PortageAssumptions = {
  marketDayRateEUR: 650,
  daysPerWeek: 5,
  agencyMarginMult: 1.3,
  aiAccelerationPct: 0.6,
  builderMonthlyEUR: 6000,
  builders: 1,
  riskBufferPct: 0.2,
  retiredVendorSpendAnnualEUR: 300000,
}

export interface PortageAppResult {
  app: LegacyApp
  marketWeeksMid: number
  marketCostEUR: { low: number; mid: number; high: number }
  actualWeeksMid: number
  actualCostEUR: { low: number; mid: number; high: number }
  valueGapEUR: number
}

export interface PortageResult {
  perApp: PortageAppResult[]
  totals: {
    marketPersonWeeks: { min: number; mid: number; max: number }
    marketCostEUR: { low: number; mid: number; high: number }
    actualPersonWeeks: { mid: number }
    actualCostEUR: { low: number; mid: number; high: number }
    valueGapEUR: number
    valueGapPct: number
    /** Calendar duration for the in-house team, accounting for builders in parallel. */
    calendarMonths: { mid: number }
  }
  roi: {
    retiredVendorSpendAnnualEUR: number
    /** Payback in months of the in-house migration cost against the annual retired spend. */
    paybackMonths: number
    /** 3-year net value: 3y savings − actual migration cost. */
    threeYearNetEUR: number
  }
  assumptions: PortageAssumptions
}

const WEEKS_PER_MONTH = 4.345

function bump(v: number, pct: number): number {
  return v * (1 + pct)
}

/** Pure computation — no app coupling, unit-tested. */
export function computePortage(estate: LegacyApp[], a: PortageAssumptions): PortageResult {
  const dayCost = a.marketDayRateEUR * a.agencyMarginMult
  const perApp: PortageAppResult[] = estate.map((app) => {
    const marketCostRaw = (band: number) => band * a.daysPerWeek * dayCost
    const marketCostEUR = {
      low: bump(marketCostRaw(app.personWeeks.min), a.riskBufferPct),
      mid: bump(marketCostRaw(app.personWeeks.mid), a.riskBufferPct),
      high: bump(marketCostRaw(app.personWeeks.max), a.riskBufferPct),
    }
    const aiMult = 1 - a.aiAccelerationPct
    const actualWeeks = (band: number) => band * aiMult
    // In-house cost is calendar-time × monthly builder cost (one fully-loaded
    // builder over the elapsed months), not a day-rate — that is the point.
    const actualCostRaw = (band: number) => (actualWeeks(band) / WEEKS_PER_MONTH) * a.builderMonthlyEUR
    const actualCostEUR = {
      low: bump(actualCostRaw(app.personWeeks.min), a.riskBufferPct),
      mid: bump(actualCostRaw(app.personWeeks.mid), a.riskBufferPct),
      high: bump(actualCostRaw(app.personWeeks.max), a.riskBufferPct),
    }
    return {
      app,
      marketWeeksMid: app.personWeeks.mid,
      marketCostEUR,
      actualWeeksMid: actualWeeks(app.personWeeks.mid),
      actualCostEUR,
      valueGapEUR: marketCostEUR.mid - actualCostEUR.mid,
    }
  })

  const sum = (pick: (r: PortageAppResult) => number) => perApp.reduce((t, r) => t + pick(r), 0)

  const marketCostEUR = {
    low: sum((r) => r.marketCostEUR.low),
    mid: sum((r) => r.marketCostEUR.mid),
    high: sum((r) => r.marketCostEUR.high),
  }
  const actualCostEUR = {
    low: sum((r) => r.actualCostEUR.low),
    mid: sum((r) => r.actualCostEUR.mid),
    high: sum((r) => r.actualCostEUR.high),
  }
  const marketPersonWeeks = {
    min: sum((r) => r.app.personWeeks.min),
    mid: sum((r) => r.app.personWeeks.mid),
    max: sum((r) => r.app.personWeeks.max),
  }
  const actualPersonWeeksMid = sum((r) => r.actualWeeksMid)
  const calendarMonthsMid = actualPersonWeeksMid / WEEKS_PER_MONTH / Math.max(1, a.builders)
  const valueGapEUR = marketCostEUR.mid - actualCostEUR.mid

  const monthlySavings = a.retiredVendorSpendAnnualEUR / 12
  const paybackMonths = monthlySavings > 0 ? actualCostEUR.mid / monthlySavings : Number.POSITIVE_INFINITY

  return {
    perApp,
    totals: {
      marketPersonWeeks,
      marketCostEUR,
      actualPersonWeeks: { mid: actualPersonWeeksMid },
      actualCostEUR,
      valueGapEUR,
      valueGapPct: marketCostEUR.mid > 0 ? valueGapEUR / marketCostEUR.mid : 0,
      calendarMonths: { mid: calendarMonthsMid },
    },
    roi: {
      retiredVendorSpendAnnualEUR: a.retiredVendorSpendAnnualEUR,
      paybackMonths,
      threeYearNetEUR: a.retiredVendorSpendAnnualEUR * 3 - actualCostEUR.mid,
    },
    assumptions: a,
  }
}
