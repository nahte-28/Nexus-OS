import { afterEach, describe, expect, it, vi } from 'vitest'
import { allowedEmails, checkMessages, pickTools, POST, TOOLS } from '../../../../api/ai'

const request = (headers: Record<string, string> = {}, body = { messages: [{ role: 'user', content: 'Hoi' }] }) =>
  new Request('https://nexus.test/api/ai', { method: 'POST', headers, body: JSON.stringify(body) })

describe('NEXUS AI endpoint', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('says what is missing before it is configured', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    const response = await POST(request())
    expect(response.status).toBe(503)
    expect((await response.json()).error).toContain('eigen AI-sleutel')
  })

  it('only serves logged-in accounts on the allow list', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-test')
    vi.stubEnv('NEXUS_AI_ALLOWED_EMAILS', ' Ethan@Example.com ')
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abc.supabase.co/rest/v1/')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const auth = (init.headers as Record<string, string>).Authorization
      if (auth === 'Bearer good') return new Response(JSON.stringify({ email: 'ethan@example.com' }))
      if (auth === 'Bearer other') return new Response(JSON.stringify({ email: 'iemand@example.com' }))
      return new Response('{}', { status: 401 })
    })
    vi.stubGlobal('fetch', fetchMock)

    expect((await POST(request())).status).toBe(401)
    expect((await POST(request({ authorization: 'Bearer expired' }))).status).toBe(401)
    expect((await POST(request({ authorization: 'Bearer other' }))).status).toBe(403)
    expect(fetchMock.mock.calls[0][0]).toBe('https://abc.supabase.co/auth/v1/user')
    expect((await POST(request({ authorization: 'Bearer good' }, { messages: [] } as never))).status).toBe(400)
  })

  it('lets any signed-in account use its own key, without the shared key', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    vi.stubEnv('NEXUS_AI_ALLOWED_EMAILS', '')
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abc.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => ((init.headers as Record<string, string>).Authorization === 'Bearer good' ? new Response(JSON.stringify({ email: 'bram@example.com' })) : new Response('{}', { status: 401 }))))
    const own = 'sk-ant-api03-' + 'a'.repeat(40)
    expect((await POST(request({ 'x-nexus-ai-key': 'geen-sleutel', authorization: 'Bearer good' }))).status).toBe(400)
    expect((await POST(request({ 'x-nexus-ai-key': own }))).status).toBe(401)
    expect((await POST(request({ 'x-nexus-ai-key': own, authorization: 'Bearer expired' }))).status).toBe(401)
    // Past the access check: an empty conversation is refused for its shape, not for the account.
    expect((await POST(request({ 'x-nexus-ai-key': own, authorization: 'Bearer good' }, { messages: [] } as never))).status).toBe(400)
  })

  it('checks the conversation shape', () => {
    expect(checkMessages([{ role: 'user', content: 'Hoi' }])).toBeNull()
    expect(checkMessages([{ role: 'assistant', content: 'Hoi' }])).not.toBeNull()
    expect(checkMessages([{ role: 'system', content: 'x' }])).not.toBeNull()
    expect(checkMessages('nee')).not.toBeNull()
    expect(allowedEmails('a@b.be, ,C@D.be')).toEqual(new Set(['a@b.be', 'c@d.be']))
  })

  it('offers only the actions the app allows, and all of them for older apps', () => {
    expect(pickTools(undefined)).toBe(TOOLS)
    expect(pickTools(['search_notes', 'nope', 3]).map((t) => t.name)).toEqual(['search_notes'])
    expect(pickTools([])).toEqual([])
  })
})

describe('NEXUS AI met Nemotron (NVIDIA)', () => {
  const nvidia = 'nvapi-' + 'k'.repeat(40)
  const base = (extra: Record<string, string> = {}) => ({ authorization: 'Bearer good', 'x-nexus-ai-provider': 'nemotron', ...extra })
  const sse = (...chunks: unknown[]) => chunks.map((c) => `data: ${typeof c === 'string' ? c : JSON.stringify(c)}\n\n`).join('')
  const stream = (text: string, cut = 7) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        const bytes = new TextEncoder().encode(text)
        // Chunks that split lines in the middle, as a real network does.
        for (let i = 0; i < bytes.length; i += cut) controller.enqueue(bytes.slice(i, i + cut))
        controller.close()
      },
    })
  const lines = async (response: Response) => (await response.text()).trim().split('\n').map((l) => JSON.parse(l) as { type: string; [k: string]: unknown })

  function stub(upstream: (init: RequestInit) => Response | Promise<Response>) {
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    vi.stubEnv('NEXUS_AI_ALLOWED_EMAILS', '')
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abc.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
    const calls: Array<{ url: string; init: RequestInit }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ url, init })
        if (url.startsWith('https://abc.supabase.co')) return (init.headers as Record<string, string>).Authorization === 'Bearer good' ? new Response(JSON.stringify({ email: 'bram@example.com' })) : new Response('{}', { status: 401 })
        return upstream(init)
      }),
    )
    return calls
  }
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('wil een NVIDIA-sleutel en een login, en geen Anthropic-sleutel of toelatingslijst', async () => {
    stub(() => new Response('', { status: 500 }))
    expect((await POST(request(base()))).status).toBe(400)
    expect((await POST(request(base({ 'x-nexus-nvidia-key': 'sk-ant-api03-' + 'a'.repeat(40) })))).status).toBe(400)
    expect((await POST(request({ 'x-nexus-ai-provider': 'nemotron', 'x-nexus-nvidia-key': nvidia }))).status).toBe(401)
    expect((await POST(request(base({ 'x-nexus-nvidia-key': nvidia, authorization: 'Bearer expired' })))).status).toBe(401)
    // Past the access check: an empty conversation is refused for its shape.
    expect((await POST(request(base({ 'x-nexus-nvidia-key': nvidia }), { messages: [] } as never))).status).toBe(400)
  })

  it('weigert een onbekende aanbieder in plaats van stilletjes Claude te nemen', async () => {
    stub(() => new Response('', { status: 500 }))
    expect((await POST(request({ authorization: 'Bearer good', 'x-nexus-ai-provider': 'gpt' }))).status).toBe(400)
  })

  it('vertaalt NVIDIA’s stream naar dezelfde regels als Claude, ook als chunks midden in een regel breken', async () => {
    const calls = stub(
      () =>
        new Response(
          stream(
            sse(
              { model: 'nvidia/nemotron', choices: [{ delta: { content: '' } }] },
              { choices: [{ delta: { reasoning_content: 'denken' } }] },
              { choices: [{ delta: { content: 'Ik stuur het ' } }] },
              { choices: [{ delta: { content: 'door.', tool_calls: [{ index: 0, id: 'c1', function: { name: 'send_to_phone', arguments: '{"title":"Sleu' } }] } }] },
              { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'tels"}' } }] }, finish_reason: 'tool_calls' }] },
              { choices: [], usage: { prompt_tokens: 20, completion_tokens: 5 } },
              '[DONE]',
            ),
          ),
        ),
    )
    const response = await POST(request(base({ 'x-nexus-nvidia-key': nvidia }), { messages: [{ role: 'user', content: 'Hoi' }], tools: ['send_to_phone'] } as never))
    expect(response.status).toBe(200)
    const out = await lines(response)
    expect(out.filter((e) => e.type === 'text').map((e) => e.text).join('')).toBe('Ik stuur het door.')
    const done = out.at(-1) as { type: string; message: { stop_reason: string; content: unknown[]; usage: unknown } }
    expect(done.type).toBe('done')
    expect(done.message.stop_reason).toBe('tool_use')
    expect(done.message.content).toEqual([
      { type: 'text', text: 'Ik stuur het door.' },
      { type: 'tool_use', id: 'c1', name: 'send_to_phone', input: { title: 'Sleutels' } },
    ])
    expect(done.message.usage).toEqual({ input_tokens: 20, output_tokens: 5 })

    const sent = calls.find((c) => c.url.includes('nvidia.com'))!
    expect(sent.url).toBe('https://integrate.api.nvidia.com/v1/chat/completions')
    expect((sent.init.headers as Record<string, string>).authorization).toBe(`Bearer ${nvidia}`)
    const body = JSON.parse(sent.init.body as string)
    expect(body.model).toBe('nvidia/nemotron-3-ultra-550b-a55b')
    expect(body.tools.map((t: { function: { name: string } }) => t.function.name)).toEqual(['send_to_phone'])
    expect(JSON.stringify(out)).not.toContain(nvidia)
  })

  it('geeft een afgekapt antwoord als fout, en nooit als uit te voeren actie', async () => {
    stub(() => new Response(stream(sse({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c', function: { name: 'create_note', arguments: '{"title":"t' } }] }, finish_reason: 'length' }] }, '[DONE]'))))
    const out = await lines(await POST(request(base({ 'x-nexus-nvidia-key': nvidia }))))
    expect(out.at(-1)?.type).toBe('error')
    expect(out.some((e) => e.type === 'done')).toBe(false)
  })

  it('vertaalt NVIDIA-fouten naar Nederlandse tekst zonder hun inhoud of je sleutel', async () => {
    for (const [status, text] of [[401, /NVIDIA-sleutel werkt niet/], [429, /Even te veel/], [503, /druk of is stuk/]] as const) {
      stub(() => new Response(`jouw sleutel ${nvidia} is slecht`, { status }))
      const out = await lines(await POST(request(base({ 'x-nexus-nvidia-key': nvidia }))))
      expect(out.at(-1)?.type).toBe('error')
      expect(String(out.at(-1)?.message)).toMatch(text)
      expect(JSON.stringify(out)).not.toContain(nvidia)
      vi.unstubAllGlobals()
    }
  })

  it('zegt dat NVIDIA niet bereikbaar is bij een netwerkfout', async () => {
    stub(() => {
      throw new TypeError('fetch failed')
    })
    const out = await lines(await POST(request(base({ 'x-nexus-nvidia-key': nvidia }))))
    expect(out.at(-1)).toEqual({ type: 'error', message: 'NVIDIA is niet bereikbaar.' })
  })

  it('laat de Windows-app de nieuwe headers meesturen', async () => {
    const { OPTIONS } = await import('../../../../api/ai')
    const response = OPTIONS(new Request('https://nexus.test/api/ai', { method: 'OPTIONS', headers: { origin: 'http://tauri.localhost' } }))
    const allowed = response.headers.get('Access-Control-Allow-Headers') ?? ''
    expect(allowed).toContain('x-nexus-ai-provider')
    expect(allowed).toContain('x-nexus-nvidia-key')
  })
})

describe('Nemotron-header op de andere AI-functies', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('opent cards, review, darts en study niet voor wie niet op de toelatingslijst staat', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-gedeeld')
    vi.stubEnv('NEXUS_AI_ALLOWED_EMAILS', 'ethan@example.com')
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abc.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ email: 'iemand@example.com' })))
    vi.stubGlobal('fetch', fetchMock)
    const headers = { authorization: 'Bearer good', 'x-nexus-ai-provider': 'nemotron', 'x-nexus-nvidia-key': 'nvapi-' + 'a'.repeat(30) }
    const { POST: cards } = await import('../../../../api/cards')
    const { POST: review } = await import('../../../../api/review')
    const { POST: darts } = await import('../../../../api/darts')
    const { POST: study } = await import('../../../../api/study')
    for (const post of [cards, review, darts, study]) {
      const response = await post(new Request('https://nexus.test/api/x', { method: 'POST', headers, body: '{}' }))
      expect(response.status).toBe(400)
    }
    // Nothing went to Anthropic or NVIDIA: not even the login was asked.
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
