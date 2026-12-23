import { seededRandom } from './circuit'

/** Seasonal themes: a few falling (or rising) shapes on the desktop and a matching accent. */
export type SeasonId =
  | 'newyear'
  | 'sinterklaas'
  | 'christmas'
  | 'valentine'
  | 'carnival'
  | 'easter'
  | 'mothers'
  | 'fathers'
  | 'national'
  | 'halloween'

export type SeasonShape = 'dot' | 'heart' | 'petal' | 'egg' | 'leaf' | 'confetti' | 'star'

type AccentPair = [color: string, text: string]

export interface Season {
  id: SeasonId
  label: string
  /** When it is on, in words. */
  period: string
  shape: SeasonShape
  /** Colours of the shapes; a pale colour (#ffffff) gets an outline in the light theme. */
  colors: string[]
  /** Pixel size range of one shape. */
  size: [min: number, max: number]
  /** How many shapes on a computer screen. */
  count: number
  /** The shapes float up instead of falling. */
  rise?: boolean
  /** The shapes pile up along the bottom edge (snow). */
  pile?: boolean
  /** Over the profile's own accent, per theme: [colour, text on it]. */
  accent: { focus: AccentPair; pulse: AccentPair }
}

/** In order of priority: the first one that is on wins when periods overlap. */
export const SEASONS: Season[] = [
  {
    id: 'newyear',
    label: 'Nieuwjaar',
    period: '31 december tot 2 januari',
    shape: 'confetti',
    colors: ['#a78bfa', '#fbbf24', '#ffffff', '#f472b6'],
    size: [6, 11],
    count: 40,
    accent: { focus: ['#6d28d9', '#ffffff'], pulse: ['#a78bfa', '#0f0a1f'] },
  },
  {
    id: 'sinterklaas',
    label: 'Sinterklaas',
    period: '26 november tot 6 december',
    shape: 'star',
    colors: ['#fbbf24', '#f59e0b', '#ffffff'],
    size: [8, 14],
    count: 28,
    accent: { focus: ['#b45309', '#ffffff'], pulse: ['#fbbf24', '#1a1002'] },
  },
  {
    id: 'christmas',
    label: 'Kerst',
    period: '1 december tot 6 januari',
    shape: 'dot',
    colors: ['#ffffff'],
    size: [3, 6],
    count: 46,
    pile: true,
    accent: { focus: ['#b91c1c', '#ffffff'], pulse: ['#f87171', '#1a0404'] },
  },
  {
    id: 'carnival',
    label: 'Carnaval',
    period: 'vrijdag tot en met dinsdag voor Aswoensdag',
    shape: 'confetti',
    colors: ['#22d3ee', '#facc15', '#f472b6', '#4ade80', '#a78bfa'],
    size: [6, 11],
    count: 44,
    accent: { focus: ['#0e7490', '#ffffff'], pulse: ['#22d3ee', '#04121a'] },
  },
  {
    id: 'valentine',
    label: 'Valentijn',
    period: '7 tot 14 februari',
    shape: 'heart',
    colors: ['#f472b6', '#fb7185', '#f9a8d4'],
    size: [9, 16],
    count: 24,
    rise: true,
    accent: { focus: ['#be185d', '#ffffff'], pulse: ['#f472b6', '#1a0410'] },
  },
  {
    id: 'easter',
    label: 'Pasen',
    period: 'van Palmzondag tot en met Paasmaandag',
    shape: 'egg',
    colors: ['#fde68a', '#bbf7d0', '#fbcfe8', '#bae6fd'],
    size: [9, 14],
    count: 24,
    accent: { focus: ['#15803d', '#ffffff'], pulse: ['#86efac', '#04140a'] },
  },
  {
    id: 'mothers',
    label: 'Moederdag',
    period: 'de week tot de tweede zondag van mei',
    shape: 'petal',
    colors: ['#f0abfc', '#f9a8d4', '#ffffff'],
    size: [8, 14],
    count: 28,
    accent: { focus: ['#a21caf', '#ffffff'], pulse: ['#e879f9', '#16041a'] },
  },
  {
    id: 'fathers',
    label: 'Vaderdag',
    period: 'de week tot de tweede zondag van juni',
    shape: 'dot',
    colors: ['#93c5fd', '#60a5fa', '#bfdbfe'],
    size: [5, 11],
    count: 26,
    rise: true,
    accent: { focus: ['#1d4ed8', '#ffffff'], pulse: ['#60a5fa', '#04121a'] },
  },
  {
    id: 'national',
    label: 'Nationale feestdag',
    period: '14 tot 21 juli',
    shape: 'confetti',
    colors: ['#facc15', '#ef4444', '#ffffff'],
    size: [6, 11],
    count: 40,
    accent: { focus: ['#a16207', '#ffffff'], pulse: ['#facc15', '#1a1402'] },
  },
  {
    id: 'halloween',
    label: 'Halloween',
    period: '24 tot 31 oktober',
    shape: 'leaf',
    colors: ['#fb923c', '#f97316', '#a16207', '#a78bfa'],
    size: [8, 14],
    count: 30,
    accent: { focus: ['#c2410c', '#ffffff'], pulse: ['#fb923c', '#1a0b02'] },
  },
]

/** What you choose in Instellingen: follow the calendar, nothing, or one season all the time. */
export type SeasonChoice = 'auto' | 'off' | SeasonId

export function parseSeasonChoice(raw: unknown): SeasonChoice {
  if (raw === 'off') return 'off'
  return SEASONS.some((s) => s.id === raw) ? (raw as SeasonId) : 'auto'
}

/** Easter Sunday (Gregorian calendar), as [year, month 0-11, day]. */
export function easterSunday(year: number): [number, number, number] {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return [year, month - 1, day]
}

/** A calendar day as a whole number, so days compare without time zones or daylight saving. */
const dayNumber = (year: number, month: number, day: number): number => Math.floor(Date.UTC(year, month, day) / 86_400_000)

/** The second Sunday of a month. */
function secondSunday(year: number, month: number): number {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay()
  return 1 + ((7 - first) % 7) + 7
}

/** Whether a season is on that day (local date). */
export function inSeason(id: SeasonId, date: Date): boolean {
  const year = date.getFullYear()
  const today = dayNumber(year, date.getMonth(), date.getDate())
  const md = (date.getMonth() + 1) * 100 + date.getDate()
  const [ey, em, ed] = easterSunday(year)
  const easter = dayNumber(ey, em, ed)
  switch (id) {
    case 'newyear':
      return md >= 1231 || md <= 102
    case 'sinterklaas':
      return md >= 1126 && md <= 1206
    case 'christmas':
      return md >= 1201 || md <= 106
    case 'valentine':
      return md >= 207 && md <= 214
    case 'carnival':
      return today >= easter - 51 && today <= easter - 47
    case 'easter':
      return today >= easter - 7 && today <= easter + 1
    case 'mothers': {
      const sunday = dayNumber(year, 4, secondSunday(year, 4))
      return today >= sunday - 7 && today <= sunday
    }
    case 'fathers': {
      const sunday = dayNumber(year, 5, secondSunday(year, 5))
      return today >= sunday - 7 && today <= sunday
    }
    case 'national':
      return md >= 714 && md <= 721
    case 'halloween':
      return md >= 1024 && md <= 1031
  }
}

/** The season that applies now, or null. */
export function activeSeason(choice: SeasonChoice, date: Date): Season | null {
  if (choice === 'off') return null
  if (choice === 'auto') return SEASONS.find((s) => inSeason(s.id, date)) ?? null
  return SEASONS.find((s) => s.id === choice) ?? null
}

export interface Particle {
  /** Horizontal position, percent of the width. */
  x: number
  size: number
  opacity: number
  /** Seconds for one pass; bigger shapes are a little faster. */
  duration: number
  /** Negative, so the shapes are spread over the screen from the first frame. */
  delay: number
  /** Sideways drift over one pass, pixels. */
  drift: number
  /** Turn over one pass, degrees (0 for shapes that stay upright). */
  spin: number
  /** Where a shape stands without animation (reduce motion), percent of the height. */
  y: number
  color: string
}

/** The same shapes every time for the same season and seed: a calm, even sprinkle. */
export function particles(season: Season, count = season.count, seed = 1224): Particle[] {
  const random = seededRandom(seed)
  const [min, max] = season.size
  const turns = season.shape === 'leaf' || season.shape === 'petal' || season.shape === 'confetti'
  return Array.from({ length: count }, () => {
    const size = min + Math.round(random() * (max - min))
    const duration = 22 - size * 0.7 + random() * 10
    return {
      x: Math.round(random() * 1000) / 10,
      size,
      opacity: Math.round((0.3 + random() * 0.45) * 100) / 100,
      duration: Math.round(duration * 10) / 10,
      delay: -Math.round(random() * duration * 10) / 10,
      drift: Math.round((random() - 0.5) * 90),
      spin: turns ? Math.round((random() - 0.5) * 1080) : 0,
      y: Math.round(random() * 1000) / 10,
      color: season.colors[Math.floor(random() * season.colors.length)],
    }
  })
}
