/** Data model for the cost engine.
 *
 *  The whole tool is driven by a `Catalog` (a list of priceable `Resource`s)
 *  and a `Profile` (the usage numbers for one deployment). The engine is a
 *  pure function of (catalog, profile, selection, pricing) — no app coupling —
 *  so a second product is just a different catalog + presets.
 */

export type Layer = 'infra' | 'saas' | 'seat' | 'ai'

export const LAYERS: Layer[] = ['infra', 'saas', 'seat', 'ai']

export const LAYER_META: Record<Layer, { label: string; cssVar: string }> = {
  infra: { label: 'Infrastructure', cssVar: 'var(--layer-infra)' },
  saas: { label: 'Third-party SaaS', cssVar: 'var(--layer-saas)' },
  seat: { label: 'Per-seat / licensing', cssVar: 'var(--layer-seat)' },
  ai: { label: 'AI / LLM', cssVar: 'var(--layer-ai)' },
}

/** The usage inputs a deployment is described by. Every `Resource` scales off
 *  exactly one of these (or `flat`). Values are per-month unless noted. */
export type DriverKey =
  | 'flat'
  | 'staffUsers'
  | 'siteCount'
  | 'portalUsers'
  | 'transactions'
  | 'gmv' // card-paid gross transaction value / month (display currency)
  | 'kycChecks'
  | 'storageGB'
  | 'dbGB'
  | 'egressGB'
  | 'emails'
  | 'smsCount' // transactional SMS / month (Brevo)
  | 'ocrPages' // document OCR pages / month (AWS Textract)
  | 'shipments' // parcel shipments / month (DHL Express — MyDHL)
  | 'mapLoads' // map loads + geocoding calls / month (Google Maps)
  | 'amlScreenings' // YouScan AML / sanctions checks / month
  | 'enrichmentLookups' // INSEE / Societe.com company lookups / month
  | 'signatures' // Universign e-signatures / month
  | 'aiTokensIn' // millions of input tokens / month
  | 'aiTokensOut' // millions of output tokens / month

export interface Driver {
  key: DriverKey
  label: string
  unit: string
  hint?: string
  section: 'usage' | 'data' | 'payments' | 'ai'
  step?: number
  max?: number // for the slider; values can exceed via the number field
}

export type Rule =
  | { type: 'flat' }
  | { type: 'perUnit'; includedUnits?: number; blockSize?: number }
  | { type: 'percent' } // unitPriceUSD is read as a percentage of the driver value

export interface Resource {
  key: string
  name: string
  provider: string
  layer: Layer
  group: string
  driver: DriverKey
  unit: string
  unitPriceUSD: number
  rule: Rule
  /** Optional evidenced low/high unit-price bounds used for planning ranges. */
  unitPriceRangeUSD?: { min: number; max: number }
  /** Costs re-invoiced at cost and excluded from platform markup/margin. */
  passThrough?: boolean
  /** Resource keys that provide overlapping capability and must not be billed
   *  alongside this one (e.g. Supabase bundles its own DB/cache). Selecting this
   *  resource clears any conflicting keys, in either direction. */
  excludes?: string[]
  nativeCurrency?: 'USD' | 'EUR'
  confidence: 'high' | 'medium' | 'low'
  defaultOn?: boolean
  sourceUrl?: string
  /** ISO date (YYYY-MM-DD) the price was last checked against the provider. */
  verifiedDate?: string
  notes?: string
}

export interface ResourceGroup {
  key: string
  label: string
  layer: Layer
  /** exclusive = pick one option (radio); optional = independent toggles. */
  mode: 'exclusive' | 'optional'
  hint?: string
}

export interface Catalog {
  fxUsdToEur: number
  drivers: Driver[]
  groups: ResourceGroup[]
  resources: Resource[]
}

export type Profile = Record<DriverKey, number>
export type Selection = Record<string, boolean>
export type PriceOverrides = Record<string, number>

export interface CostLine {
  resource: Resource
  quantity: number
  monthlyUSD: number
}

export interface Breakdown {
  lines: CostLine[]
  byLayer: Record<Layer, number>
  marginableMonthly: number
  passThroughMonthly: number
  costMonthly: number
  costAnnual: number
}

export type MarginMode = 'markup' | 'margin'

export interface PricingInput {
  mode: MarginMode
  pct: number
}

export interface Pricing extends PricingInput {
  marginableCostMonthly: number
  passThroughMonthly: number
  platformPriceMonthly: number
  platformPriceAnnual: number
  priceMonthly: number
  priceAnnual: number
  profitMonthly: number
  pricePerStaffUser: number
}

/** One editable deployment scenario (no view-level settings like currency). The
 *  A/B compare mode holds two of these independently. */
export interface ScenarioState {
  presetName: string
  profile: Profile
  selection: Selection
  priceOverrides: PriceOverrides
  pricing: PricingInput
}

export interface EstimatorState extends ScenarioState {
  displayCurrency: 'USD' | 'EUR'
}
