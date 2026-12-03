import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { NetworkScan } from '@nexus/core'

const scans: NetworkScan[] = []
vi.mock('../platform/desktop', async (orig) => ({ ...(await orig<typeof import('../platform/desktop')>()), isDesktopApp: true }))
vi.mock('../platform/network', () => ({ scanNetwork: vi.fn(async () => scans.shift()!) }))
vi.mock('../network/speedTest', () => ({
  runSpeedTest: vi.fn(async (onProgress: (p: { phase: string; value: number }) => void) => {
    onProgress({ phase: 'down', value: 12 })
    return { at: 1, down: 48.4, up: 9.6, ping: 18 }
  }),
}))

const { Network } = await import('./Network')

const base = (devices: NetworkScan['devices']): NetworkScan => ({
  wifi: [
    { ssid: 'Thuis', signal: 90, channel: 6, band: '2.4', connected: true },
    { ssid: 'Buren', signal: 90, channel: 6, band: '2.4', connected: false },
    { ssid: 'Buren2', signal: 70, channel: 7, band: '2.4', connected: false },
  ],
  wifi_error: null,
  devices,
  own_ip: '192.168.1.23',
  router: '192.168.1.1',
})
const me = { ip: '192.168.1.23', mac: '', me: true, router: false }
const router = { ip: '192.168.1.1', mac: 'aa:aa:aa:aa:aa:01', me: false, router: true }
const tv = { ip: '192.168.1.40', mac: 'aa:aa:aa:aa:aa:40', me: false, router: false }

describe('Netwerkcheck', () => {
  afterEach(() => {
    cleanup()
    localStorage.removeItem('nexus.network.speed')
    localStorage.removeItem('nexus.network.devices')
  })

  it('runs a speed test and keeps the result on this device', async () => {
    render(<Network />)
    fireEvent.click(screen.getByRole('button', { name: 'Test starten' }))
    expect(await screen.findByText('48 Mbit/s')).toBeTruthy()
    expect(screen.getByText('Genoeg voor 4K-video, gamen en downloads.')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('nexus.network.speed')!)).toEqual([{ at: 1, down: 48.4, up: 9.6, ping: 18 }])
  })

  it('shows crowded channels and suggests a calmer one', async () => {
    scans.push(base([me, router]))
    render(<Network />)
    fireEvent.click(screen.getByRole('tab', { name: 'Wifi' }))
    expect(await screen.findByText(/Kanaal 1 is rustiger/)).toBeTruthy()
    expect(screen.getByLabelText('Kanaal 6: 2')).toBeTruthy()
  })

  it('marks devices it has not seen before and lets you name them', async () => {
    scans.push(base([me, router]), base([me, router, tv]))
    render(<Network />)
    fireEvent.click(screen.getByRole('tab', { name: 'Toestellen' }))
    expect(await screen.findByText('2 toestellen gevonden')).toBeTruthy()
    expect(screen.getByText('Router')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Zoeken' }))
    expect(await screen.findByText('3 toestellen gevonden, 1 nieuw')).toBeTruthy()
    expect(screen.getByText('nieuw')).toBeTruthy()
    const buttons = screen.getAllByRole('button', { name: 'Naam geven' })
    fireEvent.click(buttons[buttons.length - 1])
    fireEvent.change(screen.getByLabelText('Naam voor 192.168.1.40'), { target: { value: 'Tv' } })
    fireEvent.click(screen.getByRole('button', { name: 'Bewaren' }))
    await waitFor(() => expect(screen.getByText('Tv')).toBeTruthy())
    expect(JSON.parse(localStorage.getItem('nexus.network.devices')!)['aa:aa:aa:aa:aa:40'].name).toBe('Tv')
  })
})
