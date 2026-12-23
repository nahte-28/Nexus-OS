import { describe, expect, it } from 'vitest'
import { SEASONS, activeSeason, easterSunday, inSeason, parseSeasonChoice, particles } from './seasons'

const on = (date: Date) => activeSeason('auto', date)?.id ?? null

describe('Pasen', () => {
  it('rekent Paaszondag goed uit', () => {
    expect(easterSunday(2025)).toEqual([2025, 3, 20])
    expect(easterSunday(2026)).toEqual([2026, 3, 5])
    expect(easterSunday(2027)).toEqual([2027, 2, 28])
  })
})

describe('feestperiodes', () => {
  it('kent de vaste feesten', () => {
    expect(on(new Date(2027, 1, 14))).toBe('valentine')
    expect(on(new Date(2026, 1, 6))).toBeNull()
    expect(on(new Date(2026, 6, 21))).toBe('national')
    expect(on(new Date(2026, 6, 22))).toBeNull()
    expect(on(new Date(2026, 9, 31))).toBe('halloween')
    expect(on(new Date(2026, 10, 1))).toBeNull()
  })

  it('volgt Pasen: Palmzondag tot Paasmaandag', () => {
    expect(on(new Date(2026, 2, 28))).toBeNull()
    expect(on(new Date(2026, 2, 29))).toBe('easter')
    expect(on(new Date(2026, 3, 6))).toBe('easter')
    expect(on(new Date(2026, 3, 7))).toBeNull()
  })

  it('zet carnaval van vrijdag tot dinsdag voor Aswoensdag', () => {
    // Pasen 2026 is op 5 april; Aswoensdag is 18 februari. Carnaval gaat voor Valentijn (13 en 14 februari).
    expect(on(new Date(2026, 1, 6))).toBeNull()
    expect(on(new Date(2026, 1, 13))).toBe('carnival')
    expect(on(new Date(2026, 1, 17))).toBe('carnival')
    expect(on(new Date(2026, 1, 18))).toBeNull()
  })

  it('zet Moederdag en Vaderdag in de week voor de tweede zondag', () => {
    // 2e zondag van mei 2026: 10 mei; van juni 2026: 14 juni.
    expect(inSeason('mothers', new Date(2026, 4, 10))).toBe(true)
    expect(inSeason('mothers', new Date(2026, 4, 2))).toBe(false)
    expect(inSeason('mothers', new Date(2026, 4, 3))).toBe(true)
    expect(inSeason('mothers', new Date(2026, 4, 11))).toBe(false)
    expect(inSeason('fathers', new Date(2026, 5, 14))).toBe(true)
    expect(inSeason('fathers', new Date(2026, 5, 7))).toBe(true)
    expect(inSeason('fathers', new Date(2026, 5, 6))).toBe(false)
  })

  it('geeft bij overlap voorrang: Nieuwjaar en Sinterklaas boven Kerst', () => {
    expect(on(new Date(2026, 10, 30))).toBe('sinterklaas')
    expect(on(new Date(2026, 11, 6))).toBe('sinterklaas')
    expect(on(new Date(2026, 11, 7))).toBe('christmas')
    expect(on(new Date(2026, 11, 30))).toBe('christmas')
    expect(on(new Date(2026, 11, 31))).toBe('newyear')
    expect(on(new Date(2027, 0, 2))).toBe('newyear')
    expect(on(new Date(2027, 0, 3))).toBe('christmas')
    expect(on(new Date(2027, 0, 7))).toBeNull()
  })

  it('volgt de keuze: automatisch, uit of één feest', () => {
    const summer = new Date(2026, 7, 1)
    expect(activeSeason('off', new Date(2026, 11, 24))).toBeNull()
    expect(activeSeason('halloween', summer)?.id).toBe('halloween')
    expect(activeSeason('auto', summer)).toBeNull()
  })

  it('leest een kapotte keuze als automatisch', () => {
    expect(parseSeasonChoice('easter')).toBe('easter')
    expect(parseSeasonChoice('off')).toBe('off')
    expect(parseSeasonChoice('x')).toBe('auto')
    expect(parseSeasonChoice(null)).toBe('auto')
  })
})

describe('sneeuwlaag', () => {
  it('stapelt alleen bij sneeuw op', () => {
    expect(SEASONS.filter((s) => s.pile).map((s) => s.id)).toEqual(['christmas'])
  })
})

describe('vormpjes', () => {
  it('geeft telkens dezelfde vormpjes binnen het scherm, in de kleuren van het feest', () => {
    for (const season of SEASONS) {
      const a = particles(season)
      expect(particles(season)).toEqual(a)
      expect(a).toHaveLength(season.count)
      for (const p of a) {
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.x).toBeLessThanOrEqual(100)
        expect(p.delay).toBeLessThanOrEqual(0)
        expect(p.duration).toBeGreaterThan(5)
        expect(season.colors).toContain(p.color)
      }
    }
  })
})
