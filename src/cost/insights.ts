import { computeBreakdown, lineCost, priceOf } from './engine'
import type { Catalog, DriverKey, PriceOverrides, Profile, Resource, Selection } from './types'

export type InsightConfidenceLevel = Resource['confidence']

export interface DriverSensitivity {
  driver: DriverKey
  /** Current monthly driver value before the 10% increase. */
  baseline: number
  /** Change in total monthly cost after increasing only this driver by 10%. */
  monthlyImpact: number
  /** monthlyImpact as a percentage of the baseline monthly cost (0..100). */
  impactPct: number
}

export interface TopCostLine {
  resourceKey: string
  name: string
  monthlyUSD: number
  /** Share of baseline monthly cost (0..1). */
  share: number
}

export interface ScenarioInsights {
  lowMonthly: number
  baseMonthly: number
  highMonthly: number
  /** Cost share covered by an explicit evidenced unit-price range (0..1). */
  rangeCoverageShare: number
  fixedMonthly: number
  variableMonthly: number
  passThroughMonthly: number
  /** Cost-weighted confidence score where high=1, medium=0.6, low=0.25. */
  confidenceScore: number
  confidenceLevel: InsightConfidenceLevel
  /** Cost share whose catalog resource has a source URL (0..1). */
  sourceCoverage: number
  topLine: TopCostLine | null
  /** Share of baseline monthly cost represented by the three largest lines (0..1). */
  topThreeShare: number
  sensitivities: DriverSensitivity[]
}

const CONFIDENCE_WEIGHT: Record<InsightConfidenceLevel, number> = {
  high: 1,
  medium: 0.6,
  low: 0.25,
}

function ratio(value: number, total: number): number {
  return total > 0 ? value / total : 0
}

function confidenceLevel(score: number): InsightConfidenceLevel {
  if (score >= 0.8) return 'high'
  if (score >= 0.5) return 'medium'
  return 'low'
}

function hasPriceOverride(resource: Resource, overrides: PriceOverrides): boolean {
  const value = overrides[resource.key]
  return value != null && !Number.isNaN(value)
}

function costAtPrice(resource: Resource, profile: Profile, unitPriceUSD: number): number {
  return lineCost(resource, profile, { [resource.key]: unitPriceUSD })
}

/**
 * Derive deterministic decision-support metrics from one scenario.
 *
 * Price ranges are applied simultaneously to produce conservative low/high
 * totals. An explicit user override is treated as authoritative and collapses
 * that resource's range to the overridden price. Sensitivity increases one
 * usage driver at a time by 10%, leaving the stack and all prices unchanged.
 */
export function computeScenarioInsights(
  catalog: Catalog,
  profile: Profile,
  selection: Selection,
  overrides: PriceOverrides,
): ScenarioInsights {
  const breakdown = computeBreakdown(catalog, profile, selection, overrides)
  const baseMonthly = breakdown.costMonthly
  let lowMonthly = 0
  let highMonthly = 0
  let rangedMonthly = 0
  let fixedMonthly = 0
  let variableMonthly = 0
  let weightedConfidence = 0
  let sourcedMonthly = 0

  for (const line of breakdown.lines) {
    const { resource, monthlyUSD } = line
    const effectivePrice = priceOf(resource, overrides)
    const range = resource.unitPriceRangeUSD
    const rangeApplies = Boolean(range) && !hasPriceOverride(resource, overrides)

    if (rangeApplies && range) {
      const lowPrice = Math.min(range.min, effectivePrice, range.max)
      const highPrice = Math.max(range.min, effectivePrice, range.max)
      lowMonthly += costAtPrice(resource, profile, lowPrice)
      highMonthly += costAtPrice(resource, profile, highPrice)
      rangedMonthly += monthlyUSD
    } else {
      lowMonthly += monthlyUSD
      highMonthly += monthlyUSD
    }

    if (resource.rule.type === 'flat') fixedMonthly += monthlyUSD
    else variableMonthly += monthlyUSD
    weightedConfidence += monthlyUSD * CONFIDENCE_WEIGHT[resource.confidence]
    if (resource.sourceUrl) sourcedMonthly += monthlyUSD
  }

  const rankedLines = [...breakdown.lines].sort((a, b) => b.monthlyUSD - a.monthlyUSD)
  const largest = rankedLines[0]
  const topLine =
    largest && largest.monthlyUSD > 0
      ? {
          resourceKey: largest.resource.key,
          name: largest.resource.name,
          monthlyUSD: largest.monthlyUSD,
          share: ratio(largest.monthlyUSD, baseMonthly),
        }
      : null
  const topThreeMonthly = rankedLines.slice(0, 3).reduce((sum, line) => sum + line.monthlyUSD, 0)

  const sensitivities = catalog.drivers
    .filter((driver) => profile[driver.key] > 0)
    .map((driver): DriverSensitivity => {
      const baseline = profile[driver.key]
      const nextProfile = { ...profile, [driver.key]: baseline * 1.1 }
      const increasedMonthly = computeBreakdown(catalog, nextProfile, selection, overrides).costMonthly
      const rawImpact = increasedMonthly - baseMonthly
      const monthlyImpact = Math.abs(rawImpact) < 1e-9 ? 0 : rawImpact
      return {
        driver: driver.key,
        baseline,
        monthlyImpact,
        impactPct: ratio(monthlyImpact, baseMonthly) * 100,
      }
    })
    .sort((a, b) => Math.abs(b.monthlyImpact) - Math.abs(a.monthlyImpact))

  const confidenceScore = ratio(weightedConfidence, baseMonthly)
  return {
    lowMonthly,
    baseMonthly,
    highMonthly,
    rangeCoverageShare: ratio(rangedMonthly, baseMonthly),
    fixedMonthly,
    variableMonthly,
    passThroughMonthly: breakdown.passThroughMonthly,
    confidenceScore,
    confidenceLevel: confidenceLevel(confidenceScore),
    sourceCoverage: ratio(sourcedMonthly, baseMonthly),
    topLine,
    topThreeShare: ratio(topThreeMonthly, baseMonthly),
    sensitivities,
  }
}
