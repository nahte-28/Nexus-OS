import { emptyFinance, emptyHabits, type FinanceState } from '@nexus/core'
import { describe, expect, it } from 'vitest'
import { TOOL_SPECS, type ToolContext } from './tools'

const now = new Date(2026, 9, 28, 12, 0).getTime()

function ctxWith(data?: ToolContext['data']): ToolContext {
  return { now: () => now, data } as unknown as ToolContext
}

const data: ToolContext['data'] = {
  grades: async () => ({ revision: 1, courses: [{ id: 'a', name: 'Wiskunde', credits: 6, target: 10, updatedAt: 1, deletedAt: null, parts: [{ id: 'p', name: 'Examen', weight: 100, score: 14, max: 20 }] }] }),
  habits: async () => emptyHabits(),
  focus: async () => [{ at: now - 3_600_000, minutes: 25, task: 'Verslag' }],
  finance: async () => ({
    ...emptyFinance(),
    transactions: [{ id: 't', kind: 'expense', amount: 1250, category: 'Uitgaan', note: 'Geheime omschrijving', date: '2026-10-10', subscriptionId: null, createdAt: 0, updatedAt: 1, deletedAt: null }],
  }) as FinanceState,
}

describe('Vraag het aan je data (tools)', () => {
  it('are read-only and only offered when the data is there', () => {
    for (const name of ['read_grades', 'read_habits', 'read_focus', 'read_finance']) {
      expect(TOOL_SPECS[name].readOnly).toBe(true)
      expect(TOOL_SPECS[name].available?.(ctxWith())).toBe(false)
      expect(TOOL_SPECS[name].available?.(ctxWith(data))).toBe(true)
    }
  })

  it('read the data on this device', async () => {
    const ctx = ctxWith(data)
    expect(JSON.parse(await TOOL_SPECS.read_grades.run({}, ctx)).vakken[0]).toMatchObject({ vak: 'Wiskunde', status: 'passed' })
    expect(await TOOL_SPECS.read_habits.run({}, ctx)).toMatch(/nog geen gewoontes/)
    expect(JSON.parse(await TOOL_SPECS.read_focus.run({ weeks: 1 }, ctx)).perTaak).toEqual([{ taak: 'Verslag', minuten: 25 }])
    const finance = await TOOL_SPECS.read_finance.run({ month: '2026-10' }, ctx)
    expect(finance).toMatch(/Uitgaan: €12\.50/)
    expect(finance).not.toMatch(/Geheime omschrijving/)
  })

  it('check their input', () => {
    const ctx = ctxWith(data)
    expect(TOOL_SPECS.read_focus.validate({ weeks: 13 }, ctx)).toMatch(/tussen 1 en 12/)
    expect(TOOL_SPECS.read_habits.validate({}, ctx)).toBeNull()
    expect(TOOL_SPECS.read_finance.validate({ month: '2026-13' }, ctx)).toMatch(/YYYY-MM/)
    expect(TOOL_SPECS.read_finance.validate({ month: '2026-10' }, ctx)).toBeNull()
    expect(TOOL_SPECS.read_finance.describe({ month: '2026-10' })).toMatch(/oktober 2026/)
    // An invalid month must not throw before validate can answer.
    expect(TOOL_SPECS.read_finance.describe({ month: 'november 2026' })).toMatch(/deze maand/)
    expect(TOOL_SPECS.read_finance.validate({ month: 'november 2026' }, ctx)).toMatch(/YYYY-MM/)
  })
})
