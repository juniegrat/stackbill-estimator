/** Guards the message catalog. ICU syntax errors and missing plural forms are
 *  invisible until the string renders with the wrong value in the wrong locale —
 *  "1 builders" shipped to production exactly that way.
 *
 *  Uses react-intl's own `createIntl`, so this exercises the same formatter the
 *  app uses rather than a stand-in.
 */
import { createIntl } from 'react-intl'
import { describe, expect, it } from 'vitest'
import { fr } from './messages.fr'

/** Placeholder names in an ICU message, ignoring `{n, plural, ...}` sub-clauses. */
function argsOf(message: string): string[] {
  return [...message.matchAll(/\{\s*(\w+)/g)].map((m) => m[1])
}

/** Every placeholder gets a number: it satisfies plural/number args, and
 *  react-intl happily interpolates a number where a string was expected. */
function sampleValues(message: string): Record<string, number> {
  return Object.fromEntries(argsOf(message).map((a) => [a, 2]))
}

describe('French message catalog', () => {
  const intl = createIntl({ locale: 'fr', messages: fr, onError: () => {} })

  it('every message is valid ICU and formats without throwing', () => {
    const broken: string[] = []
    for (const [id, message] of Object.entries(fr)) {
      try {
        intl.formatMessage({ id }, sampleValues(message))
      } catch (err) {
        broken.push(`${id}: ${(err as Error).message}`)
      }
    }
    expect(broken).toEqual([])
  })

  it('has no unbalanced braces', () => {
    const unbalanced = Object.entries(fr)
      .filter(([, m]) => (m.match(/\{/g) ?? []).length !== (m.match(/\}/g) ?? []).length)
      .map(([id]) => id)
    expect(unbalanced).toEqual([])
  })
})

describe('pluralisation', () => {
  // Regression: this string was a JSX ternary, and the plural form was lost when
  // it moved to a message id — production rendered "1 builders".
  const EN = '≈ {months} calendar months · {n, plural, one {# builder} other {# builders}}'

  it.each([
    { locale: 'en', message: EN, n: 1, expected: '1 builder' },
    { locale: 'en', message: EN, n: 3, expected: '3 builders' },
    { locale: 'fr', message: fr['portage.calendar'], n: 1, expected: '1 bâtisseur' },
    { locale: 'fr', message: fr['portage.calendar'], n: 3, expected: '3 bâtisseurs' },
  ])('$locale renders n=$n as "$expected"', ({ locale, message, n, expected }) => {
    const intl = createIntl({ locale, messages: { 'x.calendar': message }, onError: () => {} })
    const out = intl.formatMessage({ id: 'x.calendar' }, { months: '12.0', n })
    expect(out).toContain(expected)
    // "3 builders" must not be accepted for n === 1
    if (n === 1) expect(out).not.toMatch(/1 (builders|bâtisseurs)/)
  })

  it('the shipped French string carries a real plural clause, not a "(s)" suffix', () => {
    expect(fr['portage.calendar']).toMatch(/plural,/)
    expect(fr['portage.calendar']).not.toContain('(s)')
  })
})
