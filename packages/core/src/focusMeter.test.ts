import { describe, expect, it } from 'vitest'
import { FOCUS_DAILY_AIM, focusMeter } from './focusMeter'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()

describe('focusMeter', () => {
  const now = at(2026, 12, 7, 15)

  it('is empty without rounds', () => {
    expect(focusMeter([], now)).toEqual({ today: 0, share: 0, days: [0, 0, 0, 0, 0, 0, 0], week: 0 })
  })

  it('counts today and the six days before, oldest first', () => {
    const log = [
      { at: at(2026, 12, 7, 9), minutes: 25 },
      { at: at(2026, 12, 7, 14), minutes: 50 },
      { at: at(2026, 12, 6, 23), minutes: 30 },
      { at: at(2026, 12, 1, 8), minutes: 40 },
      { at: at(2026, 11, 30, 8), minutes: 99 }, // eight days back: not in the week
    ]
    const m = focusMeter(log, now)
    expect(m.today).toBe(75)
    expect(m.days).toEqual([40, 0, 0, 0, 0, 30, 75])
    expect(m.week).toBe(145)
  })

  it('caps the share at 1 and ignores broken or future entries', () => {
    const log = [
      { at: now - 1000, minutes: FOCUS_DAILY_AIM * 2 },
      { at: now + 3_600_000, minutes: 60 },
      { at: Number.NaN, minutes: 10 },
      { at: now - 2000, minutes: -5 },
    ]
    const m = focusMeter(log, now)
    expect(m.today).toBe(FOCUS_DAILY_AIM * 2)
    expect(m.share).toBe(1)
  })

  it('keeps a day on its own date across the clock change', () => {
    const m = focusMeter([{ at: at(2026, 10, 25, 12), minutes: 20 }], at(2026, 10, 27, 12))
    expect(m.days[4]).toBe(20) // two days back
  })
})
