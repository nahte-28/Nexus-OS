import { afterEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { emptyAiMemory } from '@nexus/core'
import { AiMemorySettings } from './AiPrivacy'
import { aiMemoryStore } from './memory'

describe('AiMemorySettings', () => {
  afterEach(() => aiMemoryStore.adopt(emptyAiMemory()))

  it('adds, refuses secrets, forgets one and forgets everything after confirming', () => {
    render(<AiMemorySettings />)
    expect(screen.getByText(/Nog niets/)).toBeTruthy()
    const field = screen.getByLabelText('Zelf iets laten onthouden')
    fireEvent.change(field, { target: { value: 'Geen les op woensdag' } })
    fireEvent.click(screen.getByRole('button', { name: 'Onthoud' }))
    fireEvent.change(field, { target: { value: 'Speelt darts' } })
    fireEvent.click(screen.getByRole('button', { name: 'Onthoud' }))
    expect(screen.getByRole('list', { name: 'Onthouden' }).textContent).toContain('Geen les op woensdag')

    fireEvent.change(field, { target: { value: 'Mijn wachtwoord is hond' } })
    fireEvent.click(screen.getByRole('button', { name: 'Onthoud' }))
    expect(screen.getByRole('alert').textContent).toMatch(/Wachtwoorden/)

    fireEvent.click(screen.getByRole('button', { name: 'Speelt darts vergeten' }))
    expect(screen.queryByText('Speelt darts')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Alles vergeten' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ja, alles vergeten' }))
    expect(screen.getByText(/Nog niets/)).toBeTruthy()
  })
})
