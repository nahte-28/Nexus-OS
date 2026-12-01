import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { COUNT_UP_MS } from '@nexus/core'
import { CountUp } from './CountUp'

describe('CountUp', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('counts up and lands on the value', () => {
    // Fake frames and clock: CI machines can be too slow for real frames within a test timeout.
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    render(<CountUp value={42} className="text-2xl" />)
    expect(Number(screen.getByText(/^\d+$/).textContent)).toBeLessThan(42)
    act(() => vi.advanceTimersByTime(COUNT_UP_MS + 50))
    expect(screen.getByText('42').className).toContain('text-2xl')
    expect(screen.getByText('42').className).toContain('tabular-nums')
  })

  it('shows the value at once with reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
    render(<CountUp value={7} />)
    expect(screen.getByText('7').textContent).toBe('7')
  })
})
