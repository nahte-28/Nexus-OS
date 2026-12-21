import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'

const { Habits } = await import('./Habits')

describe('Gewoontes', () => {
  afterEach(cleanup)

  it('adds a habit, ticks it off today and shows it in the week', () => {
    render(<Habits />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Nieuwe gewoonte' }), { target: { value: 'Sporten' } })
    fireEvent.click(screen.getByRole('button', { name: 'Toevoegen' }))
    const today = screen.getByRole('region', { name: 'Vandaag' })
    expect(within(today).getByText('0 van 1 gedaan')).toBeTruthy()
    fireEvent.click(within(today).getByRole('checkbox', { name: 'Sporten gedaan' }))
    expect(within(today).getByText('1 van 1 gedaan')).toBeTruthy()
    expect(within(today).getByText('🔥 1')).toBeTruthy()
    expect(within(screen.getByRole('group', { name: 'Sporten deze week' })).getAllByRole('button', { pressed: true })).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Wijzigen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Gewoonte verwijderen' }))
    expect(screen.queryByText('Sporten')).toBeNull()
  })

  it('pauses all habits up to a date and resumes them', () => {
    render(<Habits />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Nieuwe gewoonte' }), { target: { value: 'Lezen' } })
    fireEvent.click(screen.getByRole('button', { name: 'Toevoegen' }))
    const pause = screen.getByRole('region', { name: 'Pauze' })
    const until = new Date(Date.now() + 3 * 86_400_000)
    const key = `${until.getFullYear()}-${String(until.getMonth() + 1).padStart(2, '0')}-${String(until.getDate()).padStart(2, '0')}`
    fireEvent.change(within(pause).getByLabelText(/Alles pauzeren tot en met/), { target: { value: key } })
    fireEvent.click(within(pause).getByRole('button', { name: 'Pauzeren' }))
    expect(within(screen.getByRole('region', { name: 'Pauze' })).getByText(/staan op pauze tot en met/)).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: 'Lezen gedaan' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Nu hervatten' }))
    expect(screen.getByRole('checkbox', { name: 'Lezen gedaan' })).toBeTruthy()
  })
})
