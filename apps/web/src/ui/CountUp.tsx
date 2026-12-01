import { useEffect, useRef, useState } from 'react'
import { countUpValue } from '@nexus/core'

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A number that counts up to its value when it first shows, and from the old to the new value when
 * it changes. It is done within COUNT_UP_MS, so a screen reader that gets there reads the real
 * value; with reduced motion it shows at once.
 */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0))
  const from = useRef(shown)

  useEffect(() => {
    const start = from.current
    if (start === value || reducedMotion() || typeof requestAnimationFrame !== 'function') {
      from.current = value
      setShown(value)
      return
    }
    let frame = 0
    const began = performance.now()
    const tick = (time: number) => {
      const next = countUpValue(start, value, time - began)
      from.current = next
      setShown(next)
      if (next !== value) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])

  return (
    <span className={`tabular-nums ${className ?? ''}`}>{shown}</span>
  )
}
