import { afterEach, describe, expect, it } from 'vitest'
import { profilesStore } from '../profiles/store'
import { dagstartExtra } from './store'

describe('hele dagen in de Dagstart', () => {
  afterEach(() => profilesStore.update((s) => ({ ...s, googleAllDay: [], calendarLook: {} })))

  it('names the all-day events of that day first, also from a calendar hidden in the Agenda', () => {
    profilesStore.update((s) => ({
      ...s,
      googleAllDay: [{ date: '2026-12-24', end: '2026-12-26', subject: 'Kerstvakantie' }],
      calendarLook: { google: { color: 'blue', hidden: true } },
    }))
    const day = (d: number) => new Date(2026, 11, d).getTime()
    expect(dagstartExtra()!(day(25), day(25) + 7 * 3_600_000)[0]).toBe('Hele dag: Kerstvakantie')
    expect(dagstartExtra()!(day(26), day(26) + 7 * 3_600_000)).not.toContain('Hele dag: Kerstvakantie')
  })
})
