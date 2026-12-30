import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('.', import.meta.url))
const rules: [string, RegExp][] = [
  ['workspace paths', /\bapps\/[a-z*]|\/Users\/[^/]+\/|[A-Z]:\\Users\\/i],
  ['internal issue IDs', /\b[A-Z]{2,5}-\d{2,}\b/],
  ['private network addresses', /\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/],
]

// Use a local list when checking a fork against organization-specific terms.
for (const term of (process.env.PRIVATE_TERMS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)) {
  rules.push(['private terms', new RegExp('\\b' + term.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&') + '\\b', 'i')])
}

describe('catalog and UI privacy', () => {
  const sources = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(
    (file) => /\.(tsx?|css|json|svg)$/.test(file) && file !== 'branding.test.ts',
  )
  it.each(rules)('excludes %s', (_, pattern) => {
    const matches = sources.filter((file) => pattern.test(readFileSync(join(root, file), 'utf8')))
    expect(matches).toEqual([])
  })
})
