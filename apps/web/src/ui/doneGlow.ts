import { useEffect, useRef, useState } from 'react'

/** How long the copper ring stays on a card that was just completed. */
export const DONE_GLOW_MS = 900

/**
 * Returns 'true' for a moment after `done` turns from false to true, so the card can flash a
 * copper ring (`.nx-done` + `data-glow`). It stays quiet on the first render, so a list that opens
 * with finished items does not light up.
 */
export function useDoneGlow(done: boolean): 'true' | undefined {
  const [glow, setGlow] = useState(false)
  const before = useRef(done)
  useEffect(() => {
    const was = before.current
    before.current = done
    if (!done) {
      setGlow(false)
      return
    }
    if (was) return
    setGlow(true)
    const timer = window.setTimeout(() => setGlow(false), DONE_GLOW_MS)
    return () => window.clearTimeout(timer)
  }, [done])
  return glow ? 'true' : undefined
}
