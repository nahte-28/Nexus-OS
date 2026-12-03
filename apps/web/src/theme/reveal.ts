import { THEME_REVEAL_MS, themeReveal } from '@nexus/core'

// Switching between Focus and Pulse: the new theme grows as a circle from where you clicked, over
// the old one (a View Transition of the whole page). Instant with "minder beweging", in a browser
// without View Transitions, or while the page is hidden.

let lastPointer: { x: number; y: number } | null = null
let clickedAt = 0
let listening = false
/** A click longer ago than this did not cause the switch (NEXUS AI, a profile timer). */
const CLICK_FRESH_MS = 1500

/** Remembers the last click, so the new theme starts there; Ctrl+K or NEXUS AI start in the middle. */
export function listenForThemeClicks(): void {
  if (listening || typeof window === 'undefined') return
  listening = true
  window.addEventListener(
    'pointerdown',
    (e) => {
      lastPointer = { x: e.clientX, y: e.clientY }
      clickedAt = Date.now()
    },
    { capture: true, passive: true },
  )
}
type ViewTransitionDoc = Document & { startViewTransition?: (update: () => void) => { ready: Promise<void>; finished: Promise<void> } }

function calm(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Runs [apply] (which puts the new theme on the page) inside a reveal when it can, else at once.
 * Returns true when it animated.
 */
export function revealTheme(apply: () => void, now = Date.now()): boolean {
  listenForThemeClicks()
  const doc = document as ViewTransitionDoc
  if (!doc.startViewTransition || calm() || doc.visibilityState === 'hidden') {
    apply()
    return false
  }
  const from = now - clickedAt < CLICK_FRESH_MS ? lastPointer : null
  const { x, y, radius } = themeReveal(window.innerWidth, window.innerHeight, from)
  try {
    const transition = doc.startViewTransition(apply)
    transition.ready
      .then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: THEME_REVEAL_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
        )
      })
      .catch(() => {})
    return true
  } catch {
    apply()
    return false
  }
}
