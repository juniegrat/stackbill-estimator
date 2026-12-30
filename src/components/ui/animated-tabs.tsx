import { motion } from 'motion/react'
import { cn } from '#/lib/utils'

/** Sliding-pill tabs (beUI / Cult UI pattern) — a motion layoutId indicator
 *  glides under the active option. Drop-in for the plain Segmented control. */
export function AnimatedTabs<T extends string>({
  id,
  options,
  value,
  onChange,
  className,
}: {
  id: string
  options: { value: T; label: React.ReactNode }[]
  value: T
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <div
      className={cn('inline-flex items-center gap-1 rounded-xl border border-border bg-secondary/50 p-1', className)}
      role="tablist"
    >
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative rounded-lg px-4 py-1.5 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {active ? (
              <motion.span
                layoutId={`tab-pill-${id}`}
                className="absolute inset-0 rounded-lg bg-primary shadow-sm"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            ) : null}
            <span className="relative z-10">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}
