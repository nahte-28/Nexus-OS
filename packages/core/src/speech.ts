import { isVoiceId } from './voices'

/**
 * Spraak in NEXUS AI: talking to NEXUS AI and hearing the answer. Pure helpers: the settings, the
 * audio shape Whisper needs (16 kHz mono) and text that reads well aloud.
 */

/** Whisper on this computer (desktop app) or the browser's own recognition (Chrome: Google). */
export type SpeechEngine = 'whisper' | 'browser'

export interface SpeechSettings {
  engine: SpeechEngine
  /** Read NEXUS AI's answers aloud. */
  readAloud: boolean
  /** An ElevenLabs voice (NEXUS_VOICES); null reads with the computer's own voices. */
  voice: string | null
}

export const SPEECH_DEFAULTS: SpeechSettings = { engine: 'whisper', readAloud: false, voice: null }
export const WHISPER_RATE = 16_000
export const SPEECH_MAX_SECONDS = 60

export function parseSpeechSettings(raw: unknown): SpeechSettings {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    engine: r.engine === 'browser' ? 'browser' : 'whisper',
    readAloud: r.readAloud === true,
    voice: isVoiceId(r.voice) ? r.voice : null,
  }
}

/** Averages the channels of a recording into one (mono). */
export function toMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 0) return new Float32Array(0)
  if (channels.length === 1) return channels[0]
  const out = new Float32Array(channels[0].length)
  for (const ch of channels) for (let i = 0; i < out.length; i++) out[i] += (ch[i] ?? 0) / channels.length
  return out
}

/** Resamples to 16 kHz for Whisper (linear interpolation; plenty for speech). */
export function resampleTo16k(input: Float32Array, rate: number): Float32Array {
  if (rate === WHISPER_RATE || input.length === 0) return input
  const length = Math.max(1, Math.round((input.length * WHISPER_RATE) / rate))
  const out = new Float32Array(length)
  const step = rate / WHISPER_RATE
  for (let i = 0; i < length; i++) {
    const pos = i * step
    const left = Math.floor(pos)
    const right = Math.min(left + 1, input.length - 1)
    const t = pos - left
    out[i] = input[left] * (1 - t) + input[right] * t
  }
  return out
}

/** Keeps at most the first [SPEECH_MAX_SECONDS] of a 16 kHz recording. */
export function capRecording(samples: Float32Array): Float32Array {
  const max = WHISPER_RATE * SPEECH_MAX_SECONDS
  return samples.length > max ? samples.slice(0, max) : samples
}

/** An answer as plain sentences for reading aloud: no markdown, links, code or emoji. */
export function speakable(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/[*_~>|]/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Dutch (and English) filler sounds Whisper sometimes writes out. */
const FILLERS = /(?:^|\s|,)\s*(?:eu*h+m*|u+h+m*|u+m+|h+m+)\s*,?(?=\s|[.!?]|$)/gi

/**
 * Dictation for another program: one line, without filler sounds or Whisper's "[muziek]"-style
 * notes, with a capital letter at the start. Empty when nothing was said.
 */
export function cleanDictation(text: string): string {
  let out = text
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(FILLERS, ' ')
    .replace(/\s+([,.!?])/g, '$1')
    .replace(/,([.!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[,.\s]+/, '')
  if (!/[\p{L}\p{N}]/u.test(out)) return ''
  out = out.charAt(0).toUpperCase() + out.slice(1)
  return out
}

/** One word the on-device model ("Hey NEXUS") heard, with how sure it is (0..1). */
export interface HeardWord {
  word: string
  conf: number
}

/**
 * What the small on-device model may hear while it waits for "Hey NEXUS". With only "hey nexus"
 * and [unk] it forced everything that sounds a bit alike onto "nexus" ("next is", "Texas"), and
 * sometimes onto "hey nexus". Sound-alikes and short common words give other speech a place to
 * go; anything else stays [unk].
 */
export const WAKE_GRAMMAR = [
  'hey nexus',
  'hey', 'hay', 'hi', 'a', 'the', 'they', 'say', 'yes', 'is', 'it', 'in', 'and', 'that',
  'next', 'next is', 'texas', 'taxes', 'necks', 'sexy', 'lexus', 'six', 'sex', 'nay',
  '[unk]',
]

/**
 * How sure the model must be of "nexus": the word that matters. A false wake in CI had 0.78 on it (with a hey of 0.52).
 * 0.9 on both words (2026-12-03) also refused real wake-ups: Ethan's "hey" sounds a bit like the
 * "hay" and "hi" next to it in the grammar, which lowers its confidence without being wrong.
 */
export const WAKE_MIN_CONF = 0.8
/**
 * Lower bar for "nexus" when the model is very sure of "hey" right before it (a clear "hey nexus" with
 * a slightly soft "nexus"). The known false wake had a doubtful "hey" (0.52), so it stays out.
 */
export const WAKE_MIN_CONF_LOOSE = 0.7
/** How sure "hey" must be to use the lower bar above. */
export const WAKE_HEY_SURE = 0.9
/** How sure the model must be of "hey": lower, see above. */
export const WAKE_MIN_CONF_HEY = 0.5

/**
 * "Hey NEXUS" in a final result of the on-device model: both words right after each other and
 * both heard with confidence, so "hey" alone, "[unk] nexus" or a doubtful guess do not wake NEXUS.
 */
export function isWakePhrase(heard: readonly HeardWord[], minConf = WAKE_MIN_CONF, minConfHey = WAKE_MIN_CONF_HEY): boolean {
  return heard.some((w, i) => {
    const next = heard[i + 1]
    if (w.word !== 'hey' || next?.word !== 'nexus' || w.conf < minConfHey) return false
    return next.conf >= minConf || (w.conf >= WAKE_HEY_SURE && next.conf >= WAKE_MIN_CONF_LOOSE)
  })
}

/** What the on-device model heard last, for "Wat hoort NEXUS?": the words with their certainty. */
export function heardLine(heard: readonly HeardWord[]): string {
  return heard.map((w) => `${w.word === '[unk]' ? '…' : w.word} ${Math.round(w.conf * 100)} %`).join(' · ')
}

/**
 * End of a spoken question from loudness alone: true once someone spoke and then was quiet for
 * [quietMs], when nobody spoke within [waitMs], or after [maxMs] in total. [levels] are RMS values
 * with the time they were measured, oldest first.
 */
export function speechEnded(
  levels: { at: number; rms: number }[],
  now: number,
  opts: { start: number; threshold?: number; quietMs?: number; waitMs?: number; maxMs?: number },
): boolean {
  const { start, threshold = 0.02, quietMs = 1300, waitMs = 7000, maxMs = 20000 } = opts
  if (now - start >= maxMs) return true
  const loud = levels.filter((l) => l.rms >= threshold)
  if (loud.length === 0) return now - start >= waitMs
  return now - loud[loud.length - 1].at >= quietMs
}
