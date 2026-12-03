import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('../platform/hardware', () => ({
  hardware: {
    available: true,
    info: async () => ({ ramGb: 16, ramFreeGb: 1.6, gpus: [{ name: 'NVIDIA GeForce RTX 5070 Ti Laptop GPU', vramGb: 12, sharedGb: 8.8 }] }),
  },
}))

import { localAiStore } from './local'
import { ModelAdvice } from './ModelAdvice'

afterEach(cleanup)

describe('welk model past op deze pc', () => {
  it('reads the pc, advises a model that fits the GPU, and can choose it', async () => {
    render(<ModelAdvice />)
    fireEvent.click(screen.getByRole('button', { name: 'Pc nakijken' }))
    expect(await screen.findByText(/Qwen 3\.5 9B/)).toBeTruthy()
    expect(screen.getByText(/NVIDIA GeForce RTX 5070 Ti Laptop GPU: 12 GB videogeheugen/)).toBeTruthy()
    expect(screen.getByText(/voor 90 % in gebruik/)).toBeTruthy()
    expect(screen.getByText('ollama pull qwen3.5:9b')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'qwen3.5:9b als model gebruiken' }))
    expect(localAiStore.getSnapshot().model).toBe('qwen3.5:9b')
  })
})
