// AI-kern: the living core of NEXUS AI. Which state it shows, and how loud your voice makes it.
// Pure logic; the web app draws the core and feeds it the microphone level.

export type AiCoreState = 'idle' | 'listening' | 'thinking' | 'speaking'

export const AI_CORE_LABELS: Record<AiCoreState, string> = {
  idle: 'NEXUS AI wacht',
  listening: 'NEXUS AI luistert',
  thinking: 'NEXUS AI denkt na',
  speaking: 'NEXUS AI praat',
}

/** Listening wins (your voice comes first), then thinking (writing out, an answer coming), then reading aloud. */
export function aiCoreState(s: { listening: boolean; transcribing: boolean; busy: boolean; speaking: boolean }): AiCoreState {
  if (s.listening) return 'listening'
  if (s.transcribing || s.busy) return 'thinking'
  if (s.speaking) return 'speaking'
  return 'idle'
}

/** Below this the microphone hears only the room; at the top a loud voice. */
const QUIET_RMS = 0.01
const LOUD_RMS = 0.2

/** The loudness of one moment (RMS of the samples) as 0..1, on a log scale like hearing. */
export function voiceLevel(rms: number): number {
  if (!Number.isFinite(rms) || rms <= QUIET_RMS) return 0
  if (rms >= LOUD_RMS) return 1
  return Math.log(rms / QUIET_RMS) / Math.log(LOUD_RMS / QUIET_RMS)
}

/** Follows a rising voice quickly and lets go slowly, so the core breathes instead of flickering. */
export function smoothLevel(previous: number, next: number): number {
  const factor = next > previous ? 0.5 : 0.12
  const value = previous + (next - previous) * factor
  return Math.min(1, Math.max(0, Math.round(value * 1000) / 1000))
}
