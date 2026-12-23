import { describe, expect, it } from 'vitest'
import { PILE_GROW_SECONDS, buildSnowman, burst, dig, growPile, heap, MAX_SNOWMEN, nearFlake, newPile, pileHeightAt, snowmanScale, stepBody, throwBall } from './snowPlay'

describe('sneeuwlaag', () => {
  it('begint leeg en groeit in twee minuten tot de doelhoogte', () => {
    const pile = newPile(800, 30)
    expect(Math.max(...pile.cols)).toBe(0)
    growPile(pile, PILE_GROW_SECONDS / 2, 30)
    expect(pile.cols[10]).toBeGreaterThan(0)
    expect(pile.cols[10]).toBeLessThan(pile.target[10])
    expect(growPile(pile, PILE_GROW_SECONDS, 30)).toBe(true)
    expect(growPile(pile, PILE_GROW_SECONDS, 30)).toBe(false)
    expect(pile.cols).toEqual(pile.target)
  })

  it('staat meteen vol met "beweging beperken"', () => {
    const pile = newPile(800, 30, true)
    expect(pile.cols).toEqual(pile.target)
    expect(Math.min(...pile.target)).toBeGreaterThan(10)
  })

  it('scheppen haalt sneeuw weg rond de plek en laat de rest staan', () => {
    const pile = newPile(800, 30, true)
    const far = pile.cols[90]
    const removed = dig(pile, 400, 30, 10)
    expect(removed).toBeGreaterThan(0)
    expect(pileHeightAt(pile, 400)).toBeLessThan(pile.target[50])
    expect(pile.cols[90]).toBe(far)
    expect(Math.min(...pile.cols)).toBeGreaterThanOrEqual(0)
  })

  it('vult een kuil weer op, trager dan de eerste groei', () => {
    const pile = newPile(800, 30, true)
    dig(pile, 400, 30, 30)
    expect(pile.cols[50]).toBe(0)
    growPile(pile, 10, 30)
    expect(pile.cols[50]).toBeGreaterThan(0)
    expect(pile.cols[50]).toBeLessThan(pile.target[50])
  })

  it('een sneeuwbal die landt maakt de laag hoger, maar nooit boven de grens', () => {
    const pile = newPile(800, 30, true)
    heap(pile, 400, 30, 100, 40)
    expect(Math.max(...pile.cols)).toBe(40)
  })
})

describe('sneeuwballen en sneeuwpoppen', () => {
  it('gooit in de richting van het slepen en valt door de zwaartekracht', () => {
    const b = throwBall({ x: 100, y: 500 }, 80, -60)
    expect(b.vx).toBeGreaterThan(0)
    expect(b.vy).toBeLessThan(0)
    const later = stepBody(b, 0.5)
    expect(later.x).toBeGreaterThan(b.x)
    expect(later.vy).toBeGreaterThan(b.vy)
  })

  it('begrenst de snelheid', () => {
    const b = throwBall({ x: 0, y: 0 }, 5000, 0)
    expect(Math.hypot(b.vx, b.vy)).toBeLessThanOrEqual(1701)
  })

  it('geeft een uitbarsting van kleine stukjes die vergaan', () => {
    const bits = burst(10, 10, 9)
    expect(bits).toHaveLength(9)
    expect(bits.every((p) => p.vy < 0 && (p.life ?? 0) > 0)).toBe(true)
  })

  it('bouwt hoogstens vijf sneeuwpoppen; de oudste smelt', () => {
    let list = buildSnowman([], 0)
    for (let i = 1; i <= 6; i++) list = buildSnowman(list, i)
    expect(list).toHaveLength(MAX_SNOWMEN)
    expect(list[0].x).toBe(2)
  })

  it('laat een sneeuwpop in een seconde groeien', () => {
    expect(snowmanScale({ x: 0, age: 0 })).toBe(0)
    expect(snowmanScale({ x: 0, age: 0.45 })).toBeGreaterThan(0.5)
    expect(snowmanScale({ x: 0, age: 2 })).toBe(1)
  })

  it('vangt een vlok als de muis dichtbij komt', () => {
    const rect = { left: 100, top: 100, width: 4, height: 4 }
    expect(nearFlake(110, 102, rect)).toBe(true)
    expect(nearFlake(200, 200, rect)).toBe(false)
  })
})
