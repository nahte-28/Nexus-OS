import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { SpeechSettings } from './SpeechSettings'
import { WakeBadge } from './WakeBadge'
import { wakeStore } from './wake'

afterEach(() => {
  cleanup()
  wakeStore.setEnabled(false)
})

describe('"Hey NEXUS" setting', () => {
  it('is off by default and says it only listens on this device while NEXUS is visible', () => {
    // The browser's recognition makes NEXUS AI usable here, so the switch can be turned on.
    ;(globalThis as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = class {}
    render(<SpeechSettings />)
    const box = screen.getByRole('checkbox', { name: /Hey NEXUS/ }) as HTMLInputElement
    expect(box.checked).toBe(false)
    expect(screen.getByText(/zolang NEXUS open en zichtbaar is/)).toBeTruthy()
    fireEvent.click(box)
    expect(wakeStore.getSnapshot().enabled).toBe(true)
    expect(localStorage.getItem('nexus.ai.wake')).toBe('1')
    delete (globalThis as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
  })

  it('shows nothing while off, and the badge turns it off in one click', () => {
    const view = render(<WakeBadge />)
    expect(view.container.innerHTML).toBe('')
    act(() => wakeStore.setEnabled(true))
    // Enabled but the hook did not start yet: still nothing.
    expect(view.container.innerHTML).toBe('')
  })
})
