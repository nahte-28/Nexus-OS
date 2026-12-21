import { describe, expect, it } from 'vitest'
import { emptyFinance, type FinanceState, type Transaction } from './finance'
import type { Course } from './grades'
import type { Habit } from './habits'
import { focusNotables, gradeNotables, habitNotables, notableLine, notables, spendingNotables } from './notable'

// Wednesday 28 October 2026, 08:00.
const now = new Date(2026, 9, 28, 8, 0).getTime()
const day = (m: number, d: number, h = 10) => new Date(2026, m, d, h).getTime()
const key = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const course = (id: string, score: number | null, extra: Partial<Course> = {}): Course => ({
  id,
  name: id,
  credits: 6,
  target: 10,
  updatedAt: 1,
  deletedAt: null,
  parts: [
    { id: 'a', name: 'Examen', weight: 50, score, max: 20 },
    { id: 'b', name: 'Project', weight: 50, score: null, max: 20 },
  ],
  ...extra,
})

describe('Opvallend: cijfers', () => {
  it('flags a running course well under the other courses', () => {
    const list = gradeNotables({ revision: 1, courses: [course('Wiskunde', 9), course('Frans', 14), course('Engels', 13)] })
    expect(list).toEqual([expect.objectContaining({ id: 'grade:Wiskunde:9', kind: 'grade', app: 'grades', title: 'Wiskunde staat duidelijk lager' })])
    expect(list[0].detail).toMatch(/9\/20.*13,5\/20/)
  })

  it('needs two other courses and skips finished ones', () => {
    expect(gradeNotables({ revision: 1, courses: [course('Wiskunde', 9), course('Frans', 14)] })).toEqual([])
    const done = course('Oud', 6, { parts: [{ id: 'a', name: 'Examen', weight: 100, score: 6, max: 20 }] })
    expect(gradeNotables({ revision: 1, courses: [done, course('Frans', 14), course('Engels', 13)] })).toEqual([])
  })

  it('says when a target can no longer be reached', () => {
    const list = gradeNotables({ revision: 1, courses: [course('Chemie', 2, { target: 14 })] })
    expect(list[0]).toMatchObject({ id: 'grade-target:Chemie:14:2', title: 'Chemie: je doel is niet meer haalbaar' })
  })
})

describe('Opvallend: gewoontes', () => {
  const habit = (done: string[]): Habit => ({ id: 'h', name: 'Sporten', days: [1, 2, 3, 4, 5, 6, 7], remindAt: null, target: 'phone', done, pauses: [], createdAt: day(8, 1), updatedAt: 1, deletedAt: null })
  // Every day from 27 Sep to 20 Oct done; the last 7 days until yesterday (21-27 Oct) only twice.
  const before = Array.from({ length: 24 }, (_, i) => key(day(8, 27 + i)))

  it('flags a habit that drops far against the three weeks before', () => {
    const list = habitNotables({ revision: 1, habits: [habit([...before, key(day(9, 22)), key(day(9, 25))])] }, now)
    expect(list).toEqual([expect.objectContaining({ id: 'habit:h:2026-10-26', title: 'Sporten zakt weg' })])
    expect(list[0].detail).toMatch(/2 van 7 keer \(29%\), de drie weken ervoor 100%/)
  })

  it('does not count today, which is still open', () => {
    // 5 of the last 7 days: a drop of 29 points, not enough.
    const recent = [21, 22, 23, 24, 25].map((d) => key(day(9, d)))
    expect(habitNotables({ revision: 1, habits: [habit([...before, ...recent])] }, now)).toEqual([])
  })
})

describe('Opvallend: focustijd', () => {
  const usual = [1, 8, 15, 20].map((d) => ({ at: day(9, d), minutes: 120 }))

  it('flags a week with far less focus than usual', () => {
    const list = focusNotables([...usual, { at: day(9, 22), minutes: 30 }], now)
    expect(list).toEqual([expect.objectContaining({ id: 'focus:2026-10-26', app: 'study' })])
    expect(list[0].detail).toMatch(/30 min .* normaal 2 u per week/)
  })

  it('stays quiet with too little history or a normal week', () => {
    expect(focusNotables([{ at: day(9, 15), minutes: 400 }], now)).toEqual([])
    expect(focusNotables([...usual, { at: day(9, 22), minutes: 90 }], now)).toEqual([])
  })
})

describe('Opvallend: uitgaven', () => {
  const tx = (id: string, date: string, amount: number, category = 'Eten en drinken'): Transaction =>
    ({ id, kind: 'expense', amount, category, note: '', date, subscriptionId: null, createdAt: 0, updatedAt: 1, deletedAt: null }) as Transaction
  const base = (extra: Transaction[]): FinanceState => ({
    ...emptyFinance(),
    transactions: [
      // Rent on the 1st every month: weighs the same in every month up to the same day.
      ...['2026-07', '2026-08', '2026-09', '2026-10'].map((m, i) => tx(`huur${i}`, `${m}-01`, 30000, 'Andere')),
      ...['2026-07', '2026-08', '2026-09'].map((m, i) => tx(`eten${i}`, `${m}-10`, 10000)),
      ...extra,
    ],
  })

  it('compares with the same days of earlier months, so fixed costs do not alarm', () => {
    expect(spendingNotables(base([tx('nu', '2026-10-10', 10000)]), now)).toEqual([])
  })

  it('flags the month and the category that run high', () => {
    const list = spendingNotables(base([tx('nu', '2026-10-10', 25000)]), now)
    expect(list.map((n) => n.id)).toEqual(['spending:2026-10', 'spending:2026-10:Eten en drinken'])
    expect(list[1].detail).toMatch(/€250 tot vandaag, tegen gemiddeld €100/)
  })

  it('respects the finance notices switch and needs a week of the month', () => {
    const state = base([tx('nu', '2026-10-10', 25000)])
    expect(spendingNotables({ ...state, settings: { ...state.settings, alerts: false } }, now)).toEqual([])
    expect(spendingNotables(state, new Date(2026, 9, 5, 8).getTime())).toEqual([])
  })
})

describe('Opvallend: samen', () => {
  it('leaves out sources that are off and writes one Dagstart line', () => {
    const grades = { revision: 1, courses: [course('Wiskunde', 9), course('Frans', 14), course('Engels', 13)] }
    expect(notables({ now })).toEqual([])
    const list = notables({ now, grades })
    expect(notableLine(list)).toBe('Opvallend: Wiskunde staat duidelijk lager')
    expect(notableLine([])).toBeNull()
  })
})
