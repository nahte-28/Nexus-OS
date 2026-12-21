import { describe, expect, it } from 'vitest'
import { focusData, gradesData, habitsData, weeksProblem } from './aiData'
import { emptyHabits } from './habits'

// Wednesday 28 October 2026, 12:00; the current week started Monday 26 October.
const now = new Date(2026, 9, 28, 12, 0).getTime()
const at = (d: number, h = 10) => new Date(2026, 9, d, h).getTime()

describe('Vraag het aan je data', () => {
  it('gives every course with its parts and what the rest needs', () => {
    const data = JSON.parse(
      gradesData({
        revision: 1,
        courses: [
          { id: 'a', name: 'Wiskunde', credits: 6, target: 12, updatedAt: 1, deletedAt: null, parts: [{ id: 'p', name: 'Examen', weight: 50, score: 8, max: 20 }, { id: 'q', name: 'Project', weight: 50, score: null, max: 20 }] },
          { id: 'b', name: 'Weg', credits: 3, target: 10, updatedAt: 1, deletedAt: 5, parts: [] },
        ],
      }),
    )
    expect(data.gemiddelde).toBe(8)
    expect(data.vakken).toHaveLength(1)
    expect(data.vakken[0]).toMatchObject({ vak: 'Wiskunde', cijferTotNu: 8, procentGekend: 50, nodigOpRest: 16, status: 'open' })
    expect(data.vakken[0].onderdelen).toEqual([
      { naam: 'Examen', gewicht: 50, cijfer: '8/20' },
      { naam: 'Project', gewicht: 50, cijfer: null },
    ])
    expect(gradesData({ courses: [], revision: 0 })).toMatch(/nog geen vakken/)
  })

  it('counts habits per week up to today', () => {
    const data = JSON.parse(
      habitsData(
        { revision: 1, habits: [{ id: 'h', name: 'Sporten', days: [1, 3, 5], remindAt: null, target: 'phone', done: ['2026-10-19', '2026-10-23', '2026-10-26', '2026-10-28'], pauses: [], createdAt: at(1), updatedAt: 1, deletedAt: null }] },
        now,
        2,
      ),
    )
    const h = data.gewoontes[0]
    expect(h.dagen).toEqual(['maandag', 'woensdag', 'vrijdag'])
    expect(h.reeks).toBe(3)
    expect(h.vandaagGedaan).toBe(true)
    expect(h.perWeek).toEqual([
      { week: 43, vanaf: '2026-10-19', gedaan: 2, gepland: 3 },
      { week: 44, vanaf: '2026-10-26', gedaan: 2, gepland: 2 },
    ])
    expect(habitsData(emptyHabits(), now)).toMatch(/nog geen gewoontes/)
  })

  it('sums focus time per week, weekday and task', () => {
    const log = [
      { at: at(5), minutes: 99, task: 'te oud' },
      { at: at(20), minutes: 50, task: 'Wiskunde' },
      { at: at(26), minutes: 25, task: 'Wiskunde' },
      { at: at(27), minutes: 25, task: '' },
    ]
    const data = JSON.parse(focusData(log, now, 2))
    expect(data.totaalMinuten).toBe(100)
    expect(data.blokken).toBe(3)
    expect(data.gemiddeldPerWeek).toBe(50)
    expect(data.perWeek).toEqual([
      { week: 43, vanaf: '2026-10-19', minuten: 50 },
      { week: 44, vanaf: '2026-10-26', minuten: 50 },
    ])
    expect(data.perWeekdag[0]).toEqual({ dag: 'maandag', minuten: 25 })
    expect(data.perWeekdag[1]).toEqual({ dag: 'dinsdag', minuten: 75 })
    expect(data.perTaak).toEqual([
      { taak: 'Wiskunde', minuten: 75 },
      { taak: '(zonder taak)', minuten: 25 },
    ])
    expect(focusData([], now)).toMatch(/Geen focusblokken/)
  })

  it('checks the number of weeks', () => {
    expect(weeksProblem(undefined)).toBeNull()
    expect(weeksProblem(12)).toBeNull()
    expect(weeksProblem(0)).toMatch(/tussen 1 en 12/)
    expect(weeksProblem(2.5)).toMatch(/geheel getal/)
    expect(weeksProblem('4')).not.toBeNull()
  })
})
