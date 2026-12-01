import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ISLAND_MS } from '@nexus/core'
import { announce, resetIsland } from '../shell/island'
import { NotificationIsland } from './NotificationIsland'

afterEach(() => {
  cleanup()
  resetIsland()
  vi.useRealTimers()
})

describe('NotificationIsland', () => {
  it('unfolds a notice and folds back after a while', () => {
    vi.useFakeTimers()
    const open = vi.fn()
    render(<NotificationIsland onOpenNotifications={open} />)
    act(() => announce({ title: 'Wiskunde', body: 'Taak tegen morgen', tag: 'x:1' }))
    expect(screen.getByRole('status').textContent).toContain('Wiskunde')
    act(() => vi.advanceTimersByTime(ISLAND_MS))
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('shows the next one after closing, and opens Meldingen on click', () => {
    const open = vi.fn()
    render(<NotificationIsland onOpenNotifications={open} />)
    act(() => {
      announce({ title: 'Eerste', body: '', tag: 'a' })
      announce({ title: 'Tweede', body: '', tag: 'b' })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Melding sluiten' }))
    expect(screen.getByRole('status').textContent).toContain('Tweede')
    fireEvent.click(screen.getByRole('button', { name: /Tweede/ }))
    expect(open).toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('')
  })
})
