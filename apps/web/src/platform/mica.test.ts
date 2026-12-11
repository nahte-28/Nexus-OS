import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const invoke = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({ invoke }))
vi.mock('./desktop', () => ({ isDesktopApp: true, isLinuxApp: false }))

const setPlatform = (platformVersion: string | null) =>
  Object.defineProperty(navigator, 'userAgentData', {
    configurable: true,
    value: platformVersion === null ? undefined : { getHighEntropyValues: async () => ({ platformVersion }) },
  })

describe('mica in the Windows app', () => {
  beforeEach(() => {
    invoke.mockReset()
    localStorage.clear()
    delete document.documentElement.dataset.mica
  })
  afterEach(() => setPlatform(null))

  it('switches on for Windows 11 and remembers it', async () => {
    setPlatform('15.0.0')
    invoke.mockResolvedValue(true)
    const { setMica, micaWanted } = await import('./mica')
    expect(await setMica(true)).toBe(true)
    expect(invoke).toHaveBeenCalledWith('mica_set', { on: true })
    expect(micaWanted()).toBe(true)
    expect(document.documentElement.dataset.mica).toBe('true')
  })

  it('does not even try on Windows 10', async () => {
    setPlatform('10.0.0')
    const { setMica, micaWanted } = await import('./mica')
    expect(await setMica(true)).toBe(false)
    expect(invoke).not.toHaveBeenCalled()
    expect(micaWanted()).toBe(false)
    expect(document.documentElement.dataset.mica).toBeUndefined()
  })

  it('does not try when the Windows version cannot be read', async () => {
    setPlatform(null)
    const { setMica } = await import('./mica')
    expect(await setMica(true)).toBe(false)
    expect(invoke).not.toHaveBeenCalled()
  })

  it('goes back off when the app refuses', async () => {
    setPlatform('13.0.0')
    invoke.mockRejectedValue('nee')
    const { setMica, micaWanted } = await import('./mica')
    expect(await setMica(true)).toBe(false)
    expect(micaWanted()).toBe(false)
    expect(document.documentElement.dataset.mica).toBeUndefined()
  })

  it('switches off and clears the page mark', async () => {
    setPlatform('15.0.0')
    invoke.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    const { setMica, micaWanted } = await import('./mica')
    await setMica(true)
    expect(await setMica(false)).toBe(false)
    expect(micaWanted()).toBe(false)
    expect(document.documentElement.dataset.mica).toBeUndefined()
  })

  it('brings the glass back at start when it was on', async () => {
    setPlatform('15.0.0')
    invoke.mockResolvedValue(true)
    localStorage.setItem('nexus.mica', '1')
    const { restoreMica } = await import('./mica')
    restoreMica()
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith('mica_set', { on: true }))
  })
})
