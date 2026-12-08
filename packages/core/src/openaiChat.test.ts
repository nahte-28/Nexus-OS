import { describe, expect, it } from 'vitest'
import { AI_SYSTEM_PROMPT, AI_TOOLS } from './aiTools'
import type { AiMessage } from './ollama'
import { AI_PROVIDER_HEADER, cleanNvidiaKey, NVIDIA_CHAT_URL, NVIDIA_KEY_HEADER, nvidiaKeyHint, OpenAiStream, parseProvider, toOpenAiChat } from './openaiChat'

const KEY = 'nvapi-' + 'x'.repeat(30) + 'a1b2'
const sse = (o: unknown) => `data: ${JSON.stringify(o)}`

describe('NVIDIA-sleutel en aanbieder', () => {
  it('herkent alleen een NVIDIA-sleutel', () => {
    expect(cleanNvidiaKey(`  ${KEY} `)).toBe(KEY)
    expect(cleanNvidiaKey('sk-ant-api03-' + 'x'.repeat(30))).toBeNull()
    expect(cleanNvidiaKey('nvapi-kort')).toBeNull()
    expect(nvidiaKeyHint(KEY)).toBe('nvapi-…a1b2')
  })
  it('kent twee aanbieders en valt terug op Claude', () => {
    expect(parseProvider('nemotron')).toBe('nemotron')
    expect(parseProvider('claude')).toBe('claude')
    expect(parseProvider('iets anders')).toBe('claude')
    expect(parseProvider(null)).toBe('claude')
    expect(AI_PROVIDER_HEADER).toBe('x-nexus-ai-provider')
    expect(NVIDIA_KEY_HEADER).toBe('x-nexus-nvidia-key')
    expect(NVIDIA_CHAT_URL).toBe('https://integrate.api.nvidia.com/v1/chat/completions')
  })
})

describe('toOpenAiChat', () => {
  it('stuurt dezelfde instructies en acties als Claude, als functies', () => {
    const req = toOpenAiChat({ model: 'm', system: AI_SYSTEM_PROMPT, messages: [{ role: 'user', content: 'Hallo' }], tools: AI_TOOLS.slice(0, 1) })
    expect(req.messages).toEqual([
      { role: 'system', content: AI_SYSTEM_PROMPT },
      { role: 'user', content: 'Hallo' },
    ])
    expect(req.stream).toBe(true)
    expect(req.stream_options).toEqual({ include_usage: true })
    expect(req.tools?.[0]).toEqual({ type: 'function', function: { name: AI_TOOLS[0].name, description: AI_TOOLS[0].description, parameters: AI_TOOLS[0].input_schema } })
    expect(toOpenAiChat({ model: 'm', system: 's', messages: [], tools: [] }).tools).toBeUndefined()
    expect(toOpenAiChat({ model: 'm', system: 's', messages: [], tools: [], maxTokens: 50 }).max_tokens).toBe(50)
  })

  it('koppelt elk toolresultaat aan de aanroep met hetzelfde id, ook bij twee aanroepen', () => {
    const messages: AiMessage[] = [
      { role: 'user', content: [{ type: 'text', text: 'Zoek en lees' }] },
      {
        role: 'assistant',
        content: [
          { type: 'text', text: 'Even kijken.' },
          { type: 'tool_use', id: 'a1', name: 'search_notes', input: { query: 'Linux' } },
          { type: 'tool_use', id: 'a2', name: 'list_reminders', input: {} },
        ],
      },
      {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 'a1', content: 'Linux-labo 3' },
          { type: 'tool_result', tool_use_id: 'a2', is_error: true, content: [{ type: 'text', text: 'geweigerd' }] },
        ],
      },
      { role: 'assistant', content: [{ type: 'tool_use', id: 'a3', name: 'list_agenda', input: undefined }] },
    ]
    expect(toOpenAiChat({ model: 'm', system: 's', messages, tools: [] }).messages.slice(1)).toEqual([
      { role: 'user', content: 'Zoek en lees' },
      {
        role: 'assistant',
        content: 'Even kijken.',
        tool_calls: [
          { id: 'a1', type: 'function', function: { name: 'search_notes', arguments: '{"query":"Linux"}' } },
          { id: 'a2', type: 'function', function: { name: 'list_reminders', arguments: '{}' } },
        ],
      },
      { role: 'tool', tool_call_id: 'a1', content: 'Linux-labo 3' },
      { role: 'tool', tool_call_id: 'a2', content: 'Fout: geweigerd' },
      { role: 'assistant', content: null, tool_calls: [{ id: 'a3', type: 'function', function: { name: 'list_agenda', arguments: '{}' } }] },
    ])
  })
})

describe('OpenAiStream', () => {
  it('streamt tekst en eindigt als een serverantwoord, met gebruik uit het laatste stukje', () => {
    const pieces: string[] = []
    const s = new OpenAiStream((t) => pieces.push(t))
    s.line(sse({ model: 'nvidia/nemotron', choices: [{ delta: { role: 'assistant', content: '' } }] }))
    s.line(sse({ choices: [{ delta: { reasoning_content: 'ik denk na' } }] }))
    s.line(sse({ choices: [{ delta: { content: 'Hal' } }] }))
    s.line(': keep-alive')
    s.line('')
    s.line(sse({ choices: [{ delta: { content: 'lo!' }, finish_reason: 'stop' }] }))
    s.line(sse({ choices: [], usage: { prompt_tokens: 12, completion_tokens: 3 } }))
    expect(s.done).toBe(false)
    s.line('data: [DONE]')
    expect(s.done).toBe(true)
    expect(pieces).toEqual(['Hal', 'lo!'])
    expect(s.result()).toEqual({
      role: 'assistant',
      content: [{ type: 'text', text: 'Hallo!' }],
      stop_reason: 'end_turn',
      model: 'nvidia:nvidia/nemotron',
      usage: { input_tokens: 12, output_tokens: 3 },
    })
  })

  it('voegt stukjes van een aanroep samen, per index, en houdt de volgorde', () => {
    const s = new OpenAiStream(() => {})
    s.line(sse({ choices: [{ delta: { tool_calls: [{ index: 1, id: 'call_b', function: { name: 'create_note', arguments: '' } }] } }] }))
    s.line(sse({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_a', function: { name: 'send_to_phone', arguments: '{"title":"Sleu' } }] } }] }))
    s.line(sse({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'tels"}' } }] } }] }))
    s.line(sse({ choices: [{ delta: { tool_calls: [{ index: 1, function: { arguments: '{"title":"t","body":"b"}' } }] }, finish_reason: 'tool_calls' }] }))
    const r = s.result()
    expect(r.stop_reason).toBe('tool_use')
    expect(r.content).toEqual([
      { type: 'tool_use', id: 'call_a', name: 'send_to_phone', input: { title: 'Sleutels' } },
      { type: 'tool_use', id: 'call_b', name: 'create_note', input: { title: 't', body: 'b' } },
    ])
  })

  it('verzint een id als de dienst er geen geeft, en slaat een aanroep zonder naam over', () => {
    const s = new OpenAiStream(() => {})
    s.line(sse({ choices: [{ delta: { tool_calls: [{ index: 0, function: { name: 'list_agenda' } }, { index: 1, function: { name: 'list_reminders' } }, { index: 2, function: { arguments: '{}' } }] }, finish_reason: 'tool_calls' }] }))
    const [a, b, ...rest] = s.result().content as Array<{ id: string; name: string; input: unknown }>
    expect(a.id).toMatch(/^nvidia_/)
    expect(a.id).not.toBe(b.id)
    expect([a.input, b.input]).toEqual([{}, {}])
    expect(rest).toEqual([])
  })

  it('voert nooit een afgekapt antwoord uit', () => {
    const cut = new OpenAiStream(() => {})
    cut.line(sse({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'x', function: { name: 'create_note', arguments: '{"title":"t","bo' } }] }, finish_reason: 'tool_calls' }] }))
    expect(() => cut.result()).toThrow(/niet compleet/)
    const long = new OpenAiStream(() => {})
    long.line(sse({ choices: [{ delta: { content: 'half' }, finish_reason: 'length' }] }))
    expect(() => long.result()).toThrow(/afgekapt/)
    const early = new OpenAiStream(() => {})
    early.line(sse({ choices: [{ delta: { content: 'half' } }] }))
    expect(() => early.result()).toThrow(/halverwege/)
    const array = new OpenAiStream(() => {})
    array.line(sse({ choices: [{ delta: { tool_calls: [{ index: 0, function: { name: 'list_agenda', arguments: '[1]' } }] }, finish_reason: 'tool_calls' }] }))
    expect(() => array.result()).toThrow(/niet compleet/)
  })

  it('leest data: met en zonder spatie, en negeert commentaar en lege stukken', () => {
    const s = new OpenAiStream(() => {})
    s.line('data:' + JSON.stringify({ choices: [{ delta: { content: 'a' }, finish_reason: 'stop' }] }))
    s.line(': ping')
    s.line('event: x')
    s.line('data: {kapot')
    expect(s.result().content).toEqual([{ type: 'text', text: 'a' }])
  })

  it('geeft de foutmelding van de dienst niet door', () => {
    const s = new OpenAiStream(() => {})
    expect(() => s.line(sse({ error: { message: 'jouw sleutel nvapi-abc staat hier' } }))).toThrow('De AI-dienst meldde een fout.')
    expect(() => s.line(sse({ error: 'stuk' }))).toThrow('De AI-dienst meldde een fout.')
  })
})
