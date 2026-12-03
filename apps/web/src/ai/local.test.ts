import { afterEach, describe, expect, it, vi } from 'vitest'
import { AI_SYSTEM_PROMPT } from '@nexus/core'
import { chooseTransport, listOllamaModels, localAiStore, ollamaTransport } from './local'
import type { Transport } from './session'

/** A streamed Ollama answer, cut at awkward places like a real network does. */
function streamOf(text: string, cuts = [7, 40]): Response {
  const parts: string[] = []
  let at = 0
  for (const c of cuts) {
    parts.push(text.slice(at, c))
    at = c
  }
  parts.push(text.slice(at))
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const p of parts) controller.enqueue(new TextEncoder().encode(p))
      controller.close()
    },
  })
  return new Response(body, { status: 200 })
}

const settings = () => ({ on: true, url: 'http://127.0.0.1:11434', model: 'qwen3' })

afterEach(() => {
  vi.unstubAllGlobals()
  localAiStore.set({ on: false })
})

describe('ollamaTransport', () => {
  it('sends the NEXUS AI prompt and the allowed actions, and streams the answer back', async () => {
    const lines = [
      '{"model":"qwen3","message":{"role":"assistant","content":"Ik zoek"},"done":false}',
      '{"model":"qwen3","message":{"role":"assistant","content":"","tool_calls":[{"function":{"name":"search_notes","arguments":{"query":"Linux"}}}]},"done":false}',
      '{"model":"qwen3","message":{"role":"assistant","content":""},"done":true,"prompt_eval_count":12,"eval_count":3}',
    ].join('\n')
    const fetchMock = vi.fn(async () => streamOf(lines))
    vi.stubGlobal('fetch', fetchMock)
    const events: unknown[] = []
    await ollamaTransport(settings)([{ role: 'user', content: 'Zoek Linux' }], (e) => events.push(e), ['search_notes'])

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('http://127.0.0.1:11434/api/chat')
    const sent = JSON.parse(init.body as string) as { model: string; messages: Array<{ role: string; content: string }>; tools: Array<{ function: { name: string } }> }
    expect(sent.model).toBe('qwen3')
    expect(sent.messages[0]).toEqual({ role: 'system', content: AI_SYSTEM_PROMPT })
    expect(sent.tools.map((t) => t.function.name)).toEqual(['search_notes'])

    expect(events[0]).toEqual({ type: 'text', text: 'Ik zoek' })
    const done = events.at(-1) as { type: string; message: { stop_reason: string; content: Array<{ type: string; name?: string }> } }
    expect(done.type).toBe('done')
    expect(done.message.stop_reason).toBe('tool_use')
    expect(done.message.content.map((b) => b.name ?? b.type)).toEqual(['text', 'search_notes'])
  })

  it('says how to fix it when Ollama cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(ollamaTransport(settings)([{ role: 'user', content: 'hoi' }], () => {})).rejects.toThrow('OLLAMA_ORIGINS')
  })

  it('names the missing model', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'model "qwen3" not found' }), { status: 404 })))
    await expect(ollamaTransport(settings)([{ role: 'user', content: 'hoi' }], () => {})).rejects.toThrow('ollama pull qwen3')
  })

  it('never sends to another computer', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(ollamaTransport(() => ({ on: true, url: 'https://ollama.example.com', model: 'm' }))([{ role: 'user', content: 'hoi' }], () => {})).rejects.toThrow(
      'deze computer',
    )
    expect(await listOllamaModels('http://10.0.0.5:11434')).toMatch('deze computer')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('chooseTransport', () => {
  it('uses the server, or Ollama once "alleen lokaal" is on', async () => {
    const server = vi.fn<Transport>(async () => {})
    const local = vi.fn<Transport>(async () => {})
    const transport = chooseTransport(server, local)
    await transport([{ role: 'user', content: 'a' }], () => {})
    localAiStore.set({ on: true })
    await transport([{ role: 'user', content: 'b' }], () => {})
    expect(server).toHaveBeenCalledTimes(1)
    expect(local).toHaveBeenCalledTimes(1)
  })
})

describe('lokaal eerst, anders de cloud', () => {
  const done = { type: 'done', message: { role: 'assistant', content: [], stop_reason: 'end_turn', model: 'm', usage: { input_tokens: 0, output_tokens: 0 } } } as never

  it('asks the server when Ollama cannot answer, and says so', async () => {
    localAiStore.set({ on: true, fallback: true })
    const server = vi.fn<Transport>(async (_m, onEvent) => onEvent(done))
    const local = vi.fn<Transport>(async () => {
      throw new Error('Ollama is niet bereikbaar op http://127.0.0.1:11434. Start Ollama.')
    })
    const events: string[] = []
    await chooseTransport(server, local)([{ role: 'user', content: 'a' }], (e) => events.push(e.type === 'notice' ? e.text : e.type))
    expect(server).toHaveBeenCalledTimes(1)
    expect(events).toEqual(['Lokaal lukte niet (Ollama is niet bereikbaar op http://127.0.0.1:11434.), dus deze vraag ging naar de cloud.', 'done'])
  })

  it('keeps the answer of Ollama once it started, and stays local without the fallback', async () => {
    const server = vi.fn<Transport>(async () => {})
    localAiStore.set({ on: true, fallback: true })
    const halfway = vi.fn<Transport>(async (_m, onEvent) => {
      onEvent({ type: 'text', text: 'Hal' })
      throw new Error('afgebroken')
    })
    await expect(chooseTransport(server, halfway)([{ role: 'user', content: 'a' }], () => {})).rejects.toThrow('afgebroken')
    localAiStore.set({ fallback: false })
    const broken = vi.fn<Transport>(async () => {
      throw new Error('stuk')
    })
    await expect(chooseTransport(server, broken)([{ role: 'user', content: 'a' }], () => {})).rejects.toThrow('stuk')
    expect(server).not.toHaveBeenCalled()
  })
})

describe('the notice in the chat', () => {
  it('shows that a question went to the cloud', async () => {
    const { AssistantSession } = await import('./session')
    localAiStore.set({ on: true, fallback: true })
    const server: Transport = async (_m, onEvent) =>
      onEvent({ type: 'done', message: { role: 'assistant', content: [{ type: 'text', text: 'Hallo' }], stop_reason: 'end_turn', model: 'm', usage: { input_tokens: 1, output_tokens: 1 } } as never })
    const local: Transport = async () => {
      throw new Error('Ollama kent het model "qwen3" niet. Kies een ander model.')
    }
    const session = new AssistantSession(chooseTransport(server, local), () => ({ now: Date.now }) as never)
    await session.send('Hoi')
    expect(session.getSnapshot().items.map((i) => (i.kind === 'notice' ? i.text : i.kind))).toEqual([
      'user',
      'Lokaal lukte niet (Ollama kent het model "qwen3" niet.), dus deze vraag ging naar de cloud.',
      'assistant',
    ])
  })
})
