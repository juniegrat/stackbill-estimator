/** State for the second ("B") scenario in A/B compare mode. Mirrors the core of
 *  useEstimator but without view-level concerns (currency, URL sync) — those stay
 *  global / page-owned. Persists to its own localStorage key and seeds from the
 *  second preset as a practical editable alternative.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { catalog } from './catalog'
import { estimate } from './engine'
import { CONTRAST_PRESET, PRESETS, selectionForPreset, setExclusive, toggleOptional } from './presets'
import {
  coercePersistedScenario,
  normalizeNonnegative,
  normalizePriceOverride,
  normalizePricingPct,
  scenarioStateSchema,
} from './state-schema'
import type { DriverKey, MarginMode, ScenarioState } from './types'

const STORAGE_KEY = 'stackbill-scenario-b'
const SEED = CONTRAST_PRESET
const RESOURCE_KEYS = new Set(catalog.resources.map((resource) => resource.key))

function seedState(): ScenarioState {
  return {
    presetName: SEED.name,
    profile: SEED.profile,
    selection: selectionForPreset(catalog, SEED),
    priceOverrides: {},
    pricing: { mode: 'markup', pct: 40 },
  }
}

export function useScenarioB(initial?: Partial<ScenarioState>) {
  const initialImport = useRef(initial ? scenarioStateSchema.safeParse(initial) : null)
  const [state, setState] = useState<ScenarioState>(() => {
    const parsed = initialImport.current
    return parsed?.success ? coercePersistedScenario(seedState(), parsed.data) : seedState()
  })
  const fromUrl = useRef(initialImport.current?.success === true)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    if (!fromUrl.current) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (raw) {
          const parsed = scenarioStateSchema.safeParse(JSON.parse(raw))
          if (parsed.success) setState((s) => coercePersistedScenario(s, parsed.data))
        }
      } catch {
        /* ignore */
      }
    }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* ignore */
    }
  }, [state, hydrated])

  const est = useMemo(
    () => estimate(catalog, state.profile, state.selection, state.priceOverrides, state.pricing),
    [state.profile, state.selection, state.priceOverrides, state.pricing],
  )

  const actions = useMemo(
    () => ({
      setProfileValue(key: DriverKey, value: number) {
        setState((s) => ({
          ...s,
          presetName: 'Custom',
          profile: { ...s.profile, [key]: normalizeNonnegative(value) },
        }))
      },
      applyPreset(name: string) {
        const preset = PRESETS.find((p) => p.name === name)
        if (preset)
          setState((s) => ({
            ...s,
            presetName: preset.name,
            profile: preset.profile,
            selection: selectionForPreset(catalog, preset),
            priceOverrides: {},
          }))
      },
      selectExclusive(resourceKey: string) {
        if (!RESOURCE_KEYS.has(resourceKey)) return
        setState((s) => ({ ...s, presetName: 'Custom', selection: setExclusive(catalog, s.selection, resourceKey) }))
      },
      toggle(resourceKey: string) {
        if (!RESOURCE_KEYS.has(resourceKey)) return
        setState((s) => ({ ...s, presetName: 'Custom', selection: toggleOptional(catalog, s.selection, resourceKey) }))
      },
      setOverride(resourceKey: string, value: number | null) {
        if (!RESOURCE_KEYS.has(resourceKey)) return
        setState((s) => {
          const next = { ...s.priceOverrides }
          const normalized = normalizePriceOverride(value)
          if (normalized == null) delete next[resourceKey]
          else next[resourceKey] = normalized
          return { ...s, priceOverrides: next }
        })
      },
      setMargin(patch: Partial<{ mode: MarginMode; pct: number }>) {
        setState((s) => {
          const mode = patch.mode ?? s.pricing.mode
          const pct = normalizePricingPct(mode, patch.pct ?? s.pricing.pct)
          return { ...s, pricing: { mode, pct } }
        })
      },
      copyFrom(other: ScenarioState) {
        const parsed = scenarioStateSchema.safeParse(other)
        if (!parsed.success) return
        setState((s) => coercePersistedScenario(s, parsed.data))
      },
      /** Safely merge persisted/shared state discovered after the app has mounted. */
      importState(value: unknown) {
        const parsed = scenarioStateSchema.safeParse(value)
        if (!parsed.success) return false
        fromUrl.current = true
        setState((s) => coercePersistedScenario(s, parsed.data))
        return true
      },
      reset() {
        setState(seedState())
      },
    }),
    [],
  )

  return { state, est, ...actions }
}
