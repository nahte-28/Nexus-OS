import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAiActivity, publishAiActivity } from '../ai/activity'
import { announce, resetIsland } from '../shell/island'
import { focusStore } from '../study/timer'
import { Notch } from './Notch'
import { setNotchSize } from './notchSetting'

const openApp = vi.fn()
vi.mock('../shell/openApp', () => ({ openApp: (...a: unknown[]) => openApp(...a) }))

beforeEach(() => {
  setNotchSize('standard')
  focusStore.reset()
})
afterEach(() => {
  cleanup()
  resetIsland()
  clearAiActivity()
  openApp.mockClear()
})

describe('Notch', () => {
  it('rests as a quiet pill in standard, and hides in minimal and off', () => {
    render(<Notch />)
    expect(screen.getByRole('button', { name: /NEXUS-notch: NEXUS/ })).toBeTruthy()
    act(() => setNotchSize('minimal'))
    expect(screen.queryByRole('button')).toBeNull()
    act(() => setNotchSize('off'))
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('edge mode keeps a small dot and unfolds on hover', () => {
    vi.useFakeTimers()
    act(() => setNotchSize('edge'))
    render(<Notch />)
    const pill = screen.getByRole('button', { name: /NEXUS-notch: NEXUS/ })
    expect(pill.className).toContain('w-8')
    fireEvent.pointerEnter(pill)
    expect(pill.className).toContain('h-8')
    fireEvent.pointerLeave(pill)
    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(pill.className).toContain('w-8')
    vi.useRealTimers()
  })

  it('edge mode unfolds from the top strip and folds back when the pointer never reaches the pill', () => {
    vi.useFakeTimers()
    act(() => setNotchSize('edge'))
    render(<Notch />)
    const pill = screen.getByRole('button', { name: /NEXUS-notch: NEXUS/ })
    fireEvent.pointerEnter(screen.getByTestId('notch-edge'))
    expect(pill.className).toContain('h-8')
    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(pill.className).toContain('w-8')
    vi.useRealTimers()
  })

  it('shows a notice first and opens Meldingen on click', () => {
    render(<Notch />)
    act(() => announce({ title: 'Wiskunde', body: 'Taak tegen morgen', tag: 'x:1' }))
    const pill = screen.getByRole('button', { name: /Melding: Wiskunde/ })
    fireEvent.click(pill)
    expect(openApp).toHaveBeenCalledWith('notifications')
    expect(screen.queryByRole('button', { name: /Melding:/ })).toBeNull()
  })

  it('shows NEXUS AI while it works and clears when it stops', () => {
    render(<Notch />)
    act(() => publishAiActivity({ listening: false, transcribing: false, busy: true }))
    expect(screen.getByRole('button', { name: /NEXUS-notch: .*denkt/i })).toBeTruthy()
    act(() => clearAiActivity())
    expect(screen.getByRole('button', { name: /NEXUS-notch: NEXUS/ })).toBeTruthy()
  })

  it('opens a panel with tabs, starts focus and closes on Escape', () => {
    render(<Notch />)
    const pill = screen.getByRole('button', { name: /NEXUS-notch/ })
    fireEvent.click(pill)
    expect(pill.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(screen.getByRole('tab', { name: 'Focus' }))
    fireEvent.click(screen.getByRole('button', { name: 'Starten' }))
    expect(focusStore.getSnapshot().timer.endsAt).not.toBeNull()
    fireEvent.keyDown(pill, { key: 'Escape' })
    expect(screen.queryByRole('tab', { name: 'Focus' })).toBeNull()
  })
})
