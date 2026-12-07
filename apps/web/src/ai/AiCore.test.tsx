import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

const meter = vi.hoisted(() => ({ stop: vi.fn(), start: vi.fn() }))
vi.mock('./voiceMeter', () => ({
  meterVoice: (onLevel: (n: number) => void) => {
    meter.start()
    onLevel(0.6)
    return meter.stop
  },
}))

import { AiCore } from './AiCore'
import { speak, speakingStore, stopSpeaking } from './speech'

function motion(reduce: boolean) {
  window.matchMedia = ((q: string) => ({ matches: reduce && q.includes('reduce'), media: q })) as never
}

describe('AiCore', () => {
  it('shows its state and follows your voice only while listening', () => {
    motion(false)
    const { container, rerender } = render(<AiCore state="idle" meter />)
    const svg = container.querySelector('svg')!
    expect(svg.dataset.state).toBe('idle')
    expect(svg.getAttribute('aria-hidden')).toBe('true')
    expect(meter.start).not.toHaveBeenCalled()

    rerender(<AiCore state="listening" meter />)
    expect(meter.start).toHaveBeenCalledOnce()
    expect(svg.style.getPropertyValue('--nx-level')).toBe('0.6')

    rerender(<AiCore state="thinking" meter />)
    expect(meter.stop).toHaveBeenCalledOnce()
    expect(svg.dataset.state).toBe('thinking')
  })

  it('does not open a second microphone tap unless asked (it can silence the browser recognition)', () => {
    motion(false)
    meter.start.mockClear()
    render(<AiCore state="listening" />)
    expect(meter.start).not.toHaveBeenCalled()
  })

  it('does not open the microphone for the core with less motion', () => {
    motion(true)
    meter.start.mockClear()
    render(<AiCore state="listening" meter />)
    expect(meter.start).not.toHaveBeenCalled()
  })
})

describe('speakingStore', () => {
  it('is on while an answer is read aloud', () => {
    const utterances: Array<{ onstart?: () => void; onend?: () => void }> = []
    globalThis.SpeechSynthesisUtterance = class {
      lang = ''
      voice = null
      constructor(public text: string) {
        utterances.push(this as never)
      }
    } as never
    globalThis.speechSynthesis = { cancel: vi.fn(), speak: vi.fn(), getVoices: () => [] } as never
    speak('Hallo Ethan')
    expect(speakingStore.getSnapshot()).toBe(false)
    utterances[0].onstart?.()
    expect(speakingStore.getSnapshot()).toBe(true)
    stopSpeaking()
    expect(speakingStore.getSnapshot()).toBe(false)
  })
})
