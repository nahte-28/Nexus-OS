import { describe, expect, it } from 'vitest'
import { capRecording, cleanDictation, heardLine, isWakePhrase, WAKE_GRAMMAR, speechEnded, parseSpeechSettings, resampleTo16k, speakable, SPEECH_DEFAULTS, toMono, WHISPER_RATE } from './speech'
import { NEXUS_VOICES } from './voices'

describe('speech settings', () => {
  it('defaults to Whisper without reading aloud, and keeps valid choices', () => {
    expect(parseSpeechSettings(null)).toEqual(SPEECH_DEFAULTS)
    expect(parseSpeechSettings({ engine: 'browser', readAloud: true })).toEqual({ engine: 'browser', readAloud: true, voice: null })
    expect(parseSpeechSettings({ engine: 'cloud', readAloud: 'ja' })).toEqual(SPEECH_DEFAULTS)
    expect(parseSpeechSettings({ voice: NEXUS_VOICES[1].id }).voice).toBe(NEXUS_VOICES[1].id)
    expect(parseSpeechSettings({ voice: 'zomaar-een-stem' }).voice).toBeNull()
  })
})

describe('audio for Whisper', () => {
  it('mixes channels into mono', () => {
    expect([...toMono([new Float32Array([1, 0]), new Float32Array([0, 1])])]).toEqual([0.5, 0.5])
    expect(toMono([])).toHaveLength(0)
  })

  it('resamples 48 kHz to 16 kHz', () => {
    const second = new Float32Array(48_000).map((_, i) => Math.sin(i / 10))
    const out = resampleTo16k(second, 48_000)
    expect(out).toHaveLength(WHISPER_RATE)
    expect(out[1]).toBeCloseTo(second[3], 5)
    const same = new Float32Array(10)
    expect(resampleTo16k(same, WHISPER_RATE)).toBe(same)
  })

  it('caps a recording at 60 seconds', () => {
    expect(capRecording(new Float32Array(WHISPER_RATE * 70))).toHaveLength(WHISPER_RATE * 60)
    expect(capRecording(new Float32Array(10))).toHaveLength(10)
  })
})

describe('speakable', () => {
  it('reads an answer without markdown, links, code or emoji', () => {
    const md = '## Je dag\n- **Linux** om 9u 📚\n- Zie [de Agenda](https://nexus.example/agenda)\n\n```js\nconsole.log(1)\n```\nKlaar `nu`!'
    expect(speakable(md)).toBe('Je dag Linux om 9u Zie de Agenda Klaar nu!')
  })
})

describe('cleanDictation', () => {
  it('drops filler sounds and keeps the sentence', () => {
    expect(cleanDictation(' euh ik kom, ehm, morgen om negen uur.')).toBe('Ik kom morgen om negen uur.')
    expect(cleanDictation('dat is uhm goed')).toBe('Dat is goed')
  })

  it('keeps real words that start like a filler', () => {
    expect(cleanDictation('een hummus en een ehbo-kit')).toBe('Een hummus en een ehbo-kit')
    expect(cleanDictation('Hmm dat is een uh hele hum')).toBe('Dat is een hele hum')
  })

  it("removes Whisper's notes and makes one line", () => {
    expect(cleanDictation('[muziek] hallo\nwereld (gelach)')).toBe('Hallo wereld')
  })

  it('is empty when nothing was said', () => {
    expect(cleanDictation('  [stilte] euh ')).toBe('')
    expect(cleanDictation('...')).toBe('')
  })
})

describe('Hey NEXUS', () => {
  const heard = (text: string, conf = 1) => text.split(' ').map((word) => ({ word, conf }))

  it('wakes only on both words together', () => {
    expect(isWakePhrase(heard('hey nexus'))).toBe(true)
    expect(isWakePhrase(heard('[unk] hey nexus [unk]'))).toBe(true)
    expect(isWakePhrase(heard('[unk] nexus'))).toBe(false)
    expect(isWakePhrase(heard('hey'))).toBe(false)
    expect(isWakePhrase(heard('nexus hey'))).toBe(false)
    expect(isWakePhrase(heard('hey [unk] nexus'))).toBe(false)
    expect(isWakePhrase([])).toBe(false)
  })

  it('does not wake on a doubtful guess', () => {
    // What the model made of "the next is the weather in Texas" in CI (2026-12-03).
    const guess = [
      { word: 'hey', conf: 0.52 },
      { word: 'nexus', conf: 0.78 },
      { word: 'nexus', conf: 1 },
      { word: '[unk]', conf: 1 },
    ]
    expect(isWakePhrase(guess)).toBe(false)
    expect(isWakePhrase(heard('hey nexus', 0.95))).toBe(true)
    expect(isWakePhrase([{ word: 'hey', conf: 0.7 }, { word: 'nexus', conf: 0.79 }])).toBe(false)
    expect(isWakePhrase([{ word: 'hey', conf: 0.7 }, { word: 'nexus', conf: 0.8 }])).toBe(true)
  })

  it('wakes on a soft "nexus" only after a very sure "hey"', () => {
    expect(isWakePhrase([{ word: 'hey', conf: 0.95 }, { word: 'nexus', conf: 0.72 }])).toBe(true)
    expect(isWakePhrase([{ word: 'hey', conf: 0.85 }, { word: 'nexus', conf: 0.72 }])).toBe(false)
    expect(isWakePhrase([{ word: 'hey', conf: 0.95 }, { word: 'nexus', conf: 0.65 }])).toBe(false)
  })

  it('wakes on a sure "nexus" after a less sure "hey", as a Flemish "hey" often is', () => {
    expect(isWakePhrase([{ word: 'hey', conf: 0.62 }, { word: 'nexus', conf: 0.93 }])).toBe(true)
    expect(isWakePhrase([{ word: 'hey', conf: 1 }, { word: 'nexus', conf: 0.86 }])).toBe(true)
    expect(isWakePhrase([{ word: 'hey', conf: 0.4 }, { word: 'nexus', conf: 1 }])).toBe(false)
  })

  it('shows what it heard, with its certainty', () => {
    expect(heardLine([{ word: 'hey', conf: 0.62 }, { word: 'nexus', conf: 0.934 }, { word: '[unk]', conf: 1 }])).toBe('hey 62 % · nexus 93 % · … 100 %')
  })

  it('gives other speech somewhere to go besides the wake words', () => {
    expect(WAKE_GRAMMAR[0]).toBe('hey nexus')
    expect(WAKE_GRAMMAR).toContain('[unk]')
    expect(WAKE_GRAMMAR).toEqual(expect.arrayContaining(['next', 'texas']))
    // Only the wake phrase may contain "nexus", or a sound-alike could wake NEXUS on its own.
    expect(WAKE_GRAMMAR.filter((w) => w.includes('nexus'))).toEqual(['hey nexus'])
  })

  it('ends a question after a quiet moment, or when nobody speaks', () => {
    const start = 0
    const spoke = [
      { at: 500, rms: 0.1 },
      { at: 1500, rms: 0.08 },
      { at: 2000, rms: 0.001 },
    ]
    expect(speechEnded(spoke, 2000, { start })).toBe(false)
    expect(speechEnded(spoke, 2900, { start })).toBe(true)
    expect(speechEnded([{ at: 100, rms: 0.001 }], 3000, { start })).toBe(false)
    expect(speechEnded([{ at: 100, rms: 0.001 }], 7000, { start })).toBe(true)
    expect(speechEnded([{ at: 19_900, rms: 0.2 }], 20_000, { start })).toBe(true)
  })
})
