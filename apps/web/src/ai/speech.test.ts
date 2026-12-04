import { afterEach, describe, expect, it, vi } from 'vitest'
import { speak, startListening, usableEngine } from './speech'

class FakeRecognition {
  static last: FakeRecognition | null = null
  lang = ''
  continuous = false
  interimResults = true
  onresult: ((e: unknown) => void) | null = null
  onerror: ((e: { error: string }) => void) | null = null
  onend: (() => void) | null = null
  started = false
  constructor() {
    FakeRecognition.last = this
  }
  start() {
    this.started = true
  }
  stop() {
    this.onresult?.({ results: [Object.assign([{ transcript: 'herinner me morgen' }], { isFinal: true }), Object.assign([{ transcript: ' om negen uur' }], { isFinal: true })] })
    this.onend?.()
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('usableEngine', () => {
  it('uses the browser when Whisper is not possible here, and nothing in alleen lokaal', () => {
    expect(usableEngine({ engine: 'whisper', readAloud: false, voice: null }, false).engine).toBeNull()
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
    expect(usableEngine({ engine: 'whisper', readAloud: false, voice: null }, false).engine).toBe('browser')
    expect(usableEngine({ engine: 'browser', readAloud: false, voice: null }, false).engine).toBe('browser')
    const local = usableEngine({ engine: 'browser', readAloud: false, voice: null }, true)
    expect(local.engine).toBeNull()
    expect(local.why).toMatch(/Alleen lokaal/)
  })
})

describe('listening with the browser', () => {
  it('listens in Dutch and gives the whole sentence', async () => {
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
    const listening = await startListening('browser')
    expect(FakeRecognition.last?.lang).toBe('nl-BE')
    expect(FakeRecognition.last?.started).toBe(true)
    expect(await listening.stop()).toBe('herinner me morgen om negen uur')
  })
})

describe('speak', () => {
  it('reads plain text with a Dutch voice', () => {
    const spoken: Array<{ text: string; lang: string; voice: unknown }> = []
    const voice = { lang: 'nl-NL', name: 'Frank' }
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      lang = ''
      voice: unknown = null
      constructor(public text: string) {}
    })
    vi.stubGlobal('speechSynthesis', {
      cancel: vi.fn(),
      getVoices: () => [{ lang: 'en-US', name: 'Sam' }, voice],
      speak: (u: { text: string; lang: string; voice: unknown }) => spoken.push(u),
    })
    speak('**Klaar!** Zie [de Agenda](https://x.be)')
    expect(spoken).toEqual([expect.objectContaining({ text: 'Klaar! Zie de Agenda', lang: 'nl-BE', voice })])
  })
})
