import { describe, expect, it } from 'vitest'
import { AI_SYSTEM_PROMPT, AI_TOOLS } from './aiTools'
import { localOllamaUrl, OllamaAnswer, ollamaModels, toOllamaChat, type AiMessage } from './ollama'

describe('localOllamaUrl', () => {
  it('accepts only Ollama on this computer', () => {
    expect(localOllamaUrl('http://127.0.0.1:11434')).toBe('http://127.0.0.1:11434')
    expect(localOllamaUrl(' http://localhost:11434/ ')).toBe('http://localhost:11434')
    expect(localOllamaUrl('http://[::1]:11434')).toBe('http://[::1]:11434')
    for (const bad of ['http://192.168.1.10:11434', 'https://ollama.example.com', 'http://127.0.0.1.evil.com', 'ftp://127.0.0.1', 'http://u:p@127.0.0.1:11434', 'http://127.0.0.1:11434/?x=1', 'geen url']) {
      expect(localOllamaUrl(bad)).toBeNull()
    }
  })
})

describe('toOllamaChat', () => {
  it('sends the same system prompt and actions as the server, as Ollama functions', () => {
    const req = toOllamaChat({ model: 'qwen3', system: AI_SYSTEM_PROMPT, messages: [{ role: 'user', content: 'Hallo' }], tools: AI_TOOLS.slice(0, 1) })
    expect(req.messages).toEqual([
      { role: 'system', content: AI_SYSTEM_PROMPT },
      { role: 'user', content: 'Hallo' },
    ])
    expect(req.stream).toBe(true)
    expect(req.tools?.[0]).toEqual({ type: 'function', function: { name: AI_TOOLS[0].name, description: AI_TOOLS[0].description, parameters: AI_TOOLS[0].input_schema } })
    expect(toOllamaChat({ model: 'm', system: 's', messages: [], tools: [] }).tools).toBeUndefined()
  })

  it('turns tool calls and their results into Ollama tool messages with the tool name', () => {
    const messages: AiMessage[] = [
      { role: 'user', content: [{ type: 'text', text: 'Zoek mijn notities over Linux' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'Even zoeken.' }, { type: 'tool_use', id: 't1', name: 'search_notes', input: { query: 'Linux' } }] },
      {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 't1', content: 'Linux-labo 3' },
          { type: 'tool_result', tool_use_id: 'onbekend', is_error: true, content: [{ type: 'text', text: 'geweigerd' }] },
        ],
      },
    ]
    expect(toOllamaChat({ model: 'm', system: 's', messages, tools: [] }).messages.slice(1)).toEqual([
      { role: 'user', content: 'Zoek mijn notities over Linux' },
      { role: 'assistant', content: 'Even zoeken.', tool_calls: [{ function: { name: 'search_notes', arguments: { query: 'Linux' } } }] },
      { role: 'tool', tool_name: 'search_notes', content: 'Linux-labo 3' },
      { role: 'tool', tool_name: '', content: 'Fout: geweigerd' },
    ])
  })
})

describe('OllamaAnswer', () => {
  it('streams text and ends like a server answer', () => {
    const pieces: string[] = []
    const a = new OllamaAnswer((t) => pieces.push(t))
    a.line('{"model":"qwen3","message":{"role":"assistant","content":"Hal"},"done":false}')
    a.line('{"model":"qwen3","message":{"role":"assistant","content":"lo!"},"done":false}')
    a.line('')
    a.line('{"model":"qwen3","message":{"role":"assistant","content":""},"done":true,"done_reason":"stop","prompt_eval_count":169,"eval_count":15}')
    expect(pieces).toEqual(['Hal', 'lo!'])
    expect(a.done).toBe(true)
    expect(a.result()).toEqual({
      role: 'assistant',
      content: [{ type: 'text', text: 'Hallo!' }],
      stop_reason: 'end_turn',
      model: 'ollama:qwen3',
      usage: { input_tokens: 169, output_tokens: 15 },
    })
  })

  it('turns tool calls into tool_use blocks with their own id, also with arguments as a string', () => {
    const a = new OllamaAnswer(() => {})
    a.line(
      '{"model":"qwen3","message":{"role":"assistant","content":"","tool_calls":[{"function":{"name":"search_notes","arguments":{"query":"Linux"}}},{"function":{"name":"create_note","arguments":"{\\"title\\":\\"T\\",\\"body\\":\\"B\\"}"}},{"function":{}}]},"done":false}',
    )
    a.line('{"model":"qwen3","message":{"role":"assistant","content":""},"done":true,"done_reason":"stop"}')
    const r = a.result()
    expect(r.stop_reason).toBe('tool_use')
    expect(r.content.map((b) => (b.type === 'tool_use' ? [b.name, b.input] : b.type))).toEqual([
      ['search_notes', { query: 'Linux' }],
      ['create_note', { title: 'T', body: 'B' }],
    ])
    const ids = r.content.map((b) => (b.type === 'tool_use' ? b.id : ''))
    expect(new Set(ids).size).toBe(2)
  })

  it("passes on Ollama's own error message", () => {
    const a = new OllamaAnswer(() => {})
    expect(() => a.line('{"error":"model \\"qwen3\\" not found, try pulling it first"}')).toThrow('not found')
  })
})

describe('ollamaModels', () => {
  it('reads the model names from /api/tags', () => {
    expect(ollamaModels({ models: [{ name: 'qwen3:latest' }, { name: 'llama3.1:8b' }, { nope: 1 }] })).toEqual(['llama3.1:8b', 'qwen3:latest'])
    expect(ollamaModels(null)).toEqual([])
  })
})
