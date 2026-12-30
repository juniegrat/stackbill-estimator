import { motion, useMotionTemplate, useMotionValue } from 'motion/react'
import type { ReactNode } from 'react'
import { cn } from '#/lib/utils'

/** Mouse-follow radial glow (Cult UI spotlight pattern). Wrap a card; the glow
 *  tracks the cursor and fades in on hover. Purely decorative, pointer-none. */
export function Spotlight({
  children,
  className,
  size = 360,
  strength = 16,
}: {
  children: ReactNode
  className?: string
  size?: number
  strength?: number
}) {
  const x = useMotionValue(-9999)
  const y = useMotionValue(-9999)
  const bg = useMotionTemplate`radial-gradient(${size}px circle at ${x}px ${y}px, color-mix(in srgb, var(--primary) ${strength}%, transparent), transparent 68%)`
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: purely decorative cursor-follow glow — no interactive behaviour, keyboard users lose nothing
    <div
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        x.set(e.clientX - r.left)
        y.set(e.clientY - r.top)
      }}
      onMouseLeave={() => {
        x.set(-9999)
        y.set(-9999)
      }}
      className={cn('group relative overflow-hidden', className)}
    >
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background: bg }}
      />
      {children}
    </div>
  )
}

/** Fade + rise on mount — section entrance motion. */
export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: [0.2, 0.65, 0.3, 0.9] }}
    >
      {children}
    </motion.div>
  )
}
