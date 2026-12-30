/** Encode/decode the estimator into a compact, URL-safe token so an estimate can
 *  be shared as a link. Holds scenario A (with currency) plus, in A/B mode,
 *  scenario B and the mode flag. Selection is stored as the list of ON resource
 *  keys; the profile as raw driver values — both rebuilt against the live catalog
 *  on decode (new catalog keys default to off / zero).
 */
import { z } from 'zod'
import { catalog } from './catalog'
import { ZERO } from './presets'
import {
  MAX_MARGIN_PCT,
  MAX_MARKUP_PCT,
  presetNameSchema,
  priceOverridesSchema,
  profilePatchSchema,
} from './state-schema'
import type { EstimatorState, Profile, ScenarioState } from './types'

export const MAX_SHARE_TOKEN_LENGTH = 16_384

const MAX_COMPACT_ENTRIES = 512
const knownResourceKeys = new Set(catalog.resources.map((resource) => resource.key))
const compactResourceKey = z.string().min(1).max(160)
const compactPct = z.number().finite().nonnegative().max(MAX_MARKUP_PCT)

function b64urlEncode(input: string): string {
  const bytes = new TextEncoder().encode(input)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function b64urlDecode(token: string): string {
  const bin = atob(token.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

const scenarioCompactShape = {
  n: z.string().optional(), // presetName
  p: profilePatchSchema.optional(), // profile
  on: z
    .array(compactResourceKey)
    .max(MAX_COMPACT_ENTRIES)
    .transform((keys) => [...new Set(keys.filter((key) => knownResourceKeys.has(key)))])
    .optional(), // selected resource keys
  o: priceOverridesSchema.optional(), // price overrides
  m: z.enum(['markup', 'margin']).optional(), // pricing mode
  c: compactPct.optional(), // pricing pct
}

function validateCompactPricing(value: { m?: 'markup' | 'margin'; c?: number }, ctx: z.RefinementCtx) {
  if (value.m === 'margin' && value.c != null && value.c > MAX_MARGIN_PCT) {
    ctx.addIssue({ code: 'custom', path: ['c'], message: `Margin must be at most ${MAX_MARGIN_PCT}%` })
  }
}

const scenarioCompact = z
  .object({ ...scenarioCompactShape, n: presetNameSchema.optional() })
  .strict()
  .superRefine(validateCompactPricing)
type ScenarioCompact = z.infer<typeof scenarioCompact>

const shareSchema = z
  .object({
    a: z
      .object({ ...scenarioCompactShape, n: presetNameSchema.optional(), d: z.enum(['USD', 'EUR']).optional() })
      .strict()
      .superRefine(validateCompactPricing)
      .optional(),
    b: scenarioCompact.optional(),
    x: z.literal(1).optional(), // A/B mode flag
  })
  .strict()

function packScenario(s: ScenarioState): ScenarioCompact {
  return {
    n: s.presetName,
    p: s.profile,
    on: catalog.resources.filter((r) => s.selection[r.key]).map((r) => r.key),
    o: s.priceOverrides,
    m: s.pricing.mode,
    c: s.pricing.pct,
  }
}

function unpackScenario(c: ScenarioCompact): Partial<ScenarioState> {
  const out: Partial<ScenarioState> = {}
  if (c.n) out.presetName = c.n
  if (c.p) out.profile = { ...ZERO, ...(c.p as Partial<Profile>) }
  if (c.on) {
    const onSet = new Set(c.on)
    const selection: Record<string, boolean> = {}
    for (const r of catalog.resources) selection[r.key] = onSet.has(r.key)
    out.selection = selection
  }
  if (c.o) out.priceOverrides = c.o
  if (c.m || c.c != null) out.pricing = { mode: c.m ?? 'markup', pct: c.c ?? 40 }
  return out
}

export interface ShareData {
  a: EstimatorState
  b?: ScenarioState
  mode: 'single' | 'ab'
}

export interface DecodedShare {
  a: Partial<EstimatorState>
  b?: Partial<ScenarioState>
  mode: 'single' | 'ab'
}

export function encodeShare({ a, b, mode }: ShareData): string {
  const payload = {
    a: { ...packScenario(a), d: a.displayCurrency },
    b: mode === 'ab' && b ? packScenario(b) : undefined,
    x: mode === 'ab' ? (1 as const) : undefined,
  }
  return b64urlEncode(JSON.stringify(payload))
}

export function decodeShare(token: string): DecodedShare | null {
  if (token.length === 0 || token.length > MAX_SHARE_TOKEN_LENGTH || !/^[A-Za-z0-9_-]+$/.test(token)) return null
  try {
    const raw = JSON.parse(b64urlDecode(token))
    // Backward-compat: an older token was a bare scenario compact (no a/b wrapper).
    const obj = raw && typeof raw === 'object' && 'a' in raw ? raw : { a: raw }
    const parsed = shareSchema.safeParse(obj)
    if (!parsed.success) return null
    const { a, b, x } = parsed.data
    const aOut: Partial<EstimatorState> = a ? { ...unpackScenario(a) } : {}
    if (a?.d) aOut.displayCurrency = a.d
    return { a: aOut, b: b ? unpackScenario(b) : undefined, mode: x ? 'ab' : 'single' }
  } catch {
    return null
  }
}
