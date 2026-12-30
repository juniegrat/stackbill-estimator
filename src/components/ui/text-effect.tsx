import { motion } from 'motion/react'

/** Word-by-word reveal (Motion-Primitives TextEffect pattern) — blur+rise as
 *  each unit settles in. Use for hero headlines and eyebrows. */
export function TextEffect({
  children,
  className,
  per = 'word',
  delay = 0,
  stagger = 0.045,
  as: Tag = 'span',
}: {
  children: string
  className?: string
  per?: 'word' | 'char'
  delay?: number
  stagger?: number
  as?: 'span' | 'div' | 'h1' | 'h2'
}) {
  const units = per === 'word' ? children.split(' ') : [...children]
  const MotionTag = motion[Tag]
  return (
    <MotionTag className={className} aria-label={children}>
      {units.map((u, i) => (
        <motion.span
          // biome-ignore lint/suspicious/noArrayIndexKey: static text, stable order
          key={i}
          aria-hidden
          className="inline-block whitespace-pre"
          initial={{ opacity: 0, y: '0.35em', filter: 'blur(5px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{
            duration: 0.5,
            delay: delay + i * stagger,
            ease: [0.2, 0.65, 0.3, 0.9],
          }}
        >
          {u}
          {per === 'word' && i < units.length - 1 ? ' ' : ''}
        </motion.span>
      ))}
    </MotionTag>
  )
}
