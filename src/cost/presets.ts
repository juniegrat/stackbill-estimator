import type { Catalog, DriverKey, Profile, Selection } from './types'

export const ZERO: Profile = {
  flat: 1,
  staffUsers: 0,
  siteCount: 0,
  portalUsers: 0,
  transactions: 0,
  gmv: 0,
  kycChecks: 0,
  storageGB: 0,
  dbGB: 0,
  egressGB: 0,
  emails: 0,
  smsCount: 0,
  ocrPages: 0,
  shipments: 0,
  mapLoads: 0,
  amlScreenings: 0,
  enrichmentLookups: 0,
  signatures: 0,
  aiTokensIn: 0,
  aiTokensOut: 0,
}

function profile(values: Partial<Record<DriverKey, number>>): Profile {
  return { ...ZERO, ...values }
}

export type StackKind = 'managed' | 'self_hosted'

/** Optional modules layered on top of the managed-platform baseline. Each maps to
 *  a set of catalog resources, so a preset describes a product shape rather than
 *  a hand-picked list of line items. */
export interface ModuleOptions {
  /** Customer-facing portal on its own hosting project (BFF for web + mobile) */
  customerPortal?: boolean
  /** Native mobile app builds / OTA updates */
  mobileApp?: boolean
  /** Market data, AML screening, session replay, e-signature, company enrichment */
  complianceIntegrations?: boolean
  /** CI minutes beyond the org allowance */
  ci?: boolean
  /** Production + staging domains and DNS */
  domains?: boolean
  /** Payment gateway subscription, per-transaction fee, and acquirer card fees */
  payments?: boolean
  /** Internal cost-to-serve: support seats and portal support load */
  supportCostToServe?: boolean
  /** Hardware step-up auth (2 FIDO2 keys per staff user, amortized) */
  securityKeys?: boolean
  /** Leased tablets + customer-facing mounting hardware per physical site */
  siteHardware?: boolean
  /** Public retail storefront on its own hosting project */
  storefront?: boolean
  /** Supervised in-branch kiosk hosting */
  kioskHosting?: boolean
  /** Self-hosted identity-verification API — off selects kyc_none */
  identityVerification?: boolean
  /** Accounting-platform sync */
  accountingSync?: boolean
  /** LLM assist (input + output token pricing) */
  aiAssist?: boolean
}

export interface Preset {
  name: string
  description: string
  profile: Profile
  /** Which infra/SaaS stack to select when this preset is applied. */
  stack: StackKind
  /** Module toggles when stack === 'managed'. */
  modules?: ModuleOptions
}

/** Managed-platform stack: serverless hosting, managed Postgres/Redis, managed
 *  file storage, plus whichever modules the preset turns on. */
export function buildManagedSelection(catalog: Catalog, options: ModuleOptions = {}): Selection {
  const {
    customerPortal = false,
    mobileApp = false,
    complianceIntegrations = false,
    ci = false,
    domains = false,
    payments = true,
    supportCostToServe = true,
    securityKeys = false,
    siteHardware = false,
    storefront = false,
    kioskHosting = false,
    identityVerification = false,
    accountingSync = false,
    aiAssist = false,
  } = options

  const on = new Set([
    'vercel_pro',
    'vercel_apps',
    'neon_launch',
    'neon_storage',
    'upstash',
    'uploadthing',
    'uploadthing_overage',
    'baas_none',
    'resend_pro',
    'brevo_sms',
    'brevo_relay',
    'textract',
    'gmaps',
    'observability',
    'backups',
    'posthog',
    'convex',
  ])

  if (identityVerification) on.add('kyc_selfhosted')
  else on.add('kyc_none')

  if (payments) {
    on.add('systempay_sub')
    on.add('systempay_txn')
    on.add('card_fees')
  }
  if (supportCostToServe) {
    on.add('support_seat')
    on.add('portal_support')
  }
  if (securityKeys) on.add('security_key_fleet')
  if (siteHardware) on.add('site_tablet_kit')
  if (aiAssist) {
    on.add('openai_mini_in')
    on.add('openai_mini_out')
  }

  if (customerPortal) on.add('vercel_portal')
  if (storefront) on.add('vercel_shop')
  if (kioskHosting) on.add('kiosk_host')
  if (accountingSync) on.add('pennylane_sandbox')
  if (mobileApp) on.add('expo_eas')
  if (ci) on.add('github_ci')
  if (domains) on.add('domain_dns')
  if (complianceIntegrations) {
    on.add('xignite')
    on.add('youscan')
    on.add('hotjar')
    on.add('universign')
    on.add('insee_enrichment')
  }

  const selection: Selection = {}
  for (const r of catalog.resources) selection[r.key] = on.has(r.key)
  return selection
}

/** Self-hosted comparison stack — the "run it yourself on a VPS" baseline. */
export function buildSelfHostedSelection(catalog: Catalog): Selection {
  const on = new Set([
    'vps_medium',
    'pg_self',
    'redis_self',
    'r2',
    'baas_none',
    'resend_pro',
    'kyc_none',
    'observability',
    'backups',
    'support_seat',
  ])
  const selection: Selection = {}
  for (const r of catalog.resources) selection[r.key] = on.has(r.key)
  return selection
}

export function buildSelectionForStack(catalog: Catalog, stack: StackKind, modules?: ModuleOptions): Selection {
  return stack === 'managed' ? buildManagedSelection(catalog, modules ?? {}) : buildSelfHostedSelection(catalog)
}

export const PRESETS: Preset[] = [
  {
    name: 'SaaS MVP',
    description:
      'Solo or small team shipping a first product — hosting, managed Postgres, transactional email. No payments, no AI.',
    stack: 'managed',
    modules: {
      ci: true,
      domains: true,
      payments: false,
      supportCostToServe: false,
    },
    profile: profile({
      staffUsers: 5,
      siteCount: 0,
      portalUsers: 0,
      storageGB: 20,
      dbGB: 5,
      egressGB: 50,
      emails: 2000,
    }),
  },
  {
    name: 'B2B SaaS — Growth',
    description:
      'Staff app plus a customer portal, card billing, observability, and a light LLM assist. The common shape once a product has paying accounts.',
    stack: 'managed',
    modules: {
      customerPortal: true,
      ci: true,
      domains: true,
      payments: true,
      supportCostToServe: true,
      aiAssist: true,
    },
    profile: profile({
      staffUsers: 25,
      siteCount: 1,
      portalUsers: 800,
      // Monthly subscription charges, not one-off orders
      transactions: 1200,
      // Card-paid volume behind those charges (~€100 average)
      gmv: 120000,
      storageGB: 150,
      dbGB: 25,
      egressGB: 200,
      emails: 25000,
      // OTP + billing alerts
      smsCount: 2000,
      signatures: 40,
      aiTokensIn: 15,
      aiTokensOut: 3,
    }),
  },
  {
    name: 'E-commerce / Marketplace',
    description:
      'Storefront plus mobile, card volume as the dominant cost, with fulfilment, media storage, and map/geocoding load.',
    stack: 'managed',
    modules: {
      customerPortal: true,
      storefront: true,
      mobileApp: true,
      ci: true,
      domains: true,
      payments: true,
      supportCostToServe: true,
    },
    profile: profile({
      staffUsers: 12,
      siteCount: 2,
      portalUsers: 5000,
      transactions: 6000,
      // ~€150 average order value
      gmv: 900000,
      // Product media dominates
      storageGB: 500,
      dbGB: 40,
      egressGB: 600,
      emails: 60000,
      smsCount: 10000,
      shipments: 4000,
      mapLoads: 20000,
    }),
  },
  {
    name: 'Regulated / KYC-heavy',
    description:
      'Multi-site operation carrying identity verification, AML screening, e-signature, and document OCR — plus the hardware those controls imply.',
    stack: 'managed',
    modules: {
      customerPortal: true,
      complianceIntegrations: true,
      identityVerification: true,
      kioskHosting: true,
      securityKeys: true,
      siteHardware: true,
      ci: true,
      domains: true,
      payments: true,
      supportCostToServe: true,
    },
    profile: profile({
      staffUsers: 30,
      siteCount: 4,
      portalUsers: 2000,
      transactions: 2500,
      gmv: 600000,
      // ~15 new dossiers per business day across four sites
      kycChecks: 300,
      storageGB: 300,
      dbGB: 50,
      egressGB: 200,
      emails: 30000,
      smsCount: 6000,
      // Identity documents + invoices through OCR
      ocrPages: 5000,
      mapLoads: 5000,
      amlScreenings: 500,
      enrichmentLookups: 250,
      signatures: 200,
    }),
  },
  {
    name: 'Self-hosted baseline',
    description: 'Run-it-yourself comparison anchor — VPS, self-managed Postgres and Redis, object storage.',
    stack: 'self_hosted',
    profile: profile({
      staffUsers: 10,
      portalUsers: 0,
      transactions: 0,
      gmv: 0,
      storageGB: 50,
      dbGB: 10,
      egressGB: 300,
      emails: 1000,
    }),
  },
]

/** B2B SaaS — Growth: the archetype that exercises the most of the tool on first load. */
export const DEFAULT_PRESET = PRESETS[1]

/** What scenario B and the compare column seed from. Derived, not indexed, so it
 *  can never silently collapse onto DEFAULT_PRESET when the default moves. */
export const CONTRAST_PRESET = PRESETS.find((p) => p !== DEFAULT_PRESET) ?? DEFAULT_PRESET

/** Build the initial selection from `defaultOn` flags and exclusive-group rules. */
export function buildSelection(catalog: Catalog): Selection {
  const selection: Selection = {}
  for (const r of catalog.resources) selection[r.key] = Boolean(r.defaultOn)

  for (const group of catalog.groups) {
    if (group.mode !== 'exclusive') continue
    const members = catalog.resources.filter((r) => r.group === group.key)
    const on = members.filter((r) => selection[r.key])
    if (on.length === 1) continue
    for (const r of members) selection[r.key] = false
    const pick = members.find((r) => r.defaultOn) ?? members[0]
    if (pick) selection[pick.key] = true
  }
  return selection
}

/** Clear any resource that overlaps in capability with the just-enabled key
 *  (either direction of an `excludes` relation), so bundled providers like
 *  Supabase are not double-billed alongside the pieces they replace. */
function clearConflicts(catalog: Catalog, selection: Selection, enabledKey: string): Selection {
  const target = catalog.resources.find((r) => r.key === enabledKey)
  if (!target) return selection
  const next = { ...selection }
  for (const r of catalog.resources) {
    if (r.key === enabledKey) continue
    const conflicts = target.excludes?.includes(r.key) || r.excludes?.includes(enabledKey)
    if (conflicts) next[r.key] = false
  }
  return next
}

/** Select one option within an exclusive group, clearing its siblings. */
export function setExclusive(catalog: Catalog, selection: Selection, resourceKey: string): Selection {
  const target = catalog.resources.find((r) => r.key === resourceKey)
  if (!target) return selection
  const next = { ...selection }
  for (const r of catalog.resources) {
    if (r.group === target.group) next[r.key] = r.key === resourceKey
  }
  return clearConflicts(catalog, next, resourceKey)
}

export function toggleOptional(catalog: Catalog, selection: Selection, resourceKey: string): Selection {
  const enabled = !selection[resourceKey]
  const next = { ...selection, [resourceKey]: enabled }
  return enabled ? clearConflicts(catalog, next, resourceKey) : next
}

export function selectionForPreset(catalog: Catalog, preset: Preset): Selection {
  return buildSelectionForStack(catalog, preset.stack, preset.modules)
}
