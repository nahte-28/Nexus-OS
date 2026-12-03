import { useSyncExternalStore } from 'react'
import { parseAiPersonality, type AiPersonality } from '@nexus/core'
import { readStorage, writeStorage } from '../state/storage'

/** De persoonlijkheid van NEXUS AI: a setting of this device, like speech. */
const KEY = 'nexus.ai.personality'

function read(): AiPersonality {
  try {
    return parseAiPersonality(JSON.parse(readStorage(KEY) ?? 'null'))
  } catch {
    return parseAiPersonality(null)
  }
}

let current = read()
const listeners = new Set<() => void>()

export const personalityStore = {
  getSnapshot: () => current,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  set(patch: Partial<AiPersonality>) {
    current = parseAiPersonality({ ...current, ...patch })
    writeStorage(KEY, JSON.stringify(current))
    listeners.forEach((l) => l())
  },
}

export const usePersonality = () => useSyncExternalStore(personalityStore.subscribe, personalityStore.getSnapshot)
