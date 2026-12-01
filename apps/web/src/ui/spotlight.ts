import { useEffect, type RefObject } from 'react'

/**
 * Spotlight on tiles: a soft glow in the accent follows the mouse over every `.nx-spot` inside
 * `ref` (dashboard tiles, Start favourites). One listener per container; the glow itself is CSS
 * (`.nx-spot` in index.css) and only shows on a device with a real mouse.
 */
export function useSpotlight(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = ref.current
    if (!root || typeof window.matchMedia !== 'function' || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    let frame = 0
    let last: PointerEvent | null = null
    const paint = () => {
      frame = 0
      const e = last
      const tile = e?.target instanceof Element ? e.target.closest<HTMLElement>('.nx-spot') : null
      if (!e || !tile || !root.contains(tile)) return
      const box = tile.getBoundingClientRect()
      tile.style.setProperty('--nx-spot-x', `${e.clientX - box.left}px`)
      tile.style.setProperty('--nx-spot-y', `${e.clientY - box.top}px`)
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      last = e
      if (!frame) frame = requestAnimationFrame(paint)
    }
    root.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      root.removeEventListener('pointermove', onMove)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [ref])
}
