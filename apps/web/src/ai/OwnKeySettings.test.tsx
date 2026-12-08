import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { setOwnKeyVault, type OwnKeyVault } from './ownKey'
import { providerStore } from './provider'
import { OwnKeySettings } from './OwnKeySettings'

function memoryVault(): OwnKeyVault {
  const records = new Map<string, Parameters<OwnKeyVault['save']>[1]>()
  return { load: async (r) => records.get(r), save: async (r, v) => void records.set(r, v), clear: async (r) => void records.delete(r) }
}

describe('Eigen sleutel', () => {
  afterEach(cleanup)

  it('bewaart een sleutel, toont alleen het einde en verwijdert hem', async () => {
    setOwnKeyVault(memoryVault())
    render(<OwnKeySettings />)
    expect(await screen.findByText(/nog geen eigen sleutel/)).toBeTruthy()
    const field = screen.getByLabelText('Sleutel') as HTMLInputElement
    expect(field.type).toBe('password')
    fireEvent.change(field, { target: { value: 'sk-ant-api03-' + 'z'.repeat(30) + 'wxyz' } })
    fireEvent.click(screen.getByRole('button', { name: 'Bewaren' }))
    expect(await screen.findByText('sk-ant-…wxyz')).toBeTruthy()
    expect(screen.queryByDisplayValue(/sk-ant/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Verwijderen' }))
    expect(await screen.findByText(/van dit apparaat verwijderd/)).toBeTruthy()
  })

  it('laat je Nemotron kiezen, zegt wat dat betekent, en bewaart een NVIDIA-sleutel apart', async () => {
    setOwnKeyVault(memoryVault())
    providerStore.set('claude')
    render(<OwnKeySettings />)
    const claude = (await screen.findByRole('radio', { name: /^Claude/ })) as HTMLInputElement
    const nemotron = screen.getByRole('radio', { name: /^Nemotron/ }) as HTMLInputElement
    expect(claude.checked).toBe(true)
    fireEvent.click(nemotron)
    expect(providerStore.getSnapshot()).toBe('nemotron')
    expect(screen.getByText(/gaat naar NVIDIA/)).toBeTruthy()
    const field = screen.getByLabelText('NVIDIA-sleutel') as HTMLInputElement
    expect(field.type).toBe('password')
    fireEvent.change(field, { target: { value: 'sk-ant-api03-' + 'z'.repeat(30) } })
    fireEvent.click(screen.getByRole('button', { name: 'NVIDIA-sleutel bewaren' }))
    expect(await screen.findByText(/begint met nvapi-/)).toBeTruthy()
    fireEvent.change(field, { target: { value: 'nvapi-' + 'z'.repeat(30) + 'wxyz' } })
    fireEvent.click(screen.getByRole('button', { name: 'NVIDIA-sleutel bewaren' }))
    expect(await screen.findByText('nvapi-…wxyz')).toBeTruthy()
    // The Anthropic key is untouched by it.
    expect(screen.getByText(/nog geen eigen sleutel/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'NVIDIA-sleutel verwijderen' }))
    expect(await screen.findByText(/NVIDIA-sleutel is van dit apparaat verwijderd/)).toBeTruthy()
    providerStore.set('claude')
  })
})
