import { describe, expect, it } from 'vitest'
import { catalog } from './catalog'
import { computeScenarioInsights } from './insights'
import { DEFAULT_PRESET, PRESETS, selectionForPreset } from './presets'
import type { Catalog, Profile, Resource, Selection } from './types'

const profile: Profile = {
  ...DEFAULT_PRESET.profile,
  transactions: 10,
  gmv: 1000,
}

const resources: Resource[] = [
  {
    key: 'fixed',
    name: 'Fixed sourced cost',
    provider: 'Vendor',
    layer: 'infra',
    group: 'fixed',
    driver: 'flat',
    unit: 'flat/mo',
    unitPriceUSD: 100,
    rule: { type: 'flat' },
    confidence: 'high',
    sourceUrl: 'https://example.com/pricing',
  },
  {
    key: 'usage',
    name: 'Variable usage',
    provider: 'Vendor',
    layer: 'saas',
    group: 'usage',
    driver: 'transactions',
    unit: 'per transaction',
    unitPriceUSD: 2,
    rule: { type: 'perUnit' },
    confidence: 'medium',
  },
  {
    key: 'pass',
    name: 'Ranged pass-through',
    provider: 'Vendor',
    layer: 'saas',
    group: 'pass',
    driver: 'gmv',
    unit: '% of volume',
    unitPriceUSD: 1.4,
    unitPriceRangeUSD: { min: 1, max: 1.6 },
    rule: { type: 'percent' },
    passThrough: true,
    confidence: 'low',
  },
]

const testCatalog: Catalog = {
  fxUsdToEur: 0.9259,
  drivers: [
    { key: 'transactions', label: 'Transactions', unit: '/mo', section: 'usage' },
    { key: 'gmv', label: 'GMV', unit: 'USD/mo', section: 'payments' },
  ],
  groups: [
    { key: 'fixed', label: 'Fixed', layer: 'infra', mode: 'optional' },
    { key: 'usage', label: 'Usage', layer: 'saas', mode: 'optional' },
    { key: 'pass', label: 'Pass-through', layer: 'saas', mode: 'optional' },
  ],
  resources,
}

const allSelected: Selection = { fixed: true, usage: true, pass: true }

describe('computeScenarioInsights', () => {
  it('returns deterministic low/base/high cost from evidenced ranges', () => {
    const insights = computeScenarioInsights(testCatalog, profile, allSelected, {})
    expect(insights.lowMonthly).toBeCloseTo(130, 8)
    expect(insights.baseMonthly).toBeCloseTo(134, 8)
    expect(insights.highMonthly).toBeCloseTo(136, 8)
    expect(insights.rangeCoverageShare).toBeCloseTo(14 / 134, 8)
  })

  it('reports fixed, variable, and pass-through costs without double counting', () => {
    const insights = computeScenarioInsights(testCatalog, profile, allSelected, {})
    expect(insights.fixedMonthly).toBeCloseTo(100, 8)
    expect(insights.variableMonthly).toBeCloseTo(34, 8)
    expect(insights.passThroughMonthly).toBeCloseTo(14, 8)
    expect(insights.fixedMonthly + insights.variableMonthly).toBeCloseTo(insights.baseMonthly, 8)
  })

  it('computes cost-weighted confidence and source coverage', () => {
    const insights = computeScenarioInsights(testCatalog, profile, allSelected, {})
    const weightedConfidence = (100 * 1 + 20 * 0.6 + 14 * 0.25) / 134
    expect(insights.confidenceScore).toBeCloseTo(weightedConfidence, 8)
    expect(insights.confidenceLevel).toBe('high')
    expect(insights.sourceCoverage).toBeCloseTo(100 / 134, 8)
  })

  it('identifies concentration in the largest lines', () => {
    const insights = computeScenarioInsights(testCatalog, profile, allSelected, {})
    expect(insights.topLine).toEqual({
      resourceKey: 'fixed',
      name: 'Fixed sourced cost',
      monthlyUSD: 100,
      share: 100 / 134,
    })
    expect(insights.topThreeShare).toBeCloseTo(1, 8)
  })

  it('ranks one-at-a-time +10% driver sensitivities by monthly impact', () => {
    const insights = computeScenarioInsights(testCatalog, profile, allSelected, {})
    expect(insights.sensitivities).toHaveLength(2)
    expect(insights.sensitivities[0]).toMatchObject({
      driver: 'transactions',
      baseline: 10,
      monthlyImpact: 2,
    })
    expect(insights.sensitivities[0].impactPct).toBeCloseTo((2 / 134) * 100, 8)
    expect(insights.sensitivities[1]).toMatchObject({
      driver: 'gmv',
      baseline: 1000,
    })
    expect(insights.sensitivities[1].monthlyImpact).toBeCloseTo(1.4, 8)
  })

  it('treats a user price override as authoritative and collapses its range', () => {
    const insights = computeScenarioInsights(testCatalog, profile, allSelected, { pass: 1.2 })
    expect(insights.lowMonthly).toBeCloseTo(132, 8)
    expect(insights.baseMonthly).toBeCloseTo(132, 8)
    expect(insights.highMonthly).toBeCloseTo(132, 8)
    expect(insights.rangeCoverageShare).toBe(0)
    expect(insights.passThroughMonthly).toBeCloseTo(12, 8)
  })

  it('returns finite zero coverage metrics for a zero-cost selection', () => {
    const insights = computeScenarioInsights(testCatalog, profile, {}, {})
    expect(insights).toMatchObject({
      lowMonthly: 0,
      baseMonthly: 0,
      highMonthly: 0,
      rangeCoverageShare: 0,
      fixedMonthly: 0,
      variableMonthly: 0,
      passThroughMonthly: 0,
      confidenceScore: 0,
      confidenceLevel: 'low',
      sourceCoverage: 0,
      topLine: null,
      topThreeShare: 0,
    })
    expect(insights.sensitivities.every((item) => item.monthlyImpact === 0 && item.impactPct === 0)).toBe(true)
  })

  it('does not mutate catalog, profile, selection, or overrides', () => {
    const profileBefore = structuredClone(profile)
    const selectionBefore = structuredClone(allSelected)
    const overrides = { pass: 1.2 }
    const overridesBefore = structuredClone(overrides)
    const first = computeScenarioInsights(testCatalog, profile, allSelected, overrides)
    const second = computeScenarioInsights(testCatalog, profile, allSelected, overrides)
    expect(second).toEqual(first)
    expect(profile).toEqual(profileBefore)
    expect(allSelected).toEqual(selectionBefore)
    expect(overrides).toEqual(overridesBefore)
  })

  it('integrates the card-fee range and GMV sensitivity on a payments-heavy preset', () => {
    const regulated = PRESETS.find((preset) => preset.name === 'Regulated / KYC-heavy')
    if (!regulated) throw new Error('Missing the Regulated / KYC-heavy preset')
    const selection = selectionForPreset(catalog, regulated)
    const insights = computeScenarioInsights(catalog, regulated.profile, selection, {})
    const gmvSensitivity = insights.sensitivities.find((item) => item.driver === 'gmv')

    expect(insights.lowMonthly).toBeLessThan(insights.baseMonthly)
    expect(insights.highMonthly).toBeGreaterThan(insights.baseMonthly)
    // 1.4% of the preset's 600,000 card GMV
    expect(insights.passThroughMonthly).toBeCloseTo(8400, 6)
    expect(insights.topLine?.resourceKey).toBe('card_fees')
    expect(insights.confidenceLevel).toBe('low')
    // +10% GMV moves the card fee by 1.4% of 60,000
    expect(gmvSensitivity?.monthlyImpact).toBeCloseTo(840, 6)
  })
})
