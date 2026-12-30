import { describe, expect, it } from 'vitest'
import { catalog } from './catalog'
import { buildSelection, PRESETS, selectionForPreset } from './presets'

/** Structural invariants for the data-driven catalog. These are cheap to keep
 *  green and catch the classes of mistake that are easy to make when adding a
 *  platform: an orphan group, a driver typo, a stale `excludes` key, or two
 *  default options fighting inside one exclusive group. */
describe('catalog integrity', () => {
  const resourceKeys = new Set(catalog.resources.map((r) => r.key))
  const groupKeys = new Set(catalog.groups.map((g) => g.key))
  const driverKeys = new Set<string>(['flat', ...catalog.drivers.map((d) => d.key)])

  it('resource keys are unique', () => {
    expect(resourceKeys.size).toBe(catalog.resources.length)
  })

  it('group keys are unique', () => {
    expect(groupKeys.size).toBe(catalog.groups.length)
  })

  it('every resource belongs to a declared group', () => {
    const orphans = catalog.resources.filter((r) => !groupKeys.has(r.group)).map((r) => r.key)
    expect(orphans).toEqual([])
  })

  it('every group has at least one resource', () => {
    const used = new Set(catalog.resources.map((r) => r.group))
    const empty = catalog.groups.filter((g) => !used.has(g.key)).map((g) => g.key)
    expect(empty).toEqual([])
  })

  it('every resource driver is a declared driver (or flat)', () => {
    const bad = catalog.resources.filter((r) => !driverKeys.has(r.driver)).map((r) => `${r.key}:${r.driver}`)
    expect(bad).toEqual([])
  })

  it('every excludes target is a real resource key', () => {
    const dangling = catalog.resources
      .flatMap((r) => (r.excludes ?? []).map((k) => ({ from: r.key, to: k })))
      .filter((e) => !resourceKeys.has(e.to))
    expect(dangling).toEqual([])
  })

  it('each exclusive group has exactly one defaultOn member', () => {
    for (const group of catalog.groups.filter((g) => g.mode === 'exclusive')) {
      const defaults = catalog.resources.filter((r) => r.group === group.key && r.defaultOn)
      expect(defaults.length, `exclusive group ${group.key}`).toBe(1)
    }
  })

  it('the default selection and every preset pick exactly one option per exclusive group', () => {
    const selections = [buildSelection(catalog), ...PRESETS.map((p) => selectionForPreset(catalog, p))]
    for (const selection of selections) {
      for (const group of catalog.groups.filter((g) => g.mode === 'exclusive')) {
        const on = catalog.resources.filter((r) => r.group === group.key && selection[r.key])
        expect(on.length, `exclusive group ${group.key}`).toBe(1)
      }
    }
  })

  it('no selected pair violates an excludes relation in any preset', () => {
    for (const preset of PRESETS) {
      const selection = selectionForPreset(catalog, preset)
      for (const r of catalog.resources) {
        if (!selection[r.key] || !r.excludes) continue
        const collisions = r.excludes.filter((k) => selection[k])
        expect(collisions, `${preset.name} → ${r.key}`).toEqual([])
      }
    }
  })
})
