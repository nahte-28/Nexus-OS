import { seededRandom } from './circuit'

/** The Christmas theme: snow on the desktop and a red accent. */
export type ChristmasMode = 'auto' | 'on' | 'off'

export const CHRISTMAS_MODES: { id: ChristmasMode; label: string }[] = [
  { id: 'auto', label: 'Automatisch (1 december tot 6 januari)' },
  { id: 'on', label: 'Altijd aan' },
  { id: 'off', label: 'Uit' },
]

export function parseChristmasMode(raw: unknown): ChristmasMode {
  return raw === 'on' || raw === 'off' ? raw : 'auto'
}

/** From 1 December to 6 January (Driekoningen), in local time. */
export function isChristmasSeason(date: Date): boolean {
  const month = date.getMonth()
  return month === 11 || (month === 0 && date.getDate() <= 6)
}

export function christmasActive(mode: ChristmasMode, date: Date): boolean {
  return mode === 'on' || (mode === 'auto' && isChristmasSeason(date))
}

export interface Snowflake {
  /** Horizontal position, percent of the width. */
  x: number
  /** Diameter in pixels. */
  size: number
  opacity: number
  /** Seconds for one fall; bigger flakes fall a little faster. */
  duration: number
  /** Negative, so the flakes are spread over the screen from the first frame. */
  delay: number
  /** Sideways drift over one fall, pixels. */
  drift: number
  /** Where a flake stands without animation (reduce motion), percent of the height. */
  y: number
}

/** The same flakes every time for the same seed: a calm, even sprinkle. */
export function snowflakes(count: number, seed = 1224): Snowflake[] {
  const random = seededRandom(seed)
  return Array.from({ length: count }, () => {
    const size = 3 + Math.round(random() * 3)
    const duration = 18 - size * 1.5 + random() * 10
    return {
      x: Math.round(random() * 1000) / 10,
      size,
      opacity: Math.round((0.25 + random() * 0.45) * 100) / 100,
      duration: Math.round(duration * 10) / 10,
      delay: -Math.round(random() * duration * 10) / 10,
      drift: Math.round((random() - 0.5) * 80),
      y: Math.round(random() * 1000) / 10,
    }
  })
}
