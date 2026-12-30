import { useEffect, useMemo, useRef, useState } from 'react'
import { catalog } from './catalog'
import { estimate } from './engine'
import { DEFAULT_PRESET, PRESETS, selectionForPreset, setExclusive, toggleOptional } from './presets'
import {
  coercePersisted,
  coercePersistedScenario,
  estimatorStateSchema,
  normalizeNonnegative,
  normalizePriceOverride,
  normalizePricingPct,
  scenarioStateSchema,
} from './state-schema'
import type { DriverKey, EstimatorState, MarginMode, ScenarioState } from './types'

const STORAGE_KEY = 'stackbill-scenario-a'
const RESOURCE_KEYS = new Set(catalog.resources.map((resource) => resource.key))

const initialState: EstimatorState = {
  presetName: DEFAULT_PRESET.name,
  profile: DEFAULT_PRESET.profile,
  selection: selectionForPreset(catalog, DEFAULT_PRESET),
  priceOverrides: {},
  pricing: { mode: 'markup', pct: 40 },
  displayCurrency: 'EUR',
}

export function useEstimator(initial?: Partial<EstimatorState>) {
  const initialImport = useRef(initial ? estimatorStateSchema.safeParse(initial) : null)
  const [state, setState] = useState<EstimatorState>(() => {
    const parsed = initialImport.current
    return parsed?.success ? coercePersisted(initialState, parsed.data) : initialState
  })
  const [hydrated, setHydrated] = useState(false)
  // A shared link (URL state) wins — don't clobber it with localStorage.
  const fromUrl = useRef(initialImport.current?.success === true)

  // Load persisted state after mount (avoids SSR/CSR hydration mismatch).
  useEffect(() => {
    if (!fromUrl.current) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (raw) {
          const parsed = estimatorStateSchema.safeParse(JSON.parse(raw))
          if (parsed.success) setState((s) => coercePersisted(s, parsed.data))
        }
      } catch {
        /* ignore corrupt storage */
      }
    }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* ignore quota errors */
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
        setState((s) => ({
          ...s,
          presetName: 'Custom',
          selection: setExclusive(catalog, s.selection, resourceKey),
        }))
      },
      toggle(resourceKey: string) {
        if (!RESOURCE_KEYS.has(resourceKey)) return
        setState((s) => ({
          ...s,
          presetName: 'Custom',
          selection: toggleOptional(catalog, s.selection, resourceKey),
        }))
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
      setDisplayCurrency(currency: 'USD' | 'EUR') {
        setState((s) => ({ ...s, displayCurrency: currency }))
      },
      /** Replace this scenario from another (keeps the display currency). */
      copyFrom(other: ScenarioState) {
        const parsed = scenarioStateSchema.safeParse(other)
        if (!parsed.success) return
        setState((s) => coercePersistedScenario(s, parsed.data))
      },
      /** Safely merge persisted/shared state discovered after the app has mounted. */
      importState(value: unknown) {
        const parsed = estimatorStateSchema.safeParse(value)
        if (!parsed.success) return false
        fromUrl.current = true
        setState((s) => coercePersisted(s, parsed.data))
        return true
      },
      reset() {
        setState({
          ...initialState,
          selection: selectionForPreset(catalog, DEFAULT_PRESET),
        })
      },
    }),
    [],
  )

  return { state, hydrated, est, catalog, ...actions }
}
