import { describe, expect, it } from 'vitest'
import { catalog } from './catalog'
import { computeBreakdown, computePricing, estimate, lineCost } from './engine'
import {
  buildManagedSelection,
  CONTRAST_PRESET,
  DEFAULT_PRESET,
  PRESETS,
  selectionForPreset,
  setExclusive,
} from './presets'
import type { PriceOverrides, Profile, Resource } from './types'

const NO_OVERRIDES: PriceOverrides = {}

function res(partial: Partial<Resource>): Resource {
  return {
    key: 'x',
    name: 'x',
    provider: 'x',
    layer: 'infra',
    group: 'g',
    driver: 'flat',
    unit: 'u',
    unitPriceUSD: 0,
    rule: { type: 'flat' },
    confidence: 'high',
    ...partial,
  }
}

function preset(name: string) {
  const found = PRESETS.find((p) => p.name === name)
  if (!found) throw new Error(`Missing preset: ${name}`)
  return found
}

/** DEFAULT_PRESET is "B2B SaaS — Growth". */
const growthProfile: Profile = DEFAULT_PRESET.profile
const mvpPreset = preset('SaaS MVP')
const regulatedPreset = preset('Regulated / KYC-heavy')
const regulatedProfile: Profile = regulatedPreset.profile

describe('preset wiring', () => {
  it('every preset name is unique — presetName is the persisted identifier', () => {
    const names = PRESETS.map((p) => p.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it('the A/B contrast preset is never the default preset', () => {
    // Regression: DEFAULT_PRESET and scenario B both used to be hardcoded to
    // PRESETS[1], so moving the default silently compared a preset with itself.
    expect(CONTRAST_PRESET).not.toBe(DEFAULT_PRESET)
    expect(CONTRAST_PRESET.name).not.toBe(DEFAULT_PRESET.name)
  })

  it('every preset resolves to a selection with exactly one line per exclusive group', () => {
    for (const p of PRESETS) {
      const selection = selectionForPreset(catalog, p)
      for (const group of catalog.groups.filter((g) => g.mode === 'exclusive')) {
        const on = catalog.resources.filter((r) => r.group === group.key && selection[r.key])
        expect(`${p.name}/${group.key}: ${on.length}`).toBe(`${p.name}/${group.key}: 1`)
      }
    }
  })

  it('every preset produces a positive monthly cost', () => {
    for (const p of PRESETS) {
      const { breakdown } = estimate(catalog, p.profile, selectionForPreset(catalog, p), NO_OVERRIDES, {
        mode: 'markup',
        pct: 0,
      })
      expect(`${p.name}: ${breakdown.costMonthly > 0}`).toBe(`${p.name}: true`)
    }
  })

  it('every selected resource key exists in the catalog', () => {
    const keys = new Set(catalog.resources.map((r) => r.key))
    for (const p of PRESETS) {
      const unknown = Object.keys(selectionForPreset(catalog, p)).filter((k) => !keys.has(k))
      expect(unknown).toEqual([])
    }
  })
})

describe('lineCost rules', () => {
  it('flat returns the unit price regardless of profile', () => {
    const r = res({ rule: { type: 'flat' }, unitPriceUSD: 26 })
    expect(lineCost(r, growthProfile, NO_OVERRIDES)).toBe(26)
  })

  it('perUnit multiplies by billable units beyond the included quota', () => {
    const r = res({ driver: 'storageGB', unitPriceUSD: 0.015, rule: { type: 'perUnit', includedUnits: 10 } })
    const p: Profile = { ...growthProfile, storageGB: 50 }
    expect(lineCost(r, p, NO_OVERRIDES)).toBeCloseTo((50 - 10) * 0.015, 6)
  })

  it('perUnit never goes negative below the included quota', () => {
    const r = res({ driver: 'storageGB', unitPriceUSD: 0.5, rule: { type: 'perUnit', includedUnits: 100 } })
    const p: Profile = { ...growthProfile, storageGB: 20 }
    expect(lineCost(r, p, NO_OVERRIDES)).toBe(0)
  })

  it('percent reads the unit price as a percentage of the driver value', () => {
    const r = res({ driver: 'gmv', unitPriceUSD: 1.4, rule: { type: 'percent' } })
    const p: Profile = { ...growthProfile, gmv: 200000 }
    // 1.4% of 200,000 = 2,800
    expect(lineCost(r, p, NO_OVERRIDES)).toBeCloseTo(2800, 6)
  })

  it('applies a user price override', () => {
    const r = res({ key: 'k', rule: { type: 'flat' }, unitPriceUSD: 26 })
    expect(lineCost(r, growthProfile, { k: 99 })).toBe(99)
  })
})

describe('pricing modes', () => {
  it('markup adds the percentage on top of cost', () => {
    const p = computePricing(1000, growthProfile, { mode: 'markup', pct: 30 })
    expect(p.marginableCostMonthly).toBe(1000)
    expect(p.passThroughMonthly).toBe(0)
    expect(p.platformPriceMonthly).toBeCloseTo(1300, 6)
    expect(p.priceMonthly).toBeCloseTo(1300, 6)
    expect(p.profitMonthly).toBeCloseTo(300, 6)
  })

  it('adds pass-through costs unchanged after markup', () => {
    const p = computePricing(1000, growthProfile, { mode: 'markup', pct: 30 }, 200)
    expect(p.platformPriceMonthly).toBeCloseTo(1300, 6)
    expect(p.platformPriceAnnual).toBeCloseTo(15600, 6)
    expect(p.passThroughMonthly).toBe(200)
    expect(p.priceMonthly).toBeCloseTo(1500, 6)
    expect(p.priceAnnual).toBeCloseTo(18000, 6)
    expect(p.profitMonthly).toBeCloseTo(300, 6)
  })

  it('margin solves price so profit is that fraction of price', () => {
    const p = computePricing(1000, growthProfile, { mode: 'margin', pct: 50 }, 200)
    expect(p.platformPriceMonthly).toBeCloseTo(2000, 6) // 1000 / (1 - 0.5)
    expect(p.priceMonthly).toBeCloseTo(2200, 6)
    expect(p.profitMonthly).toBeCloseTo(1000, 6)
  })

  it('price-per-staff-seat uses platform price rather than pass-through total', () => {
    const p = computePricing(1500, { ...growthProfile, staffUsers: 15 }, { mode: 'markup', pct: 0 }, 3000)
    expect(p.pricePerStaffUser).toBeCloseTo(100, 6)
    expect(p.priceMonthly).toBe(4500)
  })
})

describe('full estimate on the default preset', () => {
  it('produces positive, layered costs and price >= cost on the default preset', () => {
    const selection = selectionForPreset(catalog, DEFAULT_PRESET)
    const { breakdown, pricing } = estimate(catalog, growthProfile, selection, NO_OVERRIDES, {
      mode: 'markup',
      pct: 40,
    })
    expect(breakdown.costMonthly).toBeGreaterThan(0)
    expect(breakdown.costAnnual).toBeCloseTo(breakdown.costMonthly * 12, 6)
    expect(pricing.priceMonthly).toBeGreaterThanOrEqual(breakdown.costMonthly)
    const selectedCount = Object.values(selection).filter(Boolean).length
    expect(breakdown.lines.length).toBe(selectedCount)
  })

  it('the MVP preset stays a small flat infra bill with no payment lines', () => {
    const selection = selectionForPreset(catalog, mvpPreset)
    const { breakdown } = estimate(catalog, mvpPreset.profile, selection, NO_OVERRIDES, {
      mode: 'markup',
      pct: 0,
    })
    expect(breakdown.costMonthly).toBeGreaterThan(50)
    expect(breakdown.costMonthly).toBeLessThan(300)
    expect(breakdown.lines.find((l) => l.resource.key === 'card_fees')?.monthlyUSD ?? 0).toBe(0)
    expect(selection.systempay_sub).toBeFalsy()
  })

  it('exclusive groups contribute exactly one line each', () => {
    const selection = selectionForPreset(catalog, DEFAULT_PRESET)
    for (const group of catalog.groups.filter((g) => g.mode === 'exclusive')) {
      const on = catalog.resources.filter((r) => r.group === group.key && selection[r.key])
      expect(on.length).toBe(1)
    }
  })

  it('managed stack selects Vercel + Neon + UploadThing + self-hosted KYC (not Clerk/VPS egress)', () => {
    const selection = buildManagedSelection(catalog, {
      ci: true,
      domains: true,
      payments: false,
      supportCostToServe: false,
      securityKeys: true,
      siteHardware: true,
      identityVerification: true,
    })
    expect(selection.vercel_pro).toBe(true)
    expect(selection.neon_launch).toBe(true)
    expect(selection.uploadthing).toBe(true)
    expect(selection.upstash).toBe(true)
    expect(selection.kyc_selfhosted).toBe(true)
    expect(selection.baas_none).toBe(true)
    expect(selection.security_key_fleet).toBe(true)
    expect(selection.site_tablet_kit).toBe(true)
    expect(selection.kyc_sumsub).toBeFalsy()
    expect(selection.vps_medium).toBeFalsy()
    expect(selection.egress).toBeFalsy()
  })

  it('models the security-key rollout as two FIDO2 keys amortized per staff user', () => {
    const selection = selectionForPreset(catalog, regulatedPreset)
    const { breakdown } = estimate(catalog, regulatedProfile, selection, NO_OVERRIDES, {
      mode: 'markup',
      pct: 0,
    })
    const keys = breakdown.lines.find((l) => l.resource.key === 'security_key_fleet')
    expect(keys?.quantity).toBe(regulatedProfile.staffUsers)
    expect(keys?.monthlyUSD ?? 0).toBeCloseTo(regulatedProfile.staffUsers * 1.74, 6)
  })

  it('presets without site hardware bill no tablet or security-key lines', () => {
    const selection = selectionForPreset(catalog, DEFAULT_PRESET)
    expect(selection.security_key_fleet).toBeFalsy()
    expect(selection.site_tablet_kit).toBeFalsy()
  })

  it('models two leased tablets plus a customer-facing arm per site', () => {
    const selection = selectionForPreset(catalog, regulatedPreset)
    const { breakdown } = estimate(catalog, regulatedProfile, selection, NO_OVERRIDES, {
      mode: 'markup',
      pct: 0,
    })
    const kit = breakdown.lines.find((l) => l.resource.key === 'site_tablet_kit')
    expect(kit?.quantity).toBe(regulatedProfile.siteCount)
    expect(kit?.monthlyUSD ?? 0).toBeCloseTo(regulatedProfile.siteCount * 40, 6)
  })

  it('the card fee is the dominant payment line for a high-GMV profile', () => {
    const selection = selectionForPreset(catalog, regulatedPreset)
    const highGmv: Profile = { ...regulatedProfile, gmv: 1000000 }
    const { breakdown } = computeBreakdownWrap(highGmv, selection)
    const card = breakdown.lines.find((l) => l.resource.key === 'card_fees')
    const sub = breakdown.lines.find((l) => l.resource.key === 'systempay_sub')
    expect(card).toBeTruthy()
    expect(card?.monthlyUSD ?? 0).toBeGreaterThan(sub?.monthlyUSD ?? 0)
  })

  it('cost is dominated by the percentage card fee, not the per-transaction fee', () => {
    const selection = selectionForPreset(catalog, regulatedPreset)
    const { breakdown } = estimate(catalog, regulatedProfile, selection, NO_OVERRIDES, {
      mode: 'markup',
      pct: 0,
    })
    const card = breakdown.lines.find((l) => l.resource.key === 'card_fees')
    const txn = breakdown.lines.find((l) => l.resource.key === 'systempay_txn')
    // 1.4% of the preset's 600,000 card GMV
    expect(card?.monthlyUSD ?? 0).toBeCloseTo(8400, 0)
    expect(txn?.monthlyUSD ?? 0).toBeLessThan(500)
    expect(card?.monthlyUSD ?? 0).toBeGreaterThan(breakdown.costMonthly / 2)
  })

  it('splits card fees into pass-through cost and prices only the platform at markup', () => {
    const selection = selectionForPreset(catalog, regulatedPreset)
    const { breakdown, pricing } = estimate(catalog, regulatedProfile, selection, NO_OVERRIDES, {
      mode: 'markup',
      pct: 40,
    })
    expect(breakdown.passThroughMonthly).toBeCloseTo(8400, 6)
    expect(breakdown.marginableMonthly + breakdown.passThroughMonthly).toBeCloseTo(breakdown.costMonthly, 6)
    expect(pricing.marginableCostMonthly).toBeCloseTo(breakdown.marginableMonthly, 6)
    expect(pricing.passThroughMonthly).toBeCloseTo(breakdown.passThroughMonthly, 6)
    expect(pricing.platformPriceMonthly).toBeCloseTo(breakdown.marginableMonthly * 1.4, 6)
    expect(pricing.priceMonthly).toBeCloseTo(pricing.platformPriceMonthly + 8400, 6)
    expect(pricing.profitMonthly).toBeCloseTo(breakdown.marginableMonthly * 0.4, 6)
  })

  it('marks the card fee as an evidenced pass-through range', () => {
    const card = catalog.resources.find((resource) => resource.key === 'card_fees')
    expect(card?.passThrough).toBe(true)
    expect(card?.unitPriceRangeUSD).toEqual({ min: 1, max: 1.6 })
  })

  it('selects a complete AI token pair only on presets that enable the assist', () => {
    const ecommerce = preset('E-commerce / Marketplace')

    const growthSelection = selectionForPreset(catalog, DEFAULT_PRESET)
    expect(growthSelection.openai_mini_in).toBe(true)
    expect(growthSelection.openai_mini_out).toBe(true)
    expect(growthSelection.vercel_shop).toBe(false)
    expect(growthSelection.pennylane_sandbox).toBeFalsy()
    const growthEstimate = estimate(catalog, growthProfile, growthSelection, NO_OVERRIDES, {
      mode: 'markup',
      pct: 0,
    })
    expect(growthEstimate.breakdown.byLayer.ai).toBeCloseTo(15 * 0.75 + 3 * 4.5, 6)

    const ecommerceSelection = selectionForPreset(catalog, ecommerce)
    expect(ecommerceSelection.openai_mini_in).toBe(false)
    expect(ecommerceSelection.openai_mini_out).toBe(false)
    expect(ecommerceSelection.vercel_shop).toBe(true)
  })

  it('shop rides the shared Vercel Pro seat at $0 (no per-project seat) and Pennylane sandbox is free', () => {
    const baseOpts = {
      payments: false,
      supportCostToServe: false,
      ci: false,
      domains: false,
      securityKeys: false,
      siteHardware: false,
      identityVerification: false,
    }
    const baseSelection = buildManagedSelection(catalog, baseOpts)
    const shopSelection = buildManagedSelection(catalog, { ...baseOpts, storefront: true })
    const pennylaneSelection = buildManagedSelection(catalog, { ...baseOpts, accountingSync: true })

    expect(baseSelection.vercel_shop).toBeFalsy()
    expect(shopSelection.vercel_shop).toBe(true)
    expect(pennylaneSelection.pennylane_sandbox).toBe(true)

    const base = estimate(catalog, growthProfile, baseSelection, NO_OVERRIDES, { mode: 'markup', pct: 0 })
    const withShop = estimate(catalog, growthProfile, shopSelection, NO_OVERRIDES, { mode: 'markup', pct: 0 })
    const withPennylane = estimate(catalog, growthProfile, pennylaneSelection, NO_OVERRIDES, {
      mode: 'markup',
      pct: 0,
    })

    // One $20 Vercel seat already covers every project — a second project adds $0.
    expect(withShop.breakdown.costMonthly - base.breakdown.costMonthly).toBeCloseTo(0, 6)
    expect(withPennylane.breakdown.costMonthly).toBeCloseTo(base.breakdown.costMonthly, 6)
  })

  it('only one Vercel Pro seat is billed even with every app project selected', () => {
    const selection = buildManagedSelection(catalog, { customerPortal: true, storefront: true })
    const vercelFlatLines = catalog.resources.filter(
      (r) => r.provider === 'Vercel' && r.rule.type === 'flat' && selection[r.key],
    )
    const paidSeats = vercelFlatLines.filter((r) => lineCost(r, growthProfile, NO_OVERRIDES) > 0)
    expect(paidSeats.map((r) => r.key)).toEqual(['vercel_pro'])
  })

  it('selecting Supabase clears the Neon/Upstash/UploadThing pieces it bundles (no double-count)', () => {
    const base = selectionForPreset(catalog, DEFAULT_PRESET)
    expect(base.neon_launch).toBe(true)
    expect(base.upstash).toBe(true)
    const withSupabase = setExclusive(catalog, base, 'supabase_pro')
    expect(withSupabase.supabase_pro).toBe(true)
    expect(withSupabase.neon_launch).toBe(false)
    expect(withSupabase.neon_storage).toBe(false)
    expect(withSupabase.upstash).toBe(false)
    expect(withSupabase.uploadthing).toBe(false)
  })

  it('models the current UploadThing Usage-Based plan and overage threshold', () => {
    const base = catalog.resources.find((r) => r.key === 'uploadthing')
    const overage = catalog.resources.find((r) => r.key === 'uploadthing_overage')
    if (!(base && overage)) throw new Error('Missing UploadThing resources')

    expect(base.name).toBe('UploadThing (Usage Based)')
    expect(lineCost(base, growthProfile, NO_OVERRIDES)).toBe(25)

    const at250 = lineCost(overage, { ...growthProfile, storageGB: 250 }, NO_OVERRIDES)
    const at300 = lineCost(overage, { ...growthProfile, storageGB: 300 }, NO_OVERRIDES)
    expect(at250).toBe(0)
    expect(at300).toBeCloseTo((300 - 250) * 0.08, 6)
  })

  it('identityVerification false selects kyc_none instead of the self-hosted KYC API', () => {
    const withKyc = buildManagedSelection(catalog, {
      identityVerification: true,
      payments: false,
      supportCostToServe: false,
    })
    const withoutKyc = buildManagedSelection(catalog, {
      identityVerification: false,
      payments: false,
      supportCostToServe: false,
    })
    expect(withKyc.kyc_selfhosted).toBe(true)
    expect(withKyc.kyc_none).toBeFalsy()
    expect(withoutKyc.kyc_none).toBe(true)
    expect(withoutKyc.kyc_selfhosted).toBeFalsy()
  })
})

function computeBreakdownWrap(p: Profile, selection: Record<string, boolean>) {
  return { breakdown: computeBreakdown(catalog, p, selection, NO_OVERRIDES) }
}
