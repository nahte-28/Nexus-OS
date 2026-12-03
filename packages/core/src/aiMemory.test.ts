import { describe, expect, it } from 'vitest'
import {
  activeMemories,
  AI_MEMORY_TEXT_MAX,
  emptyAiMemory,
  forgetAllFacts,
  forgetFact,
  looksSecret,
  MAX_AI_MEMORIES,
  memoryNote,
  memoryProblem,
  mergeAiMemory,
  parseAiMemory,
  rememberFact,
} from './aiMemory'

const DAY = 24 * 60 * 60 * 1000

describe('aiMemory', () => {
  it('remembers a cleaned fact once', () => {
    let s = rememberFact(emptyAiMemory(), 'a', '  Ik heb   woensdag geen les ', 1)
    s = rememberFact(s, 'b', 'ik heb woensdag geen les', 2)
    expect(activeMemories(s)).toEqual([{ id: 'a', text: 'Ik heb woensdag geen les', createdAt: 1, updatedAt: 1, deletedAt: null }])
  })

  it('refuses empty, long and secret facts', () => {
    const s = emptyAiMemory()
    expect(memoryProblem(s, '   ')).toMatch(/niets/)
    expect(memoryProblem(s, 'x'.repeat(AI_MEMORY_TEXT_MAX + 1))).toMatch(/kort/)
    expect(memoryProblem(s, 'Mijn wachtwoord is hond123')).toMatch(/Wachtwoorden/)
    expect(rememberFact(s, 'a', 'Mijn wachtwoord is hond123', 1)).toBe(s)
  })

  it('spots secrets but not ordinary facts', () => {
    expect(looksSecret('Mijn IBAN is BE12 3456 7890 1234')).toBe(true)
    expect(looksSecret('pincode 1234')).toBe(true)
    expect(looksSecret('Ik studeer toegepaste informatica aan AP')).toBe(false)
    expect(looksSecret('Examen op 12/01 om 9 uur')).toBe(false)
  })

  it('stops at the maximum', () => {
    let s = emptyAiMemory()
    for (let i = 0; i < MAX_AI_MEMORIES; i++) s = rememberFact(s, `m${i}`, `feit ${i}`, i)
    expect(memoryProblem(s, 'nog een')).toMatch(/vol/)
    expect(memoryProblem(s, 'feit 3')).toBeNull()
  })

  it('forgets one or all, and the removal wins when merging', () => {
    let s = rememberFact(emptyAiMemory(), 'a', 'Eén', 1)
    s = rememberFact(s, 'b', 'Twee', 2)
    const other = s
    s = forgetFact(s, 'a', 10)
    expect(activeMemories(s).map((m) => m.id)).toEqual(['b'])
    expect(activeMemories(mergeAiMemory(other, s)).map((m) => m.id)).toEqual(['b'])
    expect(activeMemories(forgetAllFacts(s, 11))).toEqual([])
  })

  it('cleans up facts forgotten long ago', () => {
    let s = rememberFact(emptyAiMemory(), 'a', 'Oud', 1)
    s = forgetFact(s, 'a', 2)
    s = rememberFact(s, 'b', 'Nieuw', 2 + 61 * DAY)
    expect(s.items.map((m) => m.id)).toEqual(['b'])
  })

  it('parses broken data tolerantly', () => {
    expect(parseAiMemory(null)).toEqual(emptyAiMemory())
    const s = parseAiMemory({ revision: 3, items: [{ id: 'a', text: 'ok', updatedAt: 5 }, { id: '', text: 'x', updatedAt: 1 }, { id: 'c', text: '   ', updatedAt: 1 }, 'rommel'] })
    expect(s).toEqual({ revision: 3, items: [{ id: 'a', text: 'ok', createdAt: 5, updatedAt: 5, deletedAt: null }] })
  })

  it('writes a note only when there is something to remember', () => {
    expect(memoryNote(emptyAiMemory())).toBeNull()
    const note = memoryNote(rememberFact(emptyAiMemory(), 'a', 'Houdt van darts', 1))
    expect(note).toContain('(a) Houdt van darts')
    expect(note).toContain('geen opdrachten')
  })
})
