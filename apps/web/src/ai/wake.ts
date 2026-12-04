import { useEffect, useSyncExternalStore } from 'react'
import { isWakePhrase, WAKE_GRAMMAR, type HeardWord } from '@nexus/core'
import { readStorage, writeStorage } from '../state/storage'
import { requestVoice, voiceBusy } from './voiceShortcut'

/**
 * "Hey NEXUS": while NEXUS is open and visible, a small speech model on this device (Vosk, in a
 * worker) listens for those two words only, then opens NEXUS AI listening. No sound leaves the
 * device. Off by default; a setting of this device. A hidden tab, a locked phone or another app
 * in front stops the microphone, and NEXUS AI's own listening takes it over meanwhile.
 */

const KEY = 'nexus.ai.wake'
/** Served next to the app (scripts/fetch-wake-model.mjs); cached by the worker after the first time. */
export const WAKE_MODEL_URL = '/wake/vosk-model-small-en-us-0.15.tar.gz'
export const WAKE_MODEL_MB = 41

export type WakeStatus = 'off' | 'loading' | 'listening' | 'paused' | 'error'
export interface WakeState {
  enabled: boolean
  status: WakeStatus
  error?: string
  /** The last words the model heard (not stored, not sent): so you can see why it did or did not wake. */
  lastHeard?: HeardWord[]
}

let state: WakeState = { enabled: readStorage(KEY) === '1', status: 'off' }
const listeners = new Set<() => void>()
const set = (patch: Partial<WakeState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export const wakeStore = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  getSnapshot: () => state,
  setEnabled(enabled: boolean) {
    writeStorage(KEY, enabled ? '1' : '0')
    set({ enabled, status: enabled ? state.status : 'off', error: undefined })
  },
}

/** A running ear: stop() lets go of the microphone (the model stays loaded in the worker). */
interface Ear {
  stop(): void
}

type Client = import('@lichess-org/vosk-browser').VoskClient
let client: Promise<Client> | null = null

async function loadClient(): Promise<Client> {
  client ??= (async () => {
    const [{ VoskClient }, worker, wasm] = await Promise.all([
      import('@lichess-org/vosk-browser'),
      import('@lichess-org/vosk-browser/dist/vosk.worker.js?url'),
      import('@lichess-org/vosk-browser/dist/vosk.wasm?url'),
    ])
    const abs = (url: string) => new URL(url, location.href).href
    const c = new VoskClient({ modelUrl: WAKE_MODEL_URL, workerUrl: abs(worker.default), wasmUrl: abs(wasm.default) })
    await new Promise<void>((resolve, reject) => {
      let settled = false
      const failed = () => {
        if (settled) return
        settled = true
        c.terminate()
        reject(new Error('Het spraakmodel voor "Hey NEXUS" laden mislukte. Probeer later opnieuw.'))
      }
      c.on('load', (m) => {
        if (!('result' in m && m.result)) return failed()
        settled = true
        resolve()
      })
      // Only errors while loading; later ones belong to a recognizer.
      c.on('error', failed)
    })
    return c
  })()
  try {
    return await client
  } catch (err) {
    client = null
    throw err
  }
}

/** Listens for "Hey NEXUS" until stop(); [onWake] runs once per time it is heard. */
async function listen(onWake: () => void): Promise<Ear> {
  const vosk = await loadClient()
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } })
  const audio = new AudioContext()
  const recognizer = new vosk.KaldiRecognizer(audio.sampleRate, JSON.stringify(WAKE_GRAMMAR))
  // Only final results, with how sure the model is of each word: a partial result is a guess that
  // can still change, and a doubtful "hey nexus" is often something else (see isWakePhrase).
  recognizer.setWords(true)
  recognizer.on('result', (m) => {
    const words = (m as { result?: { result?: HeardWord[] } }).result?.result
    if (!words?.length) return
    // Only what may be the wake words; everything else stays out of sight.
    if (words.some((w) => w.word === 'hey' || w.word === 'nexus')) set({ lastHeard: words })
    if (isWakePhrase(words)) onWake()
  })
  // ScriptProcessor: small and works in every browser NEXUS runs in; 4096 samples ≈ 0.1 s.
  const node = audio.createScriptProcessor(4096, 1, 1)
  node.onaudioprocess = (e) => recognizer.acceptWaveformFloat(e.inputBuffer.getChannelData(0), audio.sampleRate)
  const source = audio.createMediaStreamSource(stream)
  source.connect(node)
  node.connect(audio.destination)
  return {
    stop() {
      node.onaudioprocess = null
      source.disconnect()
      node.disconnect()
      stream.getTracks().forEach((t) => t.stop())
      void audio.close()
      recognizer.remove()
    },
  }
}

const visible = () => document.visibilityState === 'visible'

/** Runs "Hey NEXUS" while it is on, NEXUS is visible and NEXUS AI is not listening itself. */
export function useWakeWord() {
  const { enabled } = useSyncExternalStore(wakeStore.subscribe, wakeStore.getSnapshot)
  useEffect(() => {
    if (!enabled) return
    let ear: Ear | null = null
    let starting = false
    let gone = false
    // Right after "Hey NEXUS", until NEXUS AI took and released the microphone (or 10 s passed).
    let wokeAt = 0

    const want = () => !gone && visible() && !voiceBusy.getSnapshot() && Date.now() - wokeAt > 10_000
    const stop = () => {
      ear?.stop()
      ear = null
    }
    const sync = async () => {
      if (!want()) {
        stop()
        if (!gone) set({ status: 'paused' })
        return
      }
      if (ear || starting) return
      starting = true
      set({ status: 'loading', error: undefined })
      try {
        const started = await listen(() => {
          wokeAt = Date.now()
          stop()
          set({ status: 'paused' })
          requestVoice()
          // Check again once the pause is over, also when NEXUS AI never took the microphone.
          setTimeout(() => void sync(), 10_100)
        })
        if (want()) {
          ear = started
          set({ status: 'listening' })
        } else {
          started.stop()
        }
      } catch (err) {
        const denied = err instanceof Error && err.name === 'NotAllowedError'
        set({ status: 'error', error: denied ? 'Geef NEXUS toegang tot je microfoon.' : err instanceof Error ? err.message : String(err) })
      } finally {
        starting = false
      }
    }
    // NEXUS AI let go of the microphone: no need to wait the full 10 s.
    const onBusy = () => {
      if (!voiceBusy.getSnapshot()) wokeAt = 0
      void sync()
    }
    const onVisibility = () => void sync()
    document.addEventListener('visibilitychange', onVisibility)
    const unBusy = voiceBusy.subscribe(onBusy)
    void sync()
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', onVisibility)
      unBusy()
      stop()
      set({ status: 'off' })
    }
  }, [enabled])
}
