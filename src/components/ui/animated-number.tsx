import { useEffect, useRef, useState } from 'react'
import { cn } from '#/lib/utils'

/** Ease-out count-up on mount and on every value change (Motion-Primitives
 *  AnimatedNumber pattern). Animates the raw value, then formats — so it works
 *  with currency, percentages, anything. */
export function AnimatedNumber({
  value,
  format = (v) => Math.round(v).toLocaleString('fr-FR'),
  duration = 650,
  className,
}: {
  value: number
  format?: (v: number) => string
  duration?: number
  className?: string
}) {
  const [display, setDisplay] = useState(value)
  const from = useRef(value)
  const raf = useRef<number>(0)
  useEffect(() => {
    const start = performance.now()
    const a = from.current
    const b = value
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - t) ** 3
      setDisplay(a + (b - a) * eased)
      if (t < 1) raf.current = requestAnimationFrame(tick)
      else from.current = b
    }
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [value, duration])
  return <span className={cn('tabular-nums', className)}>{format(display)}</span>
}
