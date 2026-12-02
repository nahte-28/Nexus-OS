import { describe, expect, it, vi } from 'vitest'
import { createDictation, type DictationDeps } from './dictation'

function setup(said = 'euh dit is een test', ready = true) {
  const typed: string[] = []
  const told: string[] = []
  const tones: string[] = []
  const cancel = vi.fn()
  const deps: DictationDeps = {
    ready: () => ready,
    listen: async () => ({ stop: async () => said, cancel }),
    type: async (text) => void typed.push(text),
    tone: (kind) => void tones.push(kind),
    tell: (message) => void told.push(message),
  }
  return { dictation: createDictation(deps), typed, told, tones }
}

describe('dicteren in elke app', () => {
  it('first press listens, second press types the cleaned text', async () => {
    const { dictation, typed, tones } = setup()
    await dictation.press()
    expect(dictation.phase()).toBe('listening')
    await dictation.press()
    expect(typed).toEqual(['Dit is een test'])
    expect(tones).toEqual(['start', 'stop'])
    expect(dictation.phase()).toBe('idle')
  })

  it('types nothing and says so when nothing was heard', async () => {
    const { dictation, typed, told } = setup(' ehm ')
    await dictation.press()
    await dictation.press()
    expect(typed).toEqual([])
    expect(told[0]).toMatch(/hoorde niets/)
  })

  it('asks for Whisper first when it is not chosen', async () => {
    const { dictation, told } = setup('hallo', false)
    await dictation.press()
    expect(dictation.phase()).toBe('idle')
    expect(told[0]).toMatch(/Whisper/)
  })

  it('reports a failure to type and is ready again', async () => {
    const { dictation, told } = setup('hallo')
    const failing = createDictation({
      ready: () => true,
      listen: async () => ({ stop: async () => 'hallo', cancel() {} }),
      type: async () => {
        throw new Error('Windows liet NEXUS niet typen')
      },
      tone() {},
      tell: (m) => void told.push(m),
    })
    await failing.press()
    await failing.press()
    expect(told).toEqual(['Windows liet NEXUS niet typen'])
    expect(failing.phase()).toBe('idle')
    expect(dictation.phase()).toBe('idle')
  })
})
