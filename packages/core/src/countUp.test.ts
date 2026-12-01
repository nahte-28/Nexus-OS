import { describe, expect, it } from 'vitest'
import { COUNT_UP_MS, countUpValue } from './countUp'

describe('countUpValue', () => {
  it('starts at from and lands exactly on to', () => {
    expect(countUpValue(0, 12, 0)).toBe(0)
    expect(countUpValue(0, 12, COUNT_UP_MS)).toBe(12)
    expect(countUpValue(0, 12, COUNT_UP_MS * 3)).toBe(12)
  })

  it('eases out: past halfway at half the time, whole numbers only', () => {
    const half = countUpValue(0, 100, COUNT_UP_MS / 2)
    expect(half).toBeGreaterThan(50)
    expect(Number.isInteger(half)).toBe(true)
  })

  it('counts down too and never overshoots', () => {
    const steps = [0, 100, 200, 300, 400, 500, 600].map((ms) => countUpValue(20, 5, ms))
    expect(steps[0]).toBe(20)
    expect(steps.at(-1)).toBe(5)
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeLessThanOrEqual(steps[i - 1])
  })

  it('shows the value at once when there is nothing to animate', () => {
    expect(countUpValue(7, 7, 0)).toBe(7)
    expect(countUpValue(0, 7, 0, 0)).toBe(7)
  })
})
