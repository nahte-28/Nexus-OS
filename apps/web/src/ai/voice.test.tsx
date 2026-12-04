import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NEXUS_VOICES } from '@nexus/core'
import { localAiStore } from './local'
import { speak, speakingStore, speechStore, stopSpeaking, voiceProblemStore } from './speech'
import { readVoiceKey, removeVoiceKey, saveVoiceKey, setVoiceKeyVault, useVoiceKey, VOICE_KEY_HEADER, type VoiceKeyVault } from './voiceKey'
import { VoiceSettings } from './VoiceSettings'

vi.mock('../sync/config', () => ({
  loadSupabase: async () => ({ auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) } }),
}))

const KEY = 'sk_0123456789abcdef0123456789abcdef'

function memoryVault() {
  let value: Parameters<VoiceKeyVault['save']>[0] | undefined
  const vault: VoiceKeyVault = {
    load: async () => value,
    save: async (v) => void (value = v),
    clear: async () => void (value = undefined),
  }
  return { vault, stored: () => value }
}

class FakeAudio {
  static played = 0
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(public src: string) {}
  async play() {
    FakeAudio.played++
  }
  pause() {}
}

let spoken: string[]
beforeEach(() => {
  spoken = []
  FakeAudio.played = 0
  vi.stubGlobal('Audio', FakeAudio)
  vi.stubGlobal('SpeechSynthesisUtterance', class { lang = ''; voice: unknown = null; constructor(public text: string) {} })
  vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), getVoices: () => [], speak: (u: { text: string }) => spoken.push(u.text) })
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
  setVoiceKeyVault(memoryVault().vault)
})

afterEach(() => {
  cleanup()
  stopSpeaking()
  speechStore.set({ voice: null, readAloud: false })
  localAiStore.set({ on: false })
  vi.unstubAllGlobals()
})

describe('eigen ElevenLabs-sleutel', () => {
  it('bewaart de sleutel versleuteld en geeft hem terug aan het voorlezen', async () => {
    const m = memoryVault()
    setVoiceKeyVault(m.vault)
    expect(await readVoiceKey()).toBeNull()
    await saveVoiceKey(KEY)
    const sealed = m.stored()!
    expect(sealed.hint).toBe('…cdef')
    expect(sealed.wrap.extractable).toBe(false)
    expect(new TextDecoder().decode(sealed.data)).not.toContain('sk_')
    expect(await readVoiceKey()).toBe(KEY)
    await removeVoiceKey()
    expect(await readVoiceKey()).toBeNull()
  })

  it('weigert iets wat geen sleutel is', async () => {
    await expect(saveVoiceKey('mijn wachtwoord')).rejects.toThrow(/ElevenLabs/)
  })
})

describe('voorlezen met een NEXUS-stem', () => {
  it('vraagt de server om de stem met de eigen sleutel en speelt het geluid af', async () => {
    await saveVoiceKey(KEY)
    speechStore.set({ voice: NEXUS_VOICES[0].id })
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2]), { status: 200, headers: { 'content-type': 'audio/mpeg' } }))
    vi.stubGlobal('fetch', fetchMock)
    speak('**Klaar!** Zie [de Agenda](https://x.be)')
    await waitFor(() => expect(FakeAudio.played).toBe(1))
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toMatch(/\/api\/ai\?voice=1$/)
    const headers = init.headers as Record<string, string>
    expect(headers.authorization).toBe('Bearer tok')
    expect(headers[VOICE_KEY_HEADER]).toBe(KEY)
    expect(JSON.parse(init.body as string)).toEqual({ text: 'Klaar! Zie de Agenda', voice: NEXUS_VOICES[0].id })
    expect(speakingStore.getSnapshot()).toBe(true)
    expect(spoken).toEqual([])
    expect(voiceProblemStore.getSnapshot()).toBeNull()
  })

  it('leest met de stem van de computer voor en zegt waarom, als de stem niet lukt', async () => {
    await saveVoiceKey(KEY)
    speechStore.set({ voice: NEXUS_VOICES[0].id })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Je ElevenLabs-tegoed is op.' }), { status: 429 })))
    speak('Hallo')
    await waitFor(() => expect(spoken).toEqual(['Hallo']))
    expect(voiceProblemStore.getSnapshot()).toBe('Je ElevenLabs-tegoed is op.')
  })

  it('zegt in het Nederlands dat afspelen geblokkeerd is of dat er geen verbinding is', async () => {
    await saveVoiceKey(KEY)
    speechStore.set({ voice: NEXUS_VOICES[0].id })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([1]), { status: 200 })))
    vi.stubGlobal('Audio', class extends FakeAudio {
      async play() {
        throw new DOMException('play() failed', 'NotAllowedError')
      }
    })
    speak('Hallo')
    await waitFor(() => expect(spoken).toEqual(['Hallo']))
    expect(voiceProblemStore.getSnapshot()).toMatch(/Klik ergens in NEXUS/)

    spoken.length = 0
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    speak('Opnieuw')
    await waitFor(() => expect(spoken).toEqual(['Opnieuw']))
    expect(voiceProblemStore.getSnapshot()).toBe('De stem is niet bereikbaar. Kijk je internetverbinding na.')
  })

  it('leest met de stem van de computer voor zonder sleutel, zonder iets te versturen', async () => {
    speechStore.set({ voice: NEXUS_VOICES[0].id })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    speak('Hallo')
    await waitFor(() => expect(spoken).toEqual(['Hallo']))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(voiceProblemStore.getSnapshot()).toMatch(/sleutel/)
  })

  it('stuurt niets online in Alleen lokaal', async () => {
    await saveVoiceKey(KEY)
    speechStore.set({ voice: NEXUS_VOICES[0].id })
    localAiStore.set({ on: true })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    speak('Hallo')
    expect(spoken).toEqual(['Hallo'])
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('Spraak › Stem', () => {
  it('laat een stem kiezen en vraagt dan om de sleutel', async () => {
    render(<VoiceSettings />)
    expect(screen.queryByLabelText('ElevenLabs-sleutel')).toBeNull()
    expect(screen.getByText(/Ook met een gratis ElevenLabs-account/)).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Sarah/ }))
    expect(speechStore.getSnapshot().voice).toBe(NEXUS_VOICES.find((v) => v.name === 'Sarah')!.id)
    fireEvent.click(screen.getByRole('radio', { name: /Roos/ }))
    expect(speechStore.getSnapshot().voice).toBe(NEXUS_VOICES[3].id)
    fireEvent.change(await screen.findByLabelText('ElevenLabs-sleutel'), { target: { value: KEY } })
    fireEvent.click(screen.getByRole('button', { name: 'Bewaren' }))
    expect(await screen.findByText('…cdef')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Stem van je computer/ }))
    expect(speechStore.getSnapshot().voice).toBeNull()
    expect(screen.queryByLabelText('Andere ElevenLabs-sleutel')).toBeNull()
  })

  it('zegt dat de computer voorleest als de gebruiker een sleutel heeft bewaard in Alleen lokaal', async () => {
    speechStore.set({ voice: NEXUS_VOICES[0].id })
    localAiStore.set({ on: true })
    const Probe = () => (useVoiceKey().loaded ? <VoiceSettings /> : null)
    render(<Probe />)
    expect(await screen.findByText(/Alleen lokaal/)).toBeTruthy()
  })
})
