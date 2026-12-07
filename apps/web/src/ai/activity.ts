import { useSyncExternalStore } from 'react'
import { aiCoreState, type AiCoreState } from '@nexus/core'
import { speakingStore } from './speech'

/**
 * What NEXUS AI is doing right now, for the notch. The Assistant window publishes its microphone and
 * busy state here and clears it when it closes, so the notch never keeps showing a stale "bezig".
 * Reading aloud is already global (speakingStore).
 */
export interface AiActivity {
  listening: boolean
  transcribing: boolean
  busy: boolean
}

const IDLE: AiActivity = { listening: false, transcribing: false, busy: false }
let activity = IDLE
const listeners = new Set<() => void>()

export function publishAiActivity(next: AiActivity): void {
  if (next.listening === activity.listening && next.transcribing === activity.transcribing && next.busy === activity.busy) return
  activity = next
  listeners.forEach((l) => l())
}

export const clearAiActivity = () => publishAiActivity(IDLE)

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** The AI-kern state of the whole app (the same words as the Assistant window shows). */
export function useAiCoreState(): AiCoreState {
  const a = useSyncExternalStore(subscribe, () => activity)
  const speaking = useSyncExternalStore(speakingStore.subscribe, speakingStore.getSnapshot)
  return aiCoreState({ ...a, speaking })
}
