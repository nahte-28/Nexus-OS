import { describe, expect, it } from 'vitest'
import { aiCoreState, smoothLevel, voiceLevel } from './aiCore'

const base = { listening: false, transcribing: false, busy: false, speaking: false }

describe('aiCore', () => {
  it('picks the state: listening, then thinking, then speaking', () => {
    expect(aiCoreState(base)).toBe('idle')
    expect(aiCoreState({ ...base, speaking: true })).toBe('speaking')
    expect(aiCoreState({ ...base, speaking: true, busy: true })).toBe('thinking')
    expect(aiCoreState({ ...base, transcribing: true })).toBe('thinking')
    expect(aiCoreState({ ...base, listening: true, busy: true })).toBe('listening')
  })

  it('turns loudness into 0..1', () => {
    expect(voiceLevel(0)).toBe(0)
    expect(voiceLevel(0.005)).toBe(0)
    expect(voiceLevel(Number.NaN)).toBe(0)
    expect(voiceLevel(0.5)).toBe(1)
    const mid = voiceLevel(0.045)
    expect(mid).toBeGreaterThan(0.4)
    expect(mid).toBeLessThan(0.6)
  })

  it('rises fast and falls slowly, within 0..1', () => {
    expect(smoothLevel(0, 1)).toBe(0.5)
    expect(smoothLevel(1, 0)).toBe(0.88)
    expect(smoothLevel(0.99, 5)).toBeLessThanOrEqual(1)
  })
})
