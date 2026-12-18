// NEXUS-notch: the pill at the top of the desktop that keeps track of what is going on. Which thing
// it shows (priority) and the words for it. Pure logic; the web app draws it (desktop/Notch.tsx).

import { AI_CORE_LABELS, type AiCoreState } from './aiCore'
import type { FocusPhase } from './study'

export type NotchMode = 'notice' | 'ai' | 'focus' | 'event' | 'rest'

export interface NotchInput {
  now: number
  /** The notification that is unfolding right now, if any. */
  notice: { title: string; body?: string } | null
  ai: AiCoreState
  focus: { phase: FocusPhase; endsAt: number | null; remaining: number; total: number; task: string }
  /** The agenda item that is going on now, and the one that comes next today. */
  current: { title: string; at: number; end: number } | null
  next: { title: string; at: number } | null
  /** How far ahead a coming item shows up in the notch, in minutes. */
  lookaheadMin?: number
}

export interface NotchView {
  mode: NotchMode
  label: string
  detail: string
  /** 0..1 for things with a duration (focus round, lesson), else null. */
  progress: number | null
}

export const NOTCH_LOOKAHEAD_MIN = 60

const PHASE_LABELS: Record<FocusPhase, string> = { focus: 'Focus', break: 'Pauze', long_break: 'Lange pauze' }

const pad = (n: number) => String(n).padStart(2, '0')

/** 1500000 ms → "25:00". */
export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`
}

/** 25 → "over 25 min", 65 → "over 1 u 5 min", 120 → "over 2 u". */
export function inWords(minutes: number): string {
  const m = Math.max(1, Math.round(minutes))
  if (m < 60) return `over ${m} min`
  const h = Math.floor(m / 60)
  const rest = m % 60
  return rest === 0 ? `over ${h} u` : `over ${h} u ${rest} min`
}

const clock = (t: number) => new Intl.DateTimeFormat('nl-BE', { hour: '2-digit', minute: '2-digit' }).format(t)
const share = (done: number, total: number) => (total > 0 ? Math.min(1, Math.max(0, done / total)) : 0)

/**
 * What the notch shows: a notification first, then NEXUS AI while it listens, thinks or speaks, then a
 * running (or paused) focus round, then what is on in the agenda now or within the hour, else it rests.
 */
export function notchView(i: NotchInput): NotchView {
  if (i.notice) return { mode: 'notice', label: i.notice.title, detail: i.notice.body ?? '', progress: null }
  if (i.ai !== 'idle') return { mode: 'ai', label: AI_CORE_LABELS[i.ai], detail: '', progress: null }

  const f = i.focus
  const running = f.endsAt !== null && f.endsAt > i.now
  const paused = f.endsAt === null && f.remaining > 0 && f.remaining < f.total
  if (running || paused) {
    const left = running ? (f.endsAt as number) - i.now : f.remaining
    return {
      mode: 'focus',
      label: f.task.trim() || PHASE_LABELS[f.phase],
      detail: `${formatCountdown(left)}${paused ? ' · gepauzeerd' : ''}`,
      progress: share(f.total - left, f.total),
    }
  }

  if (i.current && i.current.at <= i.now && i.current.end > i.now) {
    return { mode: 'event', label: i.current.title, detail: `tot ${clock(i.current.end)}`, progress: share(i.now - i.current.at, i.current.end - i.current.at) }
  }
  const look = (i.lookaheadMin ?? NOTCH_LOOKAHEAD_MIN) * 60_000
  if (i.next && i.next.at > i.now && i.next.at - i.now <= look) {
    return { mode: 'event', label: i.next.title, detail: inWords((i.next.at - i.now) / 60_000), progress: null }
  }
  return { mode: 'rest', label: 'NEXUS', detail: '', progress: null }
}

export type NotchSize = 'off' | 'standard' | 'minimal' | 'edge'

export const NOTCH_SIZES: Array<{ id: NotchSize; label: string; description: string }> = [
  { id: 'standard', label: 'Standaard', description: 'Altijd een kleine pil bovenaan, met tekst als er iets gebeurt.' },
  { id: 'minimal', label: 'Minimaal', description: 'Alleen zichtbaar als er iets gebeurt; anders weg.' },
  { id: 'edge', label: 'Bovenrand', description: 'Een klein bolletje bovenaan; beweeg je muis naar boven en de pil klapt open.' },
  { id: 'off', label: 'Uit', description: 'Geen notch. Meldingen komen weer in de taakbalk.' },
]

/** Tolerant of old or broken data: anything unknown is the default. */
export const parseNotchSize = (raw: unknown): NotchSize => (raw === 'off' || raw === 'minimal' || raw === 'standard' || raw === 'edge' ? raw : 'standard')
