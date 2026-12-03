import { describe, expect, it } from 'vitest'
import {
  activeFacts,
  emptyAiMemory,
  factProblem,
  forgetAllFacts,
  forgetFact,
  MAX_FACTS,
  memoryNote,
  mergeAiMemory,
  parseAiMemory,
  relevantFacts,
  rememberFact,
} from './aiMemory'

describe('het geheugen van NEXUS AI', () => {
  it('keeps a fact once, and only refreshes the same fact said again', () => {
    let s = emptyAiMemory()
    const first = rememberFact(s, '  Ethan studeert   Elektronica-ICT ', 'a', 1)
    expect(first.known).toBe(false)
    s = first.state
    const again = rememberFact(s, 'ethan studeert elektronica ICT', 'b', 2)
    expect(again).toMatchObject({ id: 'a', known: true })
    expect(activeFacts(again.state)).toEqual([{ id: 'a', text: 'Ethan studeert Elektronica-ICT', createdAt: 1, updatedAt: 2, deletedAt: null }])
  })

  it('forgets one fact or everything, so the removal syncs', () => {
    let s = rememberFact(emptyAiMemory(), 'Houdt van korte antwoorden', 'a', 1).state
    s = rememberFact(s, 'Werkt in het weekend', 'b', 2).state
    const { state, forgotten } = forgetFact(s, 'a', 3)
    expect(forgotten?.text).toBe('Houdt van korte antwoorden')
    expect(activeFacts(state).map((f) => f.id)).toEqual(['b'])
    expect(state.facts.find((f) => f.id === 'a')).toMatchObject({ deletedAt: 3, updatedAt: 3 })
    expect(forgetFact(state, 'zz', 4).forgotten).toBeNull()
    expect(activeFacts(forgetAllFacts(state, 5))).toEqual([])
  })

  it('makes room by dropping the oldest fact past the limit', () => {
    let s = emptyAiMemory()
    for (let i = 0; i < MAX_FACTS + 1; i++) s = rememberFact(s, `feit nummer ${i}`, `f${i}`, i + 1).state
    const active = activeFacts(s)
    expect(active).toHaveLength(MAX_FACTS)
    expect(active.some((f) => f.id === 'f0')).toBe(false)
  })

  it('merges two devices: the newest edit of each fact wins, a removal included', () => {
    const base = rememberFact(emptyAiMemory(), 'Fietst naar school', 'a', 1).state
    const phone = forgetFact(base, 'a', 5).state
    const pc = rememberFact(base, 'Speelt darts', 'b', 3).state
    const merged = mergeAiMemory(pc, phone)
    expect(activeFacts(merged).map((f) => f.text)).toEqual(['Speelt darts'])
    expect(mergeAiMemory(phone, pc)).toEqual(merged)
  })

  it('reads old or broken data safely', () => {
    expect(parseAiMemory(null)).toEqual(emptyAiMemory())
    expect(parseAiMemory({ facts: [{ id: 'a', text: 'x'.repeat(500), createdAt: 1, updatedAt: 1 }, { id: 2 }], revision: 4 })).toEqual({
      facts: [{ id: 'a', text: 'x'.repeat(300), createdAt: 1, updatedAt: 1, deletedAt: null }],
      revision: 4,
    })
    expect(factProblem(' ')).toMatch(/leeg/)
    expect(factProblem('x'.repeat(301))).toMatch(/korter/)
    expect(factProblem('Heeft een RTX 5070 Ti')).toBeNull()
  })

  it('gives the facts that match the question first, and writes them as a note', () => {
    let s = rememberFact(emptyAiMemory(), 'Werkt op zaterdag in de winkel', 'a', 1).state
    s = rememberFact(s, 'Zijn laptop heeft 16 GB RAM', 'b', 2).state
    s = rememberFact(s, 'Houdt van korte antwoorden', 'c', 3).state
    expect(relevantFacts(s, 'Hoeveel RAM heeft mijn laptop?').map((f) => f.id)).toEqual(['b', 'c', 'a'])
    expect(relevantFacts(s, 'iets anders', 2).map((f) => f.id)).toEqual(['c', 'b'])
    expect(memoryNote([])).toBeNull()
    expect(memoryNote(relevantFacts(s, 'x', 1))).toContain('- (c) Houdt van korte antwoorden')
  })
})
