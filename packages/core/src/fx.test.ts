import { describe, expect, it } from 'vitest'
import { BUTTON_EFFECTS, DEFAULT_FX, SWITCH_EFFECTS, parseFx } from './fx'

describe('knop- en schakelaareffecten', () => {
  it('has twelve button effects and unique ids', () => {
    expect(BUTTON_EFFECTS).toHaveLength(12)
    expect(new Set(BUTTON_EFFECTS.map((e) => e.id)).size).toBe(12)
    expect(new Set(SWITCH_EFFECTS.map((e) => e.id)).size).toBe(SWITCH_EFFECTS.length)
  })

  it('falls back to the defaults for missing or broken data', () => {
    expect(parseFx(null)).toEqual(DEFAULT_FX)
    expect(parseFx({ button: 'boem', toggle: 7 })).toEqual(DEFAULT_FX)
  })

  it('keeps a valid choice and an explicit "off"', () => {
    expect(parseFx({ button: 'liquid', toggle: 'rocker' })).toEqual({ button: 'liquid', toggle: 'rocker' })
    expect(parseFx({ button: 'off', toggle: null })).toEqual({ button: null, toggle: null })
  })
})
