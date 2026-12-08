import { parseProvider, type AiProvider } from '@nexus/core'
import { readStorage, writeStorage } from '../state/storage'

/**
 * Which model NEXUS AI chats with: Claude (default) or Nemotron on NVIDIA. A setting of this device
 * only, like the keys. "Alleen lokaal" (Ollama) wins over it: with that on, nothing goes to either.
 */
const KEY = 'nexus.ai.provider'

let current: AiProvider = parseProvider(readStorage(KEY))
const listeners = new Set<() => void>()

export const providerStore = {
  getSnapshot: (): AiProvider => current,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  set(next: AiProvider) {
    current = next
    writeStorage(KEY, next)
    listeners.forEach((l) => l())
  },
}
