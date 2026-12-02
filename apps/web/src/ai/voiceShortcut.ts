import { useEffect } from 'react'
import { isDesktopApp } from '../platform/desktop'
import { openAppWhenReady } from '../shell/openApp'

// Small on purpose: the desktop shell imports this; NEXUS AI itself loads when it opens.

/** Sent by the desktop app when Ctrl+Alt+Space is pressed in another program (shortcut.rs). */
export const AI_VOICE_EVENT = 'nexus-ai-voice'

type Listener = () => void
let pending = 0
const listeners = new Set<Listener>()

/** Asks NEXUS AI to talk: it starts listening, or stops and sends when it already listens. */
export const voiceRequests = {
  subscribe(listener: Listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  getSnapshot: () => pending,
  /** True once per request: the open NEXUS AI window handles it. */
  take(): boolean {
    if (pending === 0) return false
    pending = 0
    return true
  },
}

/** Whether NEXUS AI has the microphone now; "Hey NEXUS" lets go of it meanwhile. */
let busy = false
const busyListeners = new Set<Listener>()
export const voiceBusy = {
  subscribe(listener: Listener) {
    busyListeners.add(listener)
    return () => busyListeners.delete(listener)
  },
  getSnapshot: () => busy,
  set(value: boolean) {
    if (busy === value) return
    busy = value
    busyListeners.forEach((l) => l())
  },
}

/** Opens NEXUS AI and asks it to listen (or to stop and send). */
export function requestVoice(): void {
  pending += 1
  listeners.forEach((l) => l())
  openAppWhenReady('assistant')
}

const isVoiceKey = (e: KeyboardEvent) => e.ctrlKey && e.altKey && !e.shiftKey && !e.metaKey && e.code === 'Space'

/** Ctrl+Alt+Space in NEXUS, and in the Windows/Linux app from any program. */
export function useVoiceShortcut() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isVoiceKey(e)) return
      e.preventDefault()
      requestVoice()
    }
    document.addEventListener('keydown', onKey)
    let stop: (() => void) | undefined
    let gone = false
    if (isDesktopApp) {
      void import('@tauri-apps/api/event').then(({ listen }) =>
        listen(AI_VOICE_EVENT, () => requestVoice()).then((unlisten) => {
          if (gone) unlisten()
          else stop = unlisten
        }),
      )
    }
    return () => {
      gone = true
      stop?.()
      document.removeEventListener('keydown', onKey)
    }
  }, [])
}
