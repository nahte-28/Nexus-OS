import { afterEach, describe, expect, it, vi } from 'vitest'
import { NEXUS_VOICES } from '@nexus/core'
import { POST } from '../../../../api/ai'
import { voiceErrorText } from '../../../../api/_voice'

const KEY = 'sk_0123456789abcdef0123456789abcdef'
const request = (headers: Record<string, string> = {}, body: unknown = { text: 'Hallo', voice: NEXUS_VOICES[0].id }) =>
  new Request('https://nexus.test/api/ai?voice=1', { method: 'POST', headers, body: JSON.stringify(body) })
const signedIn = { authorization: 'Bearer good', 'x-nexus-tts-key': KEY }

function stubWorld(elevenlabs: (url: string, init: RequestInit) => Response) {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://abc.supabase.co')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    if (url.startsWith('https://abc.supabase.co')) {
      const auth = (init.headers as Record<string, string>).Authorization
      return auth === 'Bearer good' ? new Response(JSON.stringify({ email: 'ethan@example.com' })) : new Response('{}', { status: 401 })
    }
    return elevenlabs(url, init)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('voice endpoint (/api/ai?voice=1)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('asks for a key and a login first', async () => {
    stubWorld(() => new Response('', { status: 500 }))
    const noKey = await POST(request({ authorization: 'Bearer good' }))
    expect(noKey.status).toBe(400)
    expect((await noKey.json()).error).toContain('ElevenLabs-sleutel')
    expect((await POST(request({ 'x-nexus-tts-key': KEY }))).status).toBe(401)
    expect((await POST(request({ authorization: 'Bearer expired', 'x-nexus-tts-key': KEY }))).status).toBe(401)
  })

  it('only reads aloud with a NEXUS voice and some text', async () => {
    stubWorld(() => new Response('', { status: 500 }))
    expect((await POST(request(signedIn, { text: 'Hallo', voice: 'JBFqnCBsd6RMkjVDRZzb' }))).status).toBe(400)
    expect((await POST(request(signedIn, { text: '  ', voice: NEXUS_VOICES[0].id }))).status).toBe(400)
    expect((await POST(request(signedIn, { text: 'x'.repeat(30_000), voice: NEXUS_VOICES[0].id }))).status).toBe(413)
  })

  it('sends the text to the fixed ElevenLabs address with the own key, and returns the audio', async () => {
    const fetchMock = stubWorld(() => new Response(new Uint8Array([1, 2, 3]), { status: 200 }))
    const response = await POST(request(signedIn))
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('audio/mpeg')
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1, 2, 3])
    const [url, init] = fetchMock.mock.calls[1]
    expect(url).toBe(`https://api.elevenlabs.io/v1/text-to-speech/${NEXUS_VOICES[0].id}?output_format=mp3_44100_64`)
    expect((init.headers as Record<string, string>)['xi-api-key']).toBe(KEY)
    expect(JSON.parse(init.body as string)).toEqual({ text: 'Hallo', model_id: 'eleven_flash_v2_5', language_code: 'nl' })
  })

  it('says in Dutch what went wrong at ElevenLabs, without leaking the key', async () => {
    stubWorld(() => new Response(JSON.stringify({ detail: { status: 'paid_plan_required', message: 'Free users cannot use library voices via the API.' } }), { status: 402 }))
    const response = await POST(request(signedIn))
    const body = await response.json()
    expect(response.status).toBe(502)
    expect(body.error).toContain('betaald ElevenLabs-abonnement')
    expect(JSON.stringify(body)).not.toContain(KEY)
  })

  it('has a Dutch message per kind of error', () => {
    expect(voiceErrorText(401, null)).toContain('sleutel werkt niet')
    expect(voiceErrorText(429, { detail: { status: 'quota_exceeded' } })).toContain('tegoed')
    expect(voiceErrorText(404, { detail: { status: 'voice_not_found' } })).toContain('niet beschikbaar')
    expect(voiceErrorText(500, null)).toBe('ElevenLabs gaf een fout (500).')
  })
})
