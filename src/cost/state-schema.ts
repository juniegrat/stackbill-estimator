/** Runtime validation for persisted / shared estimator state.
 *
 *  localStorage and share-link payloads are untrusted (old shapes, hand-edited,
 *  corrupt). Every field is optional so a payload missing newer drivers still
 *  loads and merges over the in-memory defaults instead of throwing.
 */
import { z } from 'zod'
import { catalog } from './catalog'
import { ZERO } from './presets'
import type { EstimatorState, MarginMode, PricingInput, Profile, ScenarioState } from './types'

export const MAX_STATE_NUMBER = 1_000_000_000
export const MAX_MARKUP_PCT = 200
export const MAX_MARGIN_PCT = 90

const MAX_KEY_LENGTH = 160
const MAX_RECORD_ENTRIES = 512
const knownDriverKeys = new Set(Object.keys(ZERO))
const knownResourceKeys = new Set(catalog.resources.map((resource) => resource.key))
const recordKey = z.string().min(1).max(MAX_KEY_LENGTH)
const boundedNumber = z.number().finite().nonnegative().max(MAX_STATE_NUMBER)

function hasReasonableSize(record: Record<string, unknown>): boolean {
  return Object.keys(record).length <= MAX_RECORD_ENTRIES
}

function keepKnown<T>(record: Record<string, T>, known: ReadonlySet<string>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => known.has(key)))
}

const numberRecord = z
  .record(recordKey, boundedNumber)
  .refine(hasReasonableSize, { message: `State records may contain at most ${MAX_RECORD_ENTRIES} entries` })
const boolRecord = z
  .record(recordKey, z.boolean())
  .refine(hasReasonableSize, { message: `State records may contain at most ${MAX_RECORD_ENTRIES} entries` })

/** Known, bounded driver values. Unknown keys are dropped for forward/backward compatibility. */
export const profilePatchSchema = numberRecord.transform((record) => keepKnown(record, knownDriverKeys))

/** Known catalog selections. Unknown resource keys are ignored instead of entering persisted state. */
export const selectionPatchSchema = boolRecord.transform((record) => keepKnown(record, knownResourceKeys))

/** Known, bounded catalog price overrides. */
export const priceOverridesSchema = numberRecord.transform((record) => keepKnown(record, knownResourceKeys))

export const presetNameSchema = z.string().trim().min(1).max(MAX_KEY_LENGTH)

export const pricingSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('markup'), pct: boundedNumber.max(MAX_MARKUP_PCT) }),
  z.object({ mode: z.literal('margin'), pct: boundedNumber.max(MAX_MARGIN_PCT) }),
])

const scenarioObject = z.object({
  presetName: presetNameSchema,
  profile: profilePatchSchema,
  selection: selectionPatchSchema,
  priceOverrides: priceOverridesSchema,
  pricing: pricingSchema,
})

/** A single editable scenario (no currency) — used for the A/B "B" side. */
export const scenarioStateSchema = scenarioObject.partial()
export type PersistedScenario = z.infer<typeof scenarioStateSchema>

/** Full estimator state = scenario + view-level currency. */
export const estimatorStateSchema = scenarioObject.extend({ displayCurrency: z.enum(['USD', 'EUR']) }).partial()
export type PersistedState = z.infer<typeof estimatorStateSchema>

export function normalizeNonnegative(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(MAX_STATE_NUMBER, Math.max(0, value))
}

export function normalizePriceOverride(value: number | null): number | null {
  if (value == null || !Number.isFinite(value)) return null
  return normalizeNonnegative(value)
}

export function normalizePricingPct(mode: MarginMode, value: number): number {
  const max = mode === 'margin' ? MAX_MARGIN_PCT : MAX_MARKUP_PCT
  return Math.min(max, normalizeNonnegative(value))
}

export function normalizePricing(input: PricingInput): PricingInput {
  return { mode: input.mode, pct: normalizePricingPct(input.mode, input.pct) }
}

function sanitizeNumberRecord(
  record: Record<string, number>,
  allowed: Record<string, unknown>,
): Record<string, number> {
  const sanitized: Record<string, number> = {}
  for (const [key, value] of Object.entries(record)) {
    if (Object.hasOwn(allowed, key)) sanitized[key] = normalizeNonnegative(value)
  }
  return sanitized
}

function sanitizeBooleanRecord(
  record: Record<string, boolean>,
  allowed: Record<string, unknown>,
): Record<string, boolean> {
  const sanitized: Record<string, boolean> = {}
  for (const [key, value] of Object.entries(record)) {
    if (Object.hasOwn(allowed, key)) sanitized[key] = value
  }
  return sanitized
}

function mergeScenario<T extends ScenarioState>(base: T, p: PersistedScenario): T {
  const profilePatch = sanitizeNumberRecord(p.profile ?? {}, base.profile)
  const selectionPatch = sanitizeBooleanRecord(p.selection ?? {}, base.selection)
  const currentOverrides = sanitizeNumberRecord(base.priceOverrides, base.selection)
  const importedOverrides = p.priceOverrides ? sanitizeNumberRecord(p.priceOverrides, base.selection) : currentOverrides

  return {
    ...base,
    presetName: p.presetName ?? base.presetName,
    profile: { ...base.profile, ...profilePatch } as Profile,
    selection: { ...base.selection, ...selectionPatch },
    priceOverrides: importedOverrides,
    pricing: p.pricing ? normalizePricing(p.pricing) : normalizePricing(base.pricing),
  }
}

/** Merge a validated payload over a complete base scenario (no currency). */
export function coercePersistedScenario<T extends ScenarioState>(base: T, p: PersistedScenario): T {
  return mergeScenario(base, p)
}

/** Merge a validated payload over a complete base estimator state (incl. currency). */
export function coercePersisted(base: EstimatorState, p: PersistedState): EstimatorState {
  return { ...mergeScenario(base, p), displayCurrency: p.displayCurrency ?? base.displayCurrency }
}
