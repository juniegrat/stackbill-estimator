/** Minimal Tailwind UI primitives for the cost estimator. */
import { Moon, Sun } from 'lucide-react'
import { type ReactNode, useEffect, useId, useState } from 'react'
import { useIntl } from 'react-intl'
import { daysSince } from '#/lib/format'
import { cn } from '#/lib/utils'

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('rounded-xl border border-border bg-card text-card-foreground shadow-sm', className)}>
      {children}
    </div>
  )
}

export function CardSection({
  title,
  hint,
  right,
  children,
}: {
  title: string
  hint?: string
  right?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="border-border border-b p-4 last:border-b-0 sm:p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-sm tracking-tight">{title}</h3>
          {hint && <p className="mt-0.5 text-muted-foreground text-xs">{hint}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  )
}

export function Stat({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-background/40 p-3">
      <div className="text-[11px] text-muted-foreground uppercase tracking-wide">{label}</div>
      <div className={cn('mt-1 font-bold text-xl tnum tracking-tight', accent && 'text-[var(--accent-strong)]')}>
        {value}
      </div>
      {sub && <div className="mt-0.5 text-muted-foreground text-xs tnum">{sub}</div>}
    </div>
  )
}

const CONF_STYLES: Record<string, string> = {
  high: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
  medium: 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25',
  low: 'bg-zinc-500/12 text-zinc-500 dark:text-zinc-400 border-zinc-500/25',
}

export function ConfidenceBadge({ level }: { level: 'high' | 'medium' | 'low' }) {
  const intl = useIntl()
  return (
    <span
      title={intl.formatMessage({ id: 'conf.tooltip', defaultMessage: '{level} confidence' }, { level })}
      className={cn(
        'inline-flex items-center rounded border px-1 py-px text-[10px] font-medium uppercase tracking-wide',
        CONF_STYLES[level],
      )}
    >
      {intl.formatMessage({ id: `conf.${level}`, defaultMessage: level })}
    </span>
  )
}

const STALE_DAYS = 90

/** Tiny "price last verified" chip. Renders the verified month statically
 *  (SSR-safe); the stale (amber) state is decided client-side after mount so
 *  the relative age never causes a hydration mismatch. */
export function VerifiedBadge({ date }: { date?: string }) {
  const intl = useIntl()
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => setNow(new Date()), [])
  if (!date) return null
  const age = now ? daysSince(date, now) : 0
  const stale = age > STALE_DAYS
  const label = intl.formatDate(date, { month: 'short', year: '2-digit' })
  return (
    <span
      title={
        stale
          ? intl.formatMessage(
              { id: 'verified.stale', defaultMessage: 'Price last verified {age} days ago — may be stale' },
              { age },
            )
          : intl.formatMessage({ id: 'verified.tooltip', defaultMessage: 'Price verified {date}' }, { date })
      }
      className={cn(
        'inline-flex items-center rounded border px-1 py-px text-[10px] font-medium tracking-wide tnum',
        stale
          ? 'border-amber-500/25 bg-amber-500/12 text-amber-600 dark:text-amber-400'
          : 'border-border bg-muted/50 text-muted-foreground',
      )}
    >
      {stale ? `⚠ ${label}` : label}
    </span>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  label,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  size?: 'sm' | 'md'
  /** Accessible name for the group when the surrounding context is not sufficient. */
  label?: string
}) {
  const groupLabel = label ?? options.map((option) => option.label).join(' / ')
  return (
    <fieldset className="inline-flex shrink-0 rounded-lg border border-border bg-muted/40 p-0.5">
      <legend className="sr-only">{groupLabel}</legend>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-md font-medium transition-colors focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2',
            size === 'sm' ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-sm',
            value === o.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </fieldset>
  )
}

export function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex h-6 w-10 items-center rounded-full transition-colors',
          on ? 'bg-primary' : 'bg-muted-foreground/30',
        )}
      >
        <span
          className={cn(
            'inline-block size-5 transform rounded-full bg-white shadow transition-transform',
            on ? 'translate-x-[1.125rem]' : 'translate-x-0.5',
          )}
        />
      </span>
    </button>
  )
}

/** Shared styles for number inputs — no browser spinners. */
const numberInputClass =
  'num-input rounded-md border border-input bg-background px-2.5 py-1.5 text-sm tnum outline-none transition-[color,box-shadow,border-color] focus:border-ring focus:ring-2 focus:ring-ring/20'

/** A number input with an inline slider. Drives one usage value. */
export function DriverField({
  label,
  hint,
  unit,
  value,
  onChange,
  max = 100,
  step = 1,
}: {
  label: string
  hint?: string
  unit: string
  value: number
  onChange: (v: number) => void
  max?: number
  step?: number
}) {
  const safe = Number.isFinite(value) ? value : 0
  const rangeMax = Math.max(max, safe)
  const fieldId = useId()
  const numberId = `${fieldId}-number`
  const rangeId = `${fieldId}-range`
  const hintId = `${fieldId}-hint`
  return (
    <fieldset className="block min-w-0 px-2">
      <legend className="sr-only">{label}</legend>
      <div className="flex flex-col items-stretch gap-2 min-[420px]:flex-row min-[420px]:items-baseline min-[420px]:justify-between min-[420px]:gap-3">
        <span className="font-medium text-sm leading-snug">{label}</span>
        <div className="flex w-full min-w-0 items-center rounded-md border border-input bg-background transition-[color,box-shadow,border-color] focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20 min-[420px]:w-auto min-[420px]:shrink-0">
          <input
            id={numberId}
            type="number"
            min={0}
            step={step}
            value={safe}
            aria-label={`${label} (${unit})`}
            aria-describedby={hint ? hintId : undefined}
            onChange={(e) => onChange(e.target.valueAsNumber)}
            className={cn(
              numberInputClass,
              'min-w-0 flex-1 border-0 bg-transparent py-1 text-right focus:ring-0 min-[420px]:w-[5.25rem] min-[420px]:flex-none',
            )}
          />
          <span aria-hidden="true" className="shrink-0 pr-2 text-muted-foreground text-xs">
            {unit}
          </span>
        </div>
      </div>
      <div className="mt-2.5">
        <input
          id={rangeId}
          type="range"
          min={0}
          max={rangeMax}
          step={step}
          value={safe}
          aria-label={`${label} (0–${rangeMax} ${unit})`}
          aria-valuetext={`${safe} ${unit}`}
          aria-describedby={hint ? hintId : undefined}
          onChange={(e) => onChange(e.target.valueAsNumber)}
          className="w-full"
        />
      </div>
      {hint && (
        <p id={hintId} className="mt-1.5 text-[11px] text-muted-foreground leading-snug">
          {hint}
        </p>
      )}
    </fieldset>
  )
}

/** Small USD price editor for a catalog line. */
export function PriceInput({
  value,
  placeholder,
  onChange,
  label,
}: {
  value: number | undefined
  placeholder: number
  onChange: (v: number | null) => void
  label: string
}) {
  return (
    <span className="inline-flex items-center rounded-md border border-input bg-background text-xs focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
      <span aria-hidden="true" className="pl-2 text-muted-foreground">
        $
      </span>
      <input
        type="number"
        min={0}
        step="any"
        value={value ?? ''}
        placeholder={String(placeholder)}
        aria-label={`${label} (USD)`}
        onChange={(e) => onChange(e.target.value === '' ? null : e.target.valueAsNumber)}
        className={cn(numberInputClass, 'w-[4.25rem] border-0 bg-transparent px-1.5 py-1 focus:ring-0')}
      />
    </span>
  )
}

/** Horizontal stacked bar showing cost composition by layer. */
export function CompositionBar({
  segments,
}: {
  segments: { key: string; label: string; value: number; color: string }[]
}) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1
  return (
    <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
      {segments.map((s) =>
        s.value > 0 ? (
          <div
            key={s.key}
            title={`${s.label}: ${((s.value / total) * 100).toFixed(0)}%`}
            style={{ width: `${(s.value / total) * 100}%`, background: s.color }}
          />
        ) : null,
      )}
    </div>
  )
}

export function ThemeToggle() {
  const intl = useIntl()
  const [dark, setDark] = useState(false)
  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
  }, [])
  function toggle() {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    try {
      localStorage.setItem('stackbill-theme', next ? 'dark' : 'light')
    } catch {
      /* ignore */
    }
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={intl.formatMessage({ id: 'theme.toggle', defaultMessage: 'Toggle theme' })}
      className="shrink-0 rounded-lg border border-border p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {dark ? <Sun aria-hidden="true" className="size-4" /> : <Moon aria-hidden="true" className="size-4" />}
    </button>
  )
}
