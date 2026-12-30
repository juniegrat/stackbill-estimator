import { describe, expect, it } from 'vitest'
import { catalog } from './catalog'
import { DEFAULT_PRESET, PRESETS, selectionForPreset } from './presets'
import { decodeShare, encodeShare, MAX_SHARE_TOKEN_LENGTH } from './share'
import {
  coercePersistedScenario,
  MAX_MARGIN_PCT,
  MAX_MARKUP_PCT,
  MAX_STATE_NUMBER,
  normalizeNonnegative,
  normalizePriceOverride,
  normalizePricingPct,
  pricingSchema,
  scenarioStateSchema,
} from './state-schema'
import type { EstimatorState, ScenarioState } from './types'

function scenarioForPreset(index = 0): ScenarioState {
  const preset = PRESETS[index] ?? DEFAULT_PRESET
  return {
    presetName: preset.name,
    profile: preset.profile,
    selection: selectionForPreset(catalog, preset),
    priceOverrides: {},
    pricing: { mode: 'markup', pct: 40 },
  }
}

function rawShareToken(payload: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

describe('state normalization', () => {
  it('clamps direct numeric inputs to finite, nonnegative bounds', () => {
    expect(normalizeNonnegative(-10)).toBe(0)
    expect(normalizeNonnegative(Number.NaN)).toBe(0)
    expect(normalizeNonnegative(Number.POSITIVE_INFINITY)).toBe(0)
    expect(normalizeNonnegative(MAX_STATE_NUMBER + 1)).toBe(MAX_STATE_NUMBER)
    expect(normalizePriceOverride(-5)).toBe(0)
    expect(normalizePriceOverride(Number.POSITIVE_INFINITY)).toBeNull()
  })

  it('uses mode-specific pricing bounds', () => {
    expect(normalizePricingPct('markup', 250)).toBe(MAX_MARKUP_PCT)
    expect(normalizePricingPct('margin', 95)).toBe(MAX_MARGIN_PCT)
    expect(normalizePricingPct('margin', -5)).toBe(0)

    expect(pricingSchema.safeParse({ mode: 'markup', pct: MAX_MARKUP_PCT }).success).toBe(true)
    expect(pricingSchema.safeParse({ mode: 'margin', pct: MAX_MARGIN_PCT }).success).toBe(true)
    expect(pricingSchema.safeParse({ mode: 'markup', pct: MAX_MARKUP_PCT + 1 }).success).toBe(false)
    expect(pricingSchema.safeParse({ mode: 'margin', pct: MAX_MARGIN_PCT + 1 }).success).toBe(false)
    expect(pricingSchema.safeParse({ mode: 'markup', pct: Number.NaN }).success).toBe(false)
  })

  it('drops unknown record keys and replaces an explicitly imported override map', () => {
    const parsed = scenarioStateSchema.parse({
      profile: { staffUsers: 22, unknownDriver: 10 },
      selection: { vercel_pro: true, unknownResource: true },
      priceOverrides: { vercel_pro: 25, unknownResource: 99 },
    })

    expect(parsed.profile).toEqual({ staffUsers: 22 })
    expect(parsed.selection).toEqual({ vercel_pro: true })
    expect(parsed.priceOverrides).toEqual({ vercel_pro: 25 })

    const base = { ...scenarioForPreset(), priceOverrides: { vercel_pro: 20 } }
    const cleared = coercePersistedScenario(base, scenarioStateSchema.parse({ priceOverrides: {} }))
    expect(cleared.priceOverrides).toEqual({})
  })
})

describe('share state validation', () => {
  it('round-trips bounded A/B state', () => {
    const a: EstimatorState = { ...scenarioForPreset(), displayCurrency: 'EUR' }
    const b = scenarioForPreset(1)
    const decoded = decodeShare(encodeShare({ a, b, mode: 'ab' }))

    expect(decoded?.mode).toBe('ab')
    expect(decoded?.a.profile?.staffUsers).toBe(a.profile.staffUsers)
    expect(decoded?.a.displayCurrency).toBe('EUR')
    expect(decoded?.b?.presetName).toBe(b.presetName)
  })

  it('filters unknown driver, selection, and override keys', () => {
    const decoded = decodeShare(
      rawShareToken({
        a: {
          n: 'Custom',
          p: { staffUsers: 4, unknownDriver: 99 },
          on: ['vercel_pro', 'unknownResource'],
          o: { vercel_pro: 30, unknownResource: 50 },
          m: 'markup',
          c: 40,
          d: 'USD',
        },
      }),
    )

    expect(decoded).not.toBeNull()
    expect(decoded?.a.profile?.staffUsers).toBe(4)
    expect((decoded?.a.profile as Record<string, number>).unknownDriver).toBeUndefined()
    expect(decoded?.a.selection?.vercel_pro).toBe(true)
    expect(decoded?.a.selection?.unknownResource).toBeUndefined()
    expect(decoded?.a.priceOverrides).toEqual({ vercel_pro: 30 })
  })

  it('rejects negative, invalid-margin, and oversized tokens', () => {
    expect(decodeShare(rawShareToken({ a: { p: { staffUsers: -1 } } }))).toBeNull()
    expect(decodeShare(rawShareToken({ a: { m: 'margin', c: MAX_MARGIN_PCT + 1 } }))).toBeNull()
    expect(decodeShare('a'.repeat(MAX_SHARE_TOKEN_LENGTH + 1))).toBeNull()
  })
})
