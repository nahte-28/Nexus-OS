import { capRecording, parseSpeechSettings, resampleTo16k, speakable, speechEnded, toMono, type SpeechEngine, type SpeechSettings } from '@nexus/core'
import { apiBase, isDesktopApp } from '../platform/desktop'
import { readStorage, writeStorage } from '../state/storage'
import { loadSupabase } from '../sync/config'
import { localAiStore } from './local'
import { readVoiceKey, VOICE_KEY_HEADER } from './voiceKey'

/**
 * Spraak in NEXUS AI. Listening: Whisper on this computer (desktop app, apps/desktop/src-tauri/src/
 * speech.rs) or the browser's own recognition. Reading aloud: the computer's own voices
 * (speechSynthesis), or with an ElevenLabs voice when the person picked one and set their own key
 * (the text then goes through /api/ai?voice=1 to ElevenLabs; never in "Alleen lokaal"). A setting of this
 * device.
 */

const KEY = 'nexus.ai.speech'

function read(): SpeechSettings {
  try {
    return parseSpeechSettings(JSON.parse(readStorage(KEY) ?? 'null'))
  } catch {
    return parseSpeechSettings(null)
  }
}

let current = read()
const listeners = new Set<() => void>()

export const speechStore = {
  getSnapshot: () => current,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  set(patch: Partial<SpeechSettings>) {
    current = { ...current, ...patch }
    writeStorage(KEY, JSON.stringify(current))
    listeners.forEach((l) => l())
  },
}

type RecognitionCtor = new () => {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  // Progress events, only used to say what happened when nothing was heard.
  onaudiostart?: (() => void) | null
  onsoundstart?: (() => void) | null
  onspeechstart?: (() => void) | null
  start(): void
  stop(): void
}

function browserRecognition(): RecognitionCtor | null {
  const w = globalThis as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/**
 * The engine that works right now, or null with the reason. Whisper needs the desktop app; the
 * browser's recognition sends your voice to its maker, so it is off in "alleen lokaal".
 */
export function usableEngine(settings: SpeechSettings, localOnly: boolean): { engine: SpeechEngine | null; why?: string } {
  const browser = browserRecognition() !== null
  if (settings.engine === 'whisper' && isDesktopApp) return { engine: 'whisper' }
  if (localOnly) return { engine: null, why: isDesktopApp ? undefined : 'In "Alleen lokaal" kan spraak alleen met Whisper in de Windows-app.' }
  if (browser) return { engine: 'browser' }
  return { engine: null, why: isDesktopApp ? 'Kies Whisper in de spraakinstellingen.' : 'Deze browser kan niet luisteren. Gebruik Chrome, of de Windows-app met Whisper.' }
}

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(command, args)
}

export const whisper = {
  status: () => invoke<{ model: boolean; downloading: boolean }>('speech_status'),
  async download(onProgress: (done: number, total: number) => void): Promise<void> {
    const { listen } = await import('@tauri-apps/api/event')
    const stop = await listen<{ done: number; total: number }>('speech-download', (e) => onProgress(e.payload.done, e.payload.total))
    try {
      await invoke<void>('speech_download')
    } finally {
      stop()
    }
  },
  transcribe: (samples: Float32Array) => invoke<string>('speech_transcribe', { samples: Array.from(samples), language: 'nl' }),
}

/** A recording in progress; stop() gives the text. */
export interface Listening {
  stop(): Promise<string>
  cancel(): void
  /** With untilSilence: resolves when you stopped talking; call stop() then for the text. */
  ended?: Promise<void>
}

export interface ListenOptions {
  /** Stop by itself after a quiet moment (talking hands-free, "Hey NEXUS"). */
  untilSilence?: boolean
}

/** Resolves once the person spoke and went quiet, judged from the loudness of [stream]. */
function silenceOf(stream: MediaStream): { ended: Promise<void>; stop(): void } {
  const audio = new AudioContext()
  const analyser = audio.createAnalyser()
  analyser.fftSize = 2048
  audio.createMediaStreamSource(stream).connect(analyser)
  const data = new Float32Array(analyser.fftSize)
  const start = performance.now()
  const levels: { at: number; rms: number }[] = []
  let timer: ReturnType<typeof setInterval> | undefined
  let done: () => void = () => {}
  const ended = new Promise<void>((resolve) => (done = resolve))
  const stop = () => {
    clearInterval(timer)
    void audio.close()
    done()
  }
  timer = setInterval(() => {
    analyser.getFloatTimeDomainData(data)
    let sum = 0
    for (const v of data) sum += v * v
    const now = performance.now()
    levels.push({ at: now, rms: Math.sqrt(sum / data.length) })
    if (levels.length > 400) levels.shift()
    if (speechEnded(levels, now, { start })) stop()
  }, 100)
  return { ended, stop }
}

/** Records the microphone until stop(), then lets Whisper on this computer write it out. */
async function listenWithWhisper(options: ListenOptions = {}): Promise<Listening> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const silence = options.untilSilence ? silenceOf(stream) : null
  const recorder = new MediaRecorder(stream)
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data)
  const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()))
  recorder.start()
  const release = () => {
    silence?.stop()
    stream.getTracks().forEach((t) => t.stop())
  }
  return {
    ended: silence?.ended,
    async stop() {
      if (recorder.state === 'inactive') return ''
      recorder.stop()
      await stopped
      release()
      const audio = new AudioContext()
      try {
        const buffer = await audio.decodeAudioData(await new Blob(chunks).arrayBuffer())
        const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))
        const samples = capRecording(resampleTo16k(toMono(channels), buffer.sampleRate))
        return await whisper.transcribe(samples)
      } finally {
        void audio.close()
      }
    },
    cancel() {
      if (recorder.state !== 'inactive') recorder.stop()
      release()
    },
  }
}

/** The browser's own recognition (Chrome sends the audio to Google). */
function listenWithBrowser(options: ListenOptions = {}): Listening {
  const Recognition = browserRecognition()
  if (!Recognition) throw new Error('Deze browser kan niet luisteren.')
  const recognition = new Recognition()
  recognition.lang = 'nl-BE'
  // Without continuous, Chrome stops by itself when you stop talking.
  recognition.continuous = !options.untilSilence
  recognition.interimResults = false
  const parts: string[] = []
  let failure: string | null = null
  recognition.onresult = (e) => {
    parts.length = 0
    for (const result of Array.from(e.results)) parts.push(result[0]?.transcript ?? '')
  }
  recognition.onerror = (e) => {
    failure = e.error === 'not-allowed' ? 'Geef NEXUS toegang tot je microfoon.' : `Luisteren mislukte (${e.error}).`
  }
  // What the browser reported, so "heard nothing" can say where it went wrong.
  const seen = { audio: false, sound: false, speech: false }
  recognition.onaudiostart = () => (seen.audio = true)
  recognition.onsoundstart = () => (seen.sound = true)
  recognition.onspeechstart = () => (seen.speech = true)
  const startedAt = Date.now()
  let endedAfter: number | null = null
  const ended = new Promise<void>((resolve) => {
    recognition.onend = () => {
      endedAfter ??= Date.now() - startedAt
      resolve()
    }
  })
  recognition.start()
  return {
    ended: options.untilSilence ? ended : undefined,
    async stop() {
      recognition.stop()
      await ended
      if (failure && parts.length === 0) throw new Error(failure)
      if (parts.length === 0) {
        const yn = (v: boolean) => (v ? 'ja' : 'nee')
        throw new Error(
          `Ik hoorde niets (microfoon open: ${yn(seen.audio)}, geluid: ${yn(seen.sound)}, spraak: ${yn(seen.speech)}, gestopt na ${((endedAfter ?? 0) / 1000).toFixed(1)} s). Probeer opnieuw.`,
        )
      }
      return parts.join(' ').replace(/\s+/g, ' ').trim()
    },
    cancel() {
      recognition.stop()
    },
  }
}

export function startListening(engine: SpeechEngine, options: ListenOptions = {}): Promise<Listening> {
  return engine === 'whisper' ? listenWithWhisper(options) : Promise.resolve(listenWithBrowser(options))
}

let speaking = false
const speakingListeners = new Set<() => void>()
function setSpeaking(next: boolean): void {
  if (speaking === next) return
  speaking = next
  speakingListeners.forEach((l) => l())
}

/** Whether NEXUS AI is reading an answer aloud right now (for the AI-kern). */
export const speakingStore = {
  getSnapshot: () => speaking,
  subscribe(listener: () => void) {
    speakingListeners.add(listener)
    return () => speakingListeners.delete(listener)
  },
}

/** Reads text aloud with the voice the person picked, or a Dutch voice of this computer. */
export function speak(text: string): void {
  const { voice } = current
  if (voice && !localAiStore.getSnapshot().on) void speakWithVoice(text, voice)
  else speakOnDevice(text)
}

/** Why the picked voice did not work the last time (the device voice read it instead), or null. */
let voiceProblem: string | null = null
const problemListeners = new Set<() => void>()
function setVoiceProblem(next: string | null): void {
  voiceProblem = next
  problemListeners.forEach((l) => l())
}
export const voiceProblemStore = {
  getSnapshot: () => voiceProblem,
  subscribe(listener: () => void) {
    problemListeners.add(listener)
    return () => problemListeners.delete(listener)
  },
}

/** A problem with a Dutch text for the person; anything else that goes wrong gets a Dutch text below. */
class VoiceError extends Error {}

/** Dutch text for whatever went wrong while reading aloud with the picked voice. */
function voiceProblemText(err: unknown): string {
  if (err instanceof VoiceError) return err.message
  if (err instanceof DOMException && err.name === 'NotAllowedError') return 'Je browser liet het afspelen niet toe zonder dat je eerst iets aanklikt. Klik ergens in NEXUS en probeer opnieuw.'
  return 'De stem is niet bereikbaar. Kijk je internetverbinding na.'
}

let request: AbortController | null = null
let playing: { audio: HTMLAudioElement; url: string } | null = null

function stopAudio(): void {
  request?.abort()
  request = null
  if (!playing) return
  playing.audio.pause()
  URL.revokeObjectURL(playing.url)
  playing = null
}

async function speakWithVoice(text: string, voice: string): Promise<void> {
  const words = speakable(text)
  if (!words) return
  stopSpeaking()
  const abort = new AbortController()
  request = abort
  try {
    const key = await readVoiceKey()
    if (!key) throw new VoiceError('Zet je eigen ElevenLabs-sleutel in NEXUS AI › Spraak.')
    const access = (await (await loadSupabase())?.auth.getSession())?.data.session?.access_token
    if (!access) throw new VoiceError('Meld je aan in de Account-app om een stem te gebruiken.')
    const response = await fetch(`${apiBase}/api/ai?voice=1`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${access}`, [VOICE_KEY_HEADER]: key },
      body: JSON.stringify({ text: words, voice }),
      signal: abort.signal,
    })
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null
      throw new VoiceError(body?.error ?? `De stem gaf een fout (${response.status}).`)
    }
    const blob = await response.blob()
    if (abort.signal.aborted) return
    const url = URL.createObjectURL(blob)
    const audio = new Audio(url)
    const done = () => {
      if (playing?.audio !== audio) return
      URL.revokeObjectURL(url)
      playing = null
      setSpeaking(false)
    }
    audio.onended = done
    audio.onerror = done
    playing = { audio, url }
    await audio.play()
    setSpeaking(true)
    setVoiceProblem(null)
  } catch (err) {
    if (abort.signal.aborted) return
    stopAudio()
    setVoiceProblem(voiceProblemText(err))
    speakOnDevice(text)
  }
}

/** Reads text aloud with a Dutch voice of this computer, if there is one. */
function speakOnDevice(text: string): void {
  const synth = globalThis.speechSynthesis
  if (!synth) return
  const words = speakable(text)
  if (!words) return
  synth.cancel()
  const utterance = new SpeechSynthesisUtterance(words)
  utterance.lang = 'nl-BE'
  const voices = synth.getVoices()
  utterance.voice = voices.find((v) => v.lang === 'nl-BE') ?? voices.find((v) => v.lang.startsWith('nl')) ?? null
  utterance.onstart = () => setSpeaking(true)
  utterance.onend = () => setSpeaking(false)
  utterance.onerror = () => setSpeaking(false)
  synth.speak(utterance)
}

export function stopSpeaking(): void {
  stopAudio()
  globalThis.speechSynthesis?.cancel()
  setSpeaking(false)
}
