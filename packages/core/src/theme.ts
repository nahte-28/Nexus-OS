/** The two NEXUS design identities: calm "Focus" and command-centre "Pulse". */
export type ThemeId = 'focus' | 'pulse'

export const THEMES: ReadonlyArray<{ id: ThemeId; label: string; description: string }> = [
  { id: 'focus', label: 'NEXUS Focus', description: 'Licht en rustig, als een opgeruimde werkbank.' },
  { id: 'pulse', label: 'NEXUS Pulse', description: 'Donkere printplaat met koperen accenten.' },
]

export function isThemeId(value: unknown): value is ThemeId {
  return value === 'focus' || value === 'pulse'
}

/** How long the switch between Focus and Pulse takes, in ms. */
export const THEME_REVEAL_MS = 650

/**
 * The circle the new theme grows from when you switch: centred where you clicked (or the middle of
 * the screen) and big enough to cover the farthest corner of a [width] x [height] screen.
 */
export function themeReveal(width: number, height: number, at: { x: number; y: number } | null): { x: number; y: number; radius: number } {
  const ok = at !== null && Number.isFinite(at.x) && Number.isFinite(at.y)
  const x = ok ? Math.min(Math.max(at.x, 0), width) : width / 2
  const y = ok ? Math.min(Math.max(at.y, 0), height) : height / 2
  return { x, y, radius: Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y))) }
}
