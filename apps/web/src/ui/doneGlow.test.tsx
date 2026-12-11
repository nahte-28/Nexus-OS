import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DONE_GLOW_MS, useDoneGlow } from './doneGlow'

function Card({ done }: { done: boolean }) {
  return <div data-testid="card" data-glow={useDoneGlow(done)} />
}
const glow = (el: HTMLElement) => el.getAttribute('data-glow')

describe('useDoneGlow', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('stays quiet when a card opens already done', () => {
    const { getByTestId } = render(<Card done />)
    expect(glow(getByTestId('card'))).toBeNull()
  })

  it('glows for a moment when the card gets done, then stops', () => {
    const { getByTestId, rerender } = render(<Card done={false} />)
    rerender(<Card done />)
    expect(glow(getByTestId('card'))).toBe('true')
    act(() => {
      vi.advanceTimersByTime(DONE_GLOW_MS + 1)
    })
    expect(glow(getByTestId('card'))).toBeNull()
  })

  it('does not glow when a card is ticked off again', () => {
    const { getByTestId, rerender } = render(<Card done />)
    rerender(<Card done={false} />)
    expect(glow(getByTestId('card'))).toBeNull()
  })

  it('glows again when ticked off, unticked and ticked off within the glow time', () => {
    const { getByTestId, rerender } = render(<Card done={false} />)
    rerender(<Card done />)
    act(() => {
      vi.advanceTimersByTime(100)
    })
    rerender(<Card done={false} />)
    expect(glow(getByTestId('card'))).toBeNull()
    rerender(<Card done />)
    expect(glow(getByTestId('card'))).toBe('true')
  })
})
