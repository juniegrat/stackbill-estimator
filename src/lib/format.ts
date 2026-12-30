/** Currency + number formatting. The engine works in USD; we render in the
 *  user's chosen display currency using a single fx rate from the catalog. */

export type DisplayCurrency = 'USD' | 'EUR'

const SYMBOL: Record<DisplayCurrency, string> = { USD: '$', EUR: '€' }

export function money(
  usd: number,
  currency: DisplayCurrency = 'USD',
  fxUsdToEur = 0.92,
  opts: { decimals?: number } = {},
) {
  const value = currency === 'EUR' ? usd * fxUsdToEur : usd
  const decimals = opts.decimals ?? (Math.abs(value) >= 100 ? 0 : 2)
  return `${SYMBOL[currency]}${value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`
}

export function num(n: number, decimals = 0) {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

export function pct(n: number, decimals = 0) {
  return `${n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}%`
}

/** Whole days between an ISO date and `now` (default: today). */
export function daysSince(iso: string, now = new Date()) {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return 0
  return Math.floor((now.getTime() - t) / 86_400_000)
}
