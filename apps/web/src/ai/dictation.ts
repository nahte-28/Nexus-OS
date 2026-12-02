import { useEffect } from 'react'
import { cleanDictation } from '@nexus/core'
import { isDesktopApp } from '../platform/desktop'

/**
 * Dicteren in elke app (Windows app): Ctrl+Alt+D in any program starts listening, the second
 * press stops. Whisper writes it out on this computer, filler sounds go, and the desktop app
 * types the text into the program you were in (dictate.rs). NEXUS stays in the background.
 */

/** Sent by the desktop app when Ctrl+Alt+D is pressed (shortcut.rs). */
export const DICTATE_EVENT = 'nexus-dictate'

type Phase = 'idle' | 'starting' | 'listening' | 'working'

/** The steps, so tests can stand in for the microphone, Whisper and the keyboard. */
export interface DictationDeps {
  ready(): boolean
  listen(): Promise<{ stop(): Promise<string>; cancel(): void }>
  type(text: string): Promise<void>
  tone(kind: 'start' | 'stop'): void
  tell(message: string): void
}

/** One dictation at a time; each press moves it one step on. */
export function createDictation(deps: DictationDeps) {
  let phase: Phase = 'idle'
  let current: { stop(): Promise<string>; cancel(): void } | null = null

  return {
    phase: () => phase,
    async press(): Promise<void> {
      if (phase === 'starting' || phase === 'working') return
      if (phase === 'listening' && current) {
        const recording = current
        current = null
        phase = 'working'
        deps.tone('stop')
        try {
          const text = cleanDictation(await recording.stop())
          if (text) await deps.type(text)
          else deps.tell('Ik hoorde niets. Druk Ctrl+Alt+D en probeer opnieuw.')
        } catch (err) {
          deps.tell(err instanceof Error ? err.message : String(err))
        } finally {
          phase = 'idle'
        }
        return
      }
      if (!deps.ready()) {
        deps.tell('Kies eerst Whisper bij NEXUS AI › Wat NEXUS AI mag zien › Spraak.')
        return
      }
      phase = 'starting'
      try {
        current = await deps.listen()
        phase = 'listening'
        deps.tone('start')
      } catch (err) {
        phase = 'idle'
        deps.tell(err instanceof Error && err.name === 'NotAllowedError' ? 'Geef NEXUS toegang tot je microfoon.' : err instanceof Error ? err.message : String(err))
      }
    },
  }
}

/** A short beep: up when listening starts, down when it stops (NEXUS itself stays hidden). */
function tone(kind: 'start' | 'stop'): void {
  try {
    const audio = new AudioContext()
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    const [from, to] = kind === 'start' ? [660, 990] : [990, 660]
    osc.frequency.setValueAtTime(from, audio.currentTime)
    osc.frequency.linearRampToValueAtTime(to, audio.currentTime + 0.12)
    gain.gain.setValueAtTime(0.08, audio.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.18)
    osc.connect(gain).connect(audio.destination)
    osc.start()
    osc.stop(audio.currentTime + 0.2)
    osc.onended = () => void audio.close()
  } catch {
    // No sound is fine: the text still arrives.
  }
}

async function desktopDeps(): Promise<DictationDeps> {
  const [{ speechStore, startListening }, { invoke }, { showLocalNotification }] = await Promise.all([
    import('./speech'),
    import('@tauri-apps/api/core'),
    import('../platform/notify'),
  ])
  return {
    // Only Whisper: the browser's recognition does not listen while NEXUS is in the background.
    ready: () => speechStore.getSnapshot().engine === 'whisper',
    listen: () => startListening('whisper'),
    type: (text) => invoke<void>('dictate_type', { text }),
    tone,
    tell: (message) => void showLocalNotification('Dicteren', message, 'nexus-dictate'),
  }
}

/** In the Windows/Linux app: listens for Ctrl+Alt+D from any program. */
export function useDictation() {
  useEffect(() => {
    if (!isDesktopApp) return
    let stop: (() => void) | undefined
    let gone = false
    let dictation: ReturnType<typeof createDictation> | null = null
    void import('@tauri-apps/api/event').then(({ listen }) =>
      listen(DICTATE_EVENT, async () => {
        dictation ??= createDictation(await desktopDeps())
        await dictation.press()
      }).then((unlisten) => {
        if (gone) unlisten()
        else stop = unlisten
      }),
    )
    return () => {
      gone = true
      stop?.()
    }
  }, [])
}
