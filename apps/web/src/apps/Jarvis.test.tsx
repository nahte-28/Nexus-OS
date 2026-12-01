import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const state = vi.fn()
const start = vi.fn()
const desktop = { available: true }
vi.mock('../platform/jarvis', () => ({
  jarvis: {
    get available() {
      return desktop.available
    },
    state: (folder: string) => state(folder),
    start: (folder: string) => start(folder),
  },
}))

const { Jarvis } = await import('./Jarvis')

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
  desktop.available = true
})

describe('Jarvis', () => {
  it('explains that only the desktop app can start programs', () => {
    desktop.available = false
    render(<Jarvis />)
    expect(screen.getByText(/kan alleen in de/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'JARVIS starten' })).toBeNull()
  })

  it('checks the folder, remembers it, and starts JARVIS', async () => {
    state.mockImplementation(async (folder: string) =>
      folder === 'C:\\JARVIS' ? { valid: true, problem: null, running: false } : { valid: folder ? false : null, problem: folder ? 'In die map staat geen JARVIS.' : null, running: false },
    )
    start.mockResolvedValue(undefined)
    render(<Jarvis />)
    const box = screen.getByRole('textbox', { name: 'Map van JARVIS' })
    fireEvent.change(box, { target: { value: 'C:\\Downloads' } })
    expect(await screen.findByText('In die map staat geen JARVIS.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'JARVIS starten' }) as HTMLButtonElement).disabled).toBe(true)

    fireEvent.change(box, { target: { value: 'C:\\JARVIS' } })
    expect(await screen.findByText('JARVIS gevonden in deze map.')).toBeTruthy()
    expect(localStorage.getItem('nexus.jarvis')).toBe('C:\\JARVIS')
    fireEvent.click(screen.getByRole('button', { name: 'JARVIS starten' }))
    await waitFor(() => expect(start).toHaveBeenCalledWith('C:\\JARVIS'))
    expect(await screen.findByText(/Zijn eigen venster verschijnt zo/)).toBeTruthy()
  })

  it('shows that JARVIS already runs', async () => {
    localStorage.setItem('nexus.jarvis', 'C:\\JARVIS')
    state.mockResolvedValue({ valid: true, problem: null, running: true })
    render(<Jarvis />)
    expect(await screen.findByText('JARVIS draait op deze pc.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'JARVIS draait' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
