import { useSyncExternalStore } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  activeFacts,
  docKey,
  forgetAllFacts,
  forgetFact,
  mergeAiMemory,
  parseAiMemory,
  relevantFacts,
  rememberFact,
  SETTINGS_DOCS_MIGRATION,
  type AiMemoryState,
  type MemoryFact,
} from '@nexus/core'
import { createProblem, DocStore, startDocSync } from '../state/docStore'

/** Het geheugen van NEXUS AI, synced as user_settings key doc.ai-memory. */
export const AI_MEMORY_KEY = docKey('ai-memory')
export const aiMemoryStore = new DocStore<AiMemoryState>('nexus.ai.memory', parseAiMemory)
export const aiMemorySyncProblem = createProblem()

export const useAiMemory = () => useSyncExternalStore(aiMemoryStore.subscribe, aiMemoryStore.getSnapshot)

const newId = () => (globalThis.crypto?.randomUUID?.() ?? `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`).slice(0, 8)

/** What the assistant's memory actions use. */
export const aiMemory = {
  relevant: (question: string): MemoryFact[] => relevantFacts(aiMemoryStore.getSnapshot(), question),
  all: (): MemoryFact[] => activeFacts(aiMemoryStore.getSnapshot()),
  remember(text: string): { id: string; known: boolean } {
    let out = { id: '', known: false }
    aiMemoryStore.update((s) => {
      const r = rememberFact(s, text, newId(), Date.now())
      out = { id: r.id, known: r.known }
      return r.state
    })
    return out
  },
  forget(id: string): MemoryFact | null {
    let gone: MemoryFact | null = null
    aiMemoryStore.update((s) => {
      const r = forgetFact(s, id, Date.now())
      gone = r.forgotten
      return r.state
    })
    return gone
  },
  forgetAll(): void {
    aiMemoryStore.update((s) => forgetAllFacts(s, Date.now()))
  },
}

export function startAiMemorySync(client: SupabaseClient | null): () => void {
  return startDocSync(client, aiMemoryStore, {
    key: AI_MEMORY_KEY,
    parse: parseAiMemory,
    merge: mergeAiMemory,
    migration: SETTINGS_DOCS_MIGRATION,
    problem: aiMemorySyncProblem,
    label: 'Geheugen van NEXUS AI',
  })
}
