import { describe, expect, it } from 'vitest'
import { themeReveal } from './theme'

describe('themeReveal', () => {
  it('starts where you clicked and reaches the farthest corner', () => {
    expect(themeReveal(1000, 800, { x: 0, y: 0 })).toEqual({ x: 0, y: 0, radius: Math.ceil(Math.hypot(1000, 800)) })
    expect(themeReveal(1000, 800, { x: 900, y: 100 })).toEqual({ x: 900, y: 100, radius: Math.ceil(Math.hypot(900, 700)) })
  })

  it('uses the middle without a click and keeps a click inside the screen', () => {
    expect(themeReveal(1000, 800, null)).toEqual({ x: 500, y: 400, radius: Math.ceil(Math.hypot(500, 400)) })
    expect(themeReveal(1000, 800, { x: -50, y: 2000 })).toMatchObject({ x: 0, y: 800 })
    expect(themeReveal(1000, 800, { x: Number.NaN, y: 10 })).toMatchObject({ x: 500, y: 400 })
  })
})
