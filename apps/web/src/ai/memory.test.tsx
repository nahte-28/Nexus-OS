import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { emptyAiMemory, fullAiContext } from '@nexus/core'
import { aiMemory, aiMemoryStore } from './memory'
import { AssistantSession, type Transport } from './session'
import { TOOL_SPECS, type ToolContext } from './tools'
import { AiContextSettings } from './AiPrivacy'

afterEach(() => {
  cleanup()
  aiMemoryStore.adopt(emptyAiMemory())
})

const ctx = { memory: aiMemory, now: Date.now } as unknown as ToolContext

describe('het geheugen in NEXUS AI', () => {
  it('remembers a fact once, refuses secrets, and forgets it again', async () => {
    expect(TOOL_SPECS.remember.describe({ fact: 'Ethan wil korte antwoorden' })).toBe('Onthouden: "Ethan wil korte antwoorden"')
    expect(TOOL_SPECS.remember.validate({ fact: 'Mijn wachtwoord is hunter2' }, ctx)).toMatch(/Wachtwoorden/)
    expect(TOOL_SPECS.remember.validate({ fact: ' ' }, ctx)).toMatch(/leeg/)
    const saved = await TOOL_SPECS.remember.run({ fact: 'Ethan wil korte antwoorden' }, ctx)
    const id = /\((.+)\)/.exec(saved)![1]
    expect(await TOOL_SPECS.remember.run({ fact: 'ethan wil korte antwoorden' }, ctx)).toBe(`Dat wist je al (${id}).`)
    expect(TOOL_SPECS.forget_fact.describe({ id }, ctx)).toBe('Vergeten: "Ethan wil korte antwoorden"')
    expect(await TOOL_SPECS.forget_fact.run({ id }, ctx)).toBe('Vergeten: "Ethan wil korte antwoorden".')
    expect(aiMemory.all()).toEqual([])
  })

  async function noteSent(memoryOn: boolean): Promise<string> {
    let text = ''
    const transport: Transport = async (messages, onEvent) => {
      text = JSON.stringify(messages)
      onEvent({ type: 'done', message: { role: 'assistant', content: [{ type: 'text', text: 'Ok' }] as never, stop_reason: 'end_turn', model: 'm', usage: { input_tokens: 1, output_tokens: 1 } } })
    }
    const s = new AssistantSession(transport, () => ctx, { context: () => ({ ...fullAiContext(), memory: memoryOn }), log: vi.fn() })
    await s.send('Hoeveel RAM heeft mijn laptop?')
    return text
  }

  it('gives what it remembers with the question, only when the memory is allowed', async () => {
    aiMemory.remember('Zijn laptop heeft 16 GB RAM')
    expect(await noteSent(true)).toContain('Zijn laptop heeft 16 GB RAM')
    expect(await noteSent(false)).not.toContain('16 GB RAM')
  })

  it('shows every fact and lets you forget one or everything', () => {
    aiMemory.remember('Werkt op zaterdag')
    aiMemory.remember('Speelt darts')
    render(<AiContextSettings />)
    fireEvent.click(screen.getByRole('button', { name: 'Vergeten: Werkt op zaterdag' }))
    expect(screen.queryByText('Werkt op zaterdag')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Alles vergeten' }))
    expect(aiMemory.all()).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Zeker? Alle 1 feiten vergeten' }))
    expect(aiMemory.all()).toEqual([])
    expect(screen.getByText(/Nog niets/)).toBeTruthy()
  })
})
