import { describe, expect, it } from 'vitest'
import { allPausedUntil, completion, dateKey, isDue, pauseAllHabits, pauseHabit, pausedUntil, habitNotices, markDone, mergeHabits, parseHabitsState, plannedHabitNotices, streak, toggleDone, type Habit } from './habits'

const day = (d: number, h = 12) => new Date(2026, 10, d, h).getTime()
const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1',
  name: 'Wiskunde oefenen',
  days: [1, 2, 3, 4, 5],
  remindAt: '20:00',
  target: 'phone',
  done: [],
  pauses: [],
  createdAt: day(1),
  updatedAt: 1,
  deletedAt: null,
  ...over,
})

describe('Gewoontes', () => {
  it('ticks a day off and back on', () => {
    const h = toggleDone(habit(), day(3), 5)
    expect(h.done).toEqual(['2026-11-03'])
    expect(h.updatedAt).toBe(5)
    expect(toggleDone(h, day(3, 22)).done).toEqual([])
  })

  it('counts a streak over due days only, and today still open does not break it', () => {
    // Mon 2 to Fri 6 November done; the weekend is not due; Monday 9 still open.
    const h = habit({ done: ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'] })
    expect(streak(h, day(9))).toBe(5)
    expect(streak(toggleDone(h, day(9)), day(9))).toBe(6)
    // Tuesday 10 without Monday 9: broken.
    expect(streak(h, day(10))).toBe(0)
    expect(completion(h, day(8))).toEqual({ done: 5, due: 5 })
  })

  it('reminds only on due days that are still open', () => {
    const h = habit({ done: ['2026-11-03'] })
    const notices = habitNotices({ habits: [h], revision: 1 }, day(2, 0), day(8, 0))
    expect(notices.map((n) => dateKey(n.at))).toEqual(['2026-11-02', '2026-11-04', '2026-11-05', '2026-11-06'])
    expect(notices[0]).toMatchObject({ ref: 'habit:h1@2026-11-02', title: 'Gewoonte: Wiskunde oefenen', target: 'phone' })
    expect(plannedHabitNotices({ habits: [{ ...h, target: 'this_device' }], revision: 1 }, day(2, 0))).toEqual([])
    expect(habitNotices({ habits: [{ ...h, remindAt: null }], revision: 1 }, day(2, 0), day(8, 0))).toEqual([])
  })

  it('repairs stored copies and merges two devices habit by habit', () => {
    const repaired = parseHabitsState({ habits: [{ ...habit(), days: [9], remindAt: '25:00', done: ['gisteren', '2026-11-03', '2026-11-03'] }, { id: 'x' }] })
    expect(repaired.habits).toEqual([habit({ days: [1, 2, 3, 4, 5, 6, 7], remindAt: null, done: ['2026-11-03'] })])
    const merged = mergeHabits({ habits: [habit({ updatedAt: 9, done: ['2026-11-03'] })], revision: 2 }, { habits: [habit({ updatedAt: 4 }), habit({ id: 'h2' })], revision: 3 })
    expect(merged.habits.map((h) => [h.id, h.done])).toEqual([
      ['h1', ['2026-11-03']],
      ['h2', []],
    ])
    expect(merged.revision).toBe(3)
  })

  it('marks a day done from the watch without taking a tick back', () => {
    const once = markDone(habit(), '2026-11-03', 5)
    expect(once).toMatchObject({ done: ['2026-11-03'], updatedAt: 5 })
    expect(markDone(once, '2026-11-03', 9)).toBe(once)
    expect(markDone(habit(), 'gisteren')).toEqual(habit())
  })

  describe('pauze', () => {
    it('makes days not due and silences reminders, without breaking the streak', () => {
      // Done Mon 2 to Fri 6; paused from Mon 9 up to Fri 13; due again Mon 16.
      const done = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06']
      const paused = pauseHabit(habit({ done }), '2026-11-13', day(9))
      expect(paused.pauses).toEqual([{ from: '2026-11-09', until: '2026-11-13' }])
      expect(isDue(paused, day(10))).toBe(false)
      expect(isDue(paused, day(16))).toBe(true)
      expect(streak(paused, day(12))).toBe(5)
      expect(habitNotices({ habits: [paused], revision: 1 }, day(9, 0), day(14, 0))).toEqual([])
      expect(completion(paused, day(13)).due).toBe(0)
    })

    it('does not touch days before the pause', () => {
      const paused = pauseHabit(habit(), '2026-11-13', day(9))
      expect(isDue(paused, day(6))).toBe(true)
    })

    it('extends a running pause and resumes it from today', () => {
      const first = pauseHabit(habit(), '2026-11-13', day(9))
      const longer = pauseHabit(first, '2026-11-20', day(11))
      expect(longer.pauses).toEqual([{ from: '2026-11-09', until: '2026-11-20' }])
      const resumed = pauseHabit(longer, null, day(12))
      expect(resumed.pauses).toEqual([{ from: '2026-11-09', until: '2026-11-11' }])
      expect(isDue(resumed, day(12))).toBe(true)
      expect(pausedUntil(resumed, day(12))).toBeNull()
    })

    it('resuming on the first day of a pause removes it, and a date in the past is ignored', () => {
      const first = pauseHabit(habit(), '2026-11-13', day(9))
      expect(pauseHabit(first, null, day(9)).pauses).toEqual([])
      expect(pauseHabit(habit(), '2026-11-01', day(9)).pauses).toEqual([])
    })

    it('pauses and resumes everything that is still active', () => {
      const state = { habits: [habit(), habit({ id: 'h2' }), habit({ id: 'h3', deletedAt: 3 })], revision: 1 }
      const all = pauseAllHabits(state, '2026-11-13', day(9))
      expect(allPausedUntil(all, day(10))).toBe('2026-11-13')
      expect(all.habits[2]?.pauses).toEqual([])
      expect(allPausedUntil(all, day(16))).toBeNull()
      expect(allPausedUntil(state, day(10))).toBeNull()
      expect(allPausedUntil(pauseAllHabits(all, null, day(10)), day(10))).toBeNull()
    })

    it('does not cut a longer pause of one habit short when everything is paused', () => {
      const long = pauseHabit(habit({ id: 'h2' }), '2026-11-20', day(9))
      const all = pauseAllHabits({ habits: [habit(), long], revision: 1 }, '2026-11-13', day(9))
      expect(pausedUntil(all.habits[0] as Habit, day(9))).toBe('2026-11-13')
      expect(pausedUntil(all.habits[1] as Habit, day(9))).toBe('2026-11-20')
    })

    it('reads old habits without pauses and drops broken pauses', () => {
      const parsed = parseHabitsState({ habits: [{ id: 'a', name: 'x', updatedAt: 1 }, { id: 'b', name: 'y', updatedAt: 1, pauses: [{ from: '2026-11-05', until: '2026-11-01' }, { from: 'nee', until: '2026-11-09' }, { from: '2026-11-01', until: '2026-11-09' }] }] })
      expect(parsed.habits[0]?.pauses).toEqual([])
      expect(parsed.habits[1]?.pauses).toEqual([{ from: '2026-11-01', until: '2026-11-09' }])
    })
  })
})
