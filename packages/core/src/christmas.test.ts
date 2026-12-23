import { describe, expect, it } from 'vitest'
import { christmasActive, isChristmasSeason, parseChristmasMode, snowflakes } from './christmas'

describe('kerstthema', () => {
  it('is kerst van 1 december tot 6 januari', () => {
    expect(isChristmasSeason(new Date(2026, 10, 30))).toBe(false)
    expect(isChristmasSeason(new Date(2026, 11, 1))).toBe(true)
    expect(isChristmasSeason(new Date(2026, 11, 31))).toBe(true)
    expect(isChristmasSeason(new Date(2027, 0, 6))).toBe(true)
    expect(isChristmasSeason(new Date(2027, 0, 7))).toBe(false)
    expect(isChristmasSeason(new Date(2026, 5, 15))).toBe(false)
  })

  it('volgt de keuze: automatisch, altijd aan of uit', () => {
    const summer = new Date(2026, 6, 1)
    const xmas = new Date(2026, 11, 24)
    expect(christmasActive('auto', xmas)).toBe(true)
    expect(christmasActive('auto', summer)).toBe(false)
    expect(christmasActive('on', summer)).toBe(true)
    expect(christmasActive('off', xmas)).toBe(false)
  })

  it('leest een onbekende of kapotte keuze als automatisch', () => {
    expect(parseChristmasMode('on')).toBe('on')
    expect(parseChristmasMode('off')).toBe('off')
    expect(parseChristmasMode('x')).toBe('auto')
    expect(parseChristmasMode(null)).toBe('auto')
  })

  it('geeft telkens dezelfde sneeuwvlokken binnen het scherm', () => {
    const a = snowflakes(40)
    expect(snowflakes(40)).toEqual(a)
    expect(a).toHaveLength(40)
    for (const f of a) {
      expect(f.x).toBeGreaterThanOrEqual(0)
      expect(f.x).toBeLessThanOrEqual(100)
      expect(f.delay).toBeLessThanOrEqual(0)
      expect(f.duration).toBeGreaterThan(5)
    }
  })
})
