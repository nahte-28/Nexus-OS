import { useSyncExternalStore } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { docKey, forgetAllFacts, forgetFact, memoryProblem, mergeAiMemory, parseAiMemory, rememberFact, SETTINGS_DOCS_MIGRATION, type AiMemoryState } from '@nexus/core'
import { createProblem, DocStore, startDocSync } from '../state/docStore'

/** Geheugen van NEXUS AI: the facts the person let it keep (user_settings key doc.aimemory). */
export const aiMemoryStore = new DocStore<AiMemoryState>('nexus.ai.memory', parseAiMemory)
export const aiMemorySyncProblem = createProblem()

export const useAiMemory = () => useSyncExternalStore(aiMemoryStore.subscribe, aiMemoryStore.getSnapshot)

const newId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Remembers [text]; returns the problem text when it cannot, else null. */
export function rememberMemory(text: string, now = Date.now()): string | null {
  const problem = memoryProblem(aiMemoryStore.getSnapshot(), text)
  if (problem) return problem
  aiMemoryStore.update((s) => rememberFact(s, newId(), text, now))
  return null
}

export function forgetMemory(id: string, now = Date.now()): void {
  aiMemoryStore.update((s) => forgetFact(s, id, now))
}

export function forgetAllMemories(now = Date.now()): void {
  aiMemoryStore.update((s) => forgetAllFacts(s, now))
}

/** Syncs between your devices once you are signed in. */
export function startAiMemorySync(client: SupabaseClient | null): () => void {
  return startDocSync(client, aiMemoryStore, {
    key: docKey('aimemory'),
    parse: parseAiMemory,
    merge: mergeAiMemory,
    migration: SETTINGS_DOCS_MIGRATION,
    problem: aiMemorySyncProblem,
    label: 'Geheugen van NEXUS AI',
  })
}
