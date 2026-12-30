/** Translation helpers for the data-driven catalog. Each looks up `<entity>.<key>`
 *  in the active locale, falling back to the English string already on the
 *  catalog object — so catalog.ts stays the English source of truth and only
 *  messages.fr.ts needs authoring.
 */
import { useIntl } from 'react-intl'
import { type Driver, LAYER_META, type Layer, type Resource, type ResourceGroup } from '#/cost/types'

const SECTION_EN: Record<Driver['section'], string> = {
  usage: 'Usage & volume',
  data: 'Data & storage',
  payments: 'Payments',
  ai: 'AI usage',
}

const PRESET_ID: Record<string, string> = {
  'SaaS MVP': 'mvp',
  'B2B SaaS — Growth': 'growth',
  'E-commerce / Marketplace': 'ecommerce',
  'Regulated / KYC-heavy': 'regulated',
  'Self-hosted baseline': 'self_hosted',
  Custom: 'custom',
}

export function useCatalogT() {
  const intl = useIntl()
  const f = (id: string, defaultMessage: string) => intl.formatMessage({ id, defaultMessage })
  return {
    layer: (l: Layer) => f(`layer.${l}`, LAYER_META[l].label),
    section: (s: Driver['section']) => f(`section.${s}`, SECTION_EN[s]),
    driverLabel: (d: Driver) => f(`driver.${d.key}.label`, d.label),
    driverHint: (d: Driver) => (d.hint ? f(`driver.${d.key}.hint`, d.hint) : undefined),
    unit: (u: string) => f(`unit.${u}`, u),
    shortUnit: (u: string) => f(`short.${u}`, u),
    groupLabel: (g: ResourceGroup) => f(`group.${g.key}.label`, g.label),
    groupHint: (g: ResourceGroup) => (g.hint ? f(`group.${g.key}.hint`, g.hint) : undefined),
    resourceName: (r: Resource) => f(`resource.${r.key}.name`, r.name),
    resourceNotes: (r: Resource) => (r.notes ? f(`resource.${r.key}.notes`, r.notes) : undefined),
    assumption: (i: number, en: string) => f(`assumption.${i}`, en),
    presetName: (name: string) => f(`preset.${PRESET_ID[name] ?? 'custom'}.name`, name),
    presetDesc: (name: string, en: string) => f(`preset.${PRESET_ID[name] ?? 'custom'}.desc`, en),
  }
}
