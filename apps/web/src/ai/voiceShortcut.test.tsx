import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The Windows/Linux app: a desktop build with Tauri's event API.
vi.mock('../platform/desktop', () => ({ isDesktopApp: true }))
const listeners = new Map<string, () => void>()
const unlisten = vi.fn()
vi.mock('@tauri-apps/api/event', () => ({
  listen: (event: string, cb: () => void) => {
    listeners.set(event, cb)
    return Promise.resolve(unlisten)
  },
}))
const opened: string[] = []
vi.mock('../shell/openApp', () => ({ openAppWhenReady: (app: string) => opened.push(app) }))

const { AI_VOICE_EVENT, useVoiceShortcut, voiceRequests } = await import('./voiceShortcut')

function Host() {
  useVoiceShortcut()
  return null
}

afterEach(() => {
  cleanup()
  opened.length = 0
  listeners.clear()
  voiceRequests.take()
})

describe('Ctrl+Alt+Space: NEXUS AI by voice', () => {
  it('opens NEXUS AI with a voice request from the keyboard, but not for Ctrl+Shift+Space', () => {
    render(<Host />)
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', ctrlKey: true, shiftKey: true }))
    expect(opened).toEqual([])
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', ctrlKey: true, altKey: true }))
    expect(opened).toEqual(['assistant'])
    expect(voiceRequests.take()).toBe(true)
    expect(voiceRequests.take()).toBe(false)
  })

  it('does the same when the desktop app sends the shortcut from another program', async () => {
    const view = render(<Host />)
    await vi.waitFor(() => expect(listeners.has(AI_VOICE_EVENT)).toBe(true))
    act(() => listeners.get(AI_VOICE_EVENT)!())
    expect(opened).toEqual(['assistant'])
    expect(voiceRequests.take()).toBe(true)
    view.unmount()
    await vi.waitFor(() => expect(unlisten).toHaveBeenCalled())
  })
})
