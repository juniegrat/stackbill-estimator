import {
  type Breakdown,
  type Catalog,
  type CostLine,
  LAYERS,
  type Layer,
  type PriceOverrides,
  type Pricing,
  type PricingInput,
  type Profile,
  type Resource,
  type Selection,
} from './types'

/** Effective unit price after applying any user override. */
export function priceOf(resource: Resource, overrides: PriceOverrides): number {
  const o = overrides[resource.key]
  return o == null || Number.isNaN(o) ? resource.unitPriceUSD : o
}

/** How many driver-units this resource bills for, given a profile. */
export function quantityFor(resource: Resource, profile: Profile): number {
  if (resource.rule.type === 'flat') return 1
  return profile[resource.driver] ?? 0
}

/** Monthly USD cost of a single resource for a profile. */
export function lineCost(resource: Resource, profile: Profile, overrides: PriceOverrides): number {
  const price = priceOf(resource, overrides)
  switch (resource.rule.type) {
    case 'flat':
      return price
    case 'percent':
      return (price / 100) * (profile[resource.driver] ?? 0)
    case 'perUnit': {
      const qty = profile[resource.driver] ?? 0
      const billable = Math.max(0, qty - (resource.rule.includedUnits ?? 0))
      const blocks = resource.rule.blockSize ? Math.ceil(billable / resource.rule.blockSize) : billable
      return blocks * price
    }
    default:
      return 0
  }
}

export function computeBreakdown(
  catalog: Catalog,
  profile: Profile,
  selection: Selection,
  overrides: PriceOverrides,
): Breakdown {
  const lines: CostLine[] = []
  const byLayer: Record<Layer, number> = { infra: 0, saas: 0, seat: 0, ai: 0 }
  let marginableMonthly = 0
  let passThroughMonthly = 0

  for (const resource of catalog.resources) {
    if (!selection[resource.key]) continue
    const monthlyUSD = lineCost(resource, profile, overrides)
    lines.push({ resource, quantity: quantityFor(resource, profile), monthlyUSD })
    byLayer[resource.layer] += monthlyUSD
    if (resource.passThrough) passThroughMonthly += monthlyUSD
    else marginableMonthly += monthlyUSD
  }

  // Stable, useful ordering: by layer, then most expensive first.
  lines.sort((a, b) => {
    if (a.resource.layer !== b.resource.layer) {
      return LAYERS.indexOf(a.resource.layer) - LAYERS.indexOf(b.resource.layer)
    }
    return b.monthlyUSD - a.monthlyUSD
  })

  const costMonthly = marginableMonthly + passThroughMonthly
  return {
    lines,
    byLayer,
    marginableMonthly,
    passThroughMonthly,
    costMonthly,
    costAnnual: costMonthly * 12,
  }
}

/**
 * Apply cost-plus pricing only to the platform's margin-bearing cost. Costs
 * marked as pass-through are added back unchanged to the customer total.
 */
export function computePricing(
  marginableCostMonthly: number,
  profile: Profile,
  input: PricingInput,
  passThroughMonthly = 0,
): Pricing {
  const p = input.pct
  let platformPriceMonthly: number
  if (input.mode === 'markup') {
    platformPriceMonthly = marginableCostMonthly * (1 + p / 100)
  } else {
    // gross margin: price = cost / (1 - margin). Guard the degenerate >=100%.
    platformPriceMonthly = p >= 100 ? Number.POSITIVE_INFINITY : marginableCostMonthly / (1 - p / 100)
  }
  if (!Number.isFinite(platformPriceMonthly)) platformPriceMonthly = marginableCostMonthly
  const priceMonthly = platformPriceMonthly + passThroughMonthly
  return {
    ...input,
    marginableCostMonthly,
    passThroughMonthly,
    platformPriceMonthly,
    platformPriceAnnual: platformPriceMonthly * 12,
    priceMonthly,
    priceAnnual: priceMonthly * 12,
    profitMonthly: platformPriceMonthly - marginableCostMonthly,
    pricePerStaffUser: profile.staffUsers > 0 ? platformPriceMonthly / profile.staffUsers : 0,
  }
}

export interface Estimate {
  breakdown: Breakdown
  pricing: Pricing
}

export function estimate(
  catalog: Catalog,
  profile: Profile,
  selection: Selection,
  overrides: PriceOverrides,
  pricing: PricingInput,
): Estimate {
  const breakdown = computeBreakdown(catalog, profile, selection, overrides)
  return {
    breakdown,
    pricing: computePricing(breakdown.marginableMonthly, profile, pricing, breakdown.passThroughMonthly),
  }
}
