import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { profilesStore } from '../profiles/store'
import { Overlay } from './Overlay'

afterEach(() => {
  cleanup()
  act(() => profilesStore.choose('personal'))
})

describe('Overlay', () => {
  it('shows the active profile and follows a change', () => {
    // By hand, so the answer does not depend on the weekday or the hour the test runs.
    act(() => profilesStore.choose('personal'))
    render(<Overlay onOpen={() => {}} onClose={() => {}} />)
    expect(screen.getByRole('button', { name: /Profiel Persoonlijk/ })).toBeTruthy()
    act(() => profilesStore.choose('work'))
    expect(screen.getByRole('button', { name: /Profiel Werkshift/ })).toBeTruthy()
    expect(document.documentElement.dataset.theme).toBe(profilesStore.getSnapshot().active.theme)
  })

  it('opens NEXUS on a click and hides itself with the cross', () => {
    const onOpen = vi.fn()
    const onClose = vi.fn()
    render(<Overlay onOpen={onOpen} onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: /NEXUS openen/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Overlay verbergen' }))
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
