import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { FxSettings } from './FxSettings'
import { fxSettings, setFx } from './fx'

describe('Knoppen en schakelaars', () => {
  afterEach(() => {
    cleanup()
    setFx({ button: 'press', toggle: 'elastic' })
    localStorage.removeItem('nexus.fx')
  })

  it('puts the chosen effect on the page and remembers it', () => {
    render(<FxSettings />)
    const group = screen.getByRole('radiogroup', { name: 'Effect voor hoofdknoppen' })
    fireEvent.click(within(group).getByRole('radio', { name: /Vloeiend vullen/ }))
    expect(fxSettings().button).toBe('liquid')
    expect(document.documentElement.dataset.btnFx).toBe('liquid')
    expect(JSON.parse(localStorage.getItem('nexus.fx') ?? '{}').button).toBe('liquid')
    fireEvent.click(screen.getAllByLabelText('Geen effect')[0])
    expect(document.documentElement.dataset.btnFx).toBeUndefined()
  })

  it('shows Gelukt and Voortgang on the example button for a moment', () => {
    render(<FxSettings />)
    const demos = screen.getAllByRole('button', { name: 'Voorbeeld' })
    expect(demos).toHaveLength(12)
    const progress = demos[10]
    fireEvent.click(progress)
    expect(progress.getAttribute('aria-busy')).toBe('true')
    fireEvent.click(demos[11])
    expect(demos[11].getAttribute('data-done')).toBe('true')
  })

  it('lets you pick the switch effect separately', () => {
    render(<FxSettings />)
    fireEvent.click(screen.getByRole('radio', { name: '3D wip' }))
    expect(document.documentElement.dataset.swFx).toBe('rocker')
  })
})
