import type { CalendarColor } from '@nexus/core'

// Calendar colours are picked by the person per calendar, so they may use the Tailwind palette:
// the only place in NEXUS where that is allowed (see werkbank.test.ts).
export const DOT: Record<CalendarColor, string> = {
  blue: 'bg-sky-500',
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
  purple: 'bg-violet-500',
  teal: 'bg-teal-500',
  pink: 'bg-pink-500',
  gray: 'bg-slate-400',
}
export const EDGE: Record<CalendarColor, string> = {
  blue: 'border-l-sky-500',
  green: 'border-l-emerald-500',
  amber: 'border-l-amber-500',
  red: 'border-l-red-500',
  purple: 'border-l-violet-500',
  teal: 'border-l-teal-500',
  pink: 'border-l-pink-500',
  gray: 'border-l-slate-400',
}
