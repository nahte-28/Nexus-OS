// Focus meter (dashboard widget): minutes of focus today against a daily aim, plus the last seven days.

export const FOCUS_DAILY_AIM = 120

export interface FocusMeter {
  /** Focus minutes today (since local midnight). */
  today: number
  /** 0..1 share of the daily aim reached today (capped at 1). */
  share: number
  /** Minutes per day for the last seven days, oldest first; the last one is today. */
  days: number[]
  /** Total minutes of the last seven days. */
  week: number
}

const DAY = 86_400_000

/** Local midnight of the day that contains [t]. */
function startOfDay(t: number): number {
  const d = new Date(t)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export function focusMeter(log: ReadonlyArray<{ at: number; minutes: number }>, now: number, aim: number = FOCUS_DAILY_AIM): FocusMeter {
  const start = startOfDay(now)
  const days = Array.from({ length: 7 }, () => 0)
  for (const e of log) {
    if (!Number.isFinite(e.at) || !Number.isFinite(e.minutes) || e.minutes <= 0 || e.at > now) continue
    // Whole local days back from today; Math.round keeps a 23 or 25 hour day (clock change) on its own day.
    const back = Math.round((start - startOfDay(e.at)) / DAY)
    if (back >= 0 && back < 7) days[6 - back] += e.minutes
  }
  const today = days[6]
  return { today, share: aim > 0 ? Math.min(1, today / aim) : 0, days, week: days.reduce((a, b) => a + b, 0) }
}
