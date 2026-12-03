import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { AI_PERSONALITY_DEFAULTS, fullAiContext } from '@nexus/core'
import { personalityStore } from './personality'
import { PersonalitySettings } from './PersonalitySettings'
import { AssistantSession, type Transport } from './session'
import type { ToolContext } from './tools'

afterEach(() => {
  cleanup()
  personalityStore.set(AI_PERSONALITY_DEFAULTS)
})

async function sent(): Promise<string> {
  let text = ''
  const transport: Transport = async (messages, onEvent) => {
    text = JSON.stringify(messages)
    onEvent({ type: 'done', message: { role: 'assistant', content: [{ type: 'text', text: 'Ok' }], stop_reason: 'end_turn', model: 'm', usage: { input_tokens: 1, output_tokens: 1 } } as never })
  }
  const ctx = { now: Date.now, personality: personalityStore.getSnapshot } as unknown as ToolContext
  await new AssistantSession(transport, () => ctx, { context: fullAiContext, log: vi.fn() }).send('Hoi')
  return text
}

describe('de persoonlijkheid van NEXUS AI', () => {
  it('lets you pick a style and a name, and sends them along with each question', async () => {
    expect(await sent()).not.toContain('Stijl van NEXUS AI')
    render(<PersonalitySettings />)
    fireEvent.click(screen.getByRole('radio', { name: /Butler/ }))
    const name = screen.getByRole('textbox', { name: 'Hoe NEXUS AI je noemt' })
    fireEvent.change(name, { target: { value: 'Ethan' } })
    fireEvent.blur(name)
    expect(personalityStore.getSnapshot()).toMatchObject({ style: 'butler', name: 'Ethan' })
    const text = await sent()
    expect(text).toContain('beleefde, kalme butler')
    expect(text).toContain('Spreek de gebruiker aan als Ethan.')
  })
})
