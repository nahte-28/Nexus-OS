import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setFeature } from '../features/store'
import { gradesStore } from '../grades/store'
import { writeStorage } from '../state/storage'
import { fireNotables, setNotablePush } from './notable'

const course = (id: string, score: number) => ({ id, name: id, credits: 6, target: 10, updatedAt: 1, deletedAt: null, parts: [{ id: 'a', name: 'Examen', weight: 50, score, max: 20 }, { id: 'b', name: 'Project', weight: 50, score: null, max: 20 }] })

describe('Opvallend melden', () => {
  beforeEach(() => {
    setFeature('briefing', true)
    writeStorage('nexus.notable.sent', '[]')
    writeStorage('nexus.notable.push', '0')
    gradesStore.adopt({ revision: 1, courses: [course('Frans', 14), course('Engels', 13)] })
  })
  afterEach(() => {
    setFeature('briefing', false)
    gradesStore.adopt({ revision: 0, courses: [] })
  })

  it('sends each new finding once, and only when switched on', async () => {
    const effects = { local: vi.fn(async () => {}), phones: vi.fn(async () => {}) }
    gradesStore.adopt({ revision: 2, courses: [course('Frans', 14), course('Engels', 13), course('Wiskunde', 8)] })
    expect(await fireNotables(effects)).toBe(0)

    setNotablePush(true)
    // What was notable when switching on counts as seen.
    expect(await fireNotables(effects)).toBe(0)

    gradesStore.adopt({ revision: 3, courses: [course('Frans', 14), course('Engels', 13), course('Wiskunde', 7)] })
    expect(await fireNotables(effects)).toBe(1)
    expect(effects.local).toHaveBeenCalledWith('Wiskunde staat duidelijk lager', expect.stringMatching(/7\/20/), 'notable:grade:Wiskunde:7')
    expect(effects.phones).toHaveBeenCalledTimes(1)
    expect(await fireNotables(effects)).toBe(0)
  })
})
