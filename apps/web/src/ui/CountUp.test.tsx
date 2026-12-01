import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CountUp } from './CountUp'

describe('CountUp', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('counts up and lands on the value', async () => {
    render(<CountUp value={42} className="text-2xl" />)
    await waitFor(() => expect(screen.getByText('42').className).toContain('text-2xl'))
    expect(screen.getByText('42').className).toContain('tabular-nums')
  })

  it('shows the value at once with reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
    render(<CountUp value={7} />)
    expect(screen.getByText('7').textContent).toBe('7')
  })
})
