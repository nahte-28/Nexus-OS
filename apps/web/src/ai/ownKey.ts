import { useSyncExternalStore } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getValue, update } from '../state/db'
import { cleanNvidiaKey, nvidiaKeyHint, AI_PROVIDER_HEADER, NVIDIA_KEY_HEADER } from '@nexus/core'
import { removeVoiceKey } from './voiceKey'
import { providerStore } from './provider'

/**
 * Your own Anthropic key for NEXUS AI. It stays on this device, encrypted with a key the browser
 * keeps and will not hand out (a non-extractable AES-GCM key), and goes along with each NEXUS AI
 * request so you pay for your own use. It is not synced, not in a back-up, and the server uses it
 * for that one request only. Signing out removes it.
 */

export const OWN_KEY_HEADER = 'x-nexus-ai-key'
const OWN_KEY = /^sk-ant-[A-Za-z0-9_-]{20,300}$/

/** Which key: the Anthropic key (Claude) or the NVIDIA key (Nemotron). Each has its own sealed record. */
export type KeySlot = 'anthropic' | 'nvidia'
const SLOTS: Record<KeySlot, { record: string; clean: (raw: string) => string | null; hint: (key: string) => string; wrong: string }> = {
  anthropic: { record: 'ai-own-key', clean: (raw) => cleanOwnKey(raw), hint: (key) => keyHint(key), wrong: 'Dat lijkt geen Anthropic-sleutel. Een sleutel begint met sk-ant- en komt van console.anthropic.com.' },
  nvidia: { record: 'ai-nvidia-key', clean: cleanNvidiaKey, hint: nvidiaKeyHint, wrong: 'Dat lijkt geen NVIDIA-sleutel. Een sleutel begint met nvapi- en komt van build.nvidia.com.' },
}

interface Sealed {
  wrap: CryptoKey
  iv: Uint8Array<ArrayBuffer>
  data: ArrayBuffer
  hint: string
  savedAt: number
}

/** Where the sealed key lives; the default is this device's IndexedDB. */
export interface OwnKeyVault {
  load(record: string): Promise<Sealed | undefined>
  save(record: string, value: Sealed): Promise<void>
  clear(record: string): Promise<void>
}

const idbVault: OwnKeyVault = {
  load: (record) => getValue<Sealed>('connect', record),
  save: (record, value) => update('connect', { put: [value], key: record }),
  clear: (record) => update('connect', { remove: [record] }),
}

/** A key without spaces around it; null when it does not look like an Anthropic key. */
export function cleanOwnKey(raw: string): string | null {
  const key = raw.trim()
  return OWN_KEY.test(key) ? key : null
}

/** "sk-ant-…a1b2": enough to recognise your key, not enough to use it. */
export const keyHint = (key: string) => `sk-ant-…${key.slice(-4)}`

export interface OwnKeyState {
  loaded: boolean
  hint: string | null
  savedAt: number | null
}

let vault: OwnKeyVault = idbVault
const EMPTY: OwnKeyState = { loaded: false, hint: null, savedAt: null }
let states: Record<KeySlot, OwnKeyState> = { anthropic: EMPTY, nvidia: EMPTY }
const loading: Partial<Record<KeySlot, Promise<void>>> = {}
const listeners = new Set<() => void>()
const set = (slot: KeySlot, next: OwnKeyState) => {
  states = { ...states, [slot]: next }
  listeners.forEach((l) => l())
}

/** For tests: another place to keep the sealed keys. */
export function setOwnKeyVault(v: OwnKeyVault): void {
  vault = v
  delete loading.anthropic
  delete loading.nvidia
  states = { anthropic: EMPTY, nvidia: EMPTY }
}

function load(slot: KeySlot): Promise<void> {
  loading[slot] ??= vault.load(SLOTS[slot].record).then(
    (sealed) => set(slot, { loaded: true, hint: sealed?.hint ?? null, savedAt: sealed?.savedAt ?? null }),
    () => set(slot, { loaded: true, hint: null, savedAt: null }),
  )
  return loading[slot]!
}

async function saveKey(slot: KeySlot, raw: string, now: number): Promise<void> {
  const def = SLOTS[slot]
  const key = def.clean(raw)
  if (!key) throw new Error(def.wrong)
  const wrap = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrap, new TextEncoder().encode(key))
  const sealed: Sealed = { wrap, iv, data, hint: def.hint(key), savedAt: now }
  await vault.save(def.record, sealed)
  loading[slot] = Promise.resolve()
  set(slot, { loaded: true, hint: sealed.hint, savedAt: now })
}

async function removeKey(slot: KeySlot): Promise<void> {
  await vault.clear(SLOTS[slot].record)
  loading[slot] = Promise.resolve()
  set(slot, { loaded: true, hint: null, savedAt: null })
}

/** The key itself, only to send it along with a NEXUS AI request. */
async function readKey(slot: KeySlot): Promise<string | null> {
  const def = SLOTS[slot]
  const sealed = await vault.load(def.record).catch(() => undefined)
  if (!sealed) return null
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.iv }, sealed.wrap, sealed.data)
    return def.clean(new TextDecoder().decode(plain))
  } catch {
    return null
  }
}

export const saveOwnKey = (raw: string, now = Date.now()) => saveKey('anthropic', raw, now)
export const removeOwnKey = () => removeKey('anthropic')
export const saveNvidiaKey = (raw: string, now = Date.now()) => saveKey('nvidia', raw, now)
export const removeNvidiaKey = () => removeKey('nvidia')

/**
 * The headers of a request to the AI endpoints other than the assistant (Weekoverzicht, geldadvies,
 * kaartjes, studie, darts): always Claude, with your own Anthropic key when you set one.
 */
export async function aiHeaders(access: string): Promise<Record<string, string>> {
  const own = await readKey('anthropic')
  return { 'content-type': 'application/json', authorization: `Bearer ${access}`, ...(own ? { [OWN_KEY_HEADER]: own } : {}) }
}

/**
 * The headers of a NEXUS AI chat request: Claude as above, or Nemotron with your own NVIDIA key.
 * Chosen per request, so switching takes effect at once. Without a key Nemotron says what to do.
 */
export async function assistantHeaders(access: string): Promise<Record<string, string>> {
  if (providerStore.getSnapshot() !== 'nemotron') return aiHeaders(access)
  const key = await readKey('nvidia')
  if (!key) throw new Error('Je koos Nemotron, maar er staat geen NVIDIA-sleutel op dit apparaat. Zet hem in NEXUS AI › Eigen sleutel, of kies weer Claude.')
  return { 'content-type': 'application/json', authorization: `Bearer ${access}`, [AI_PROVIDER_HEADER]: 'nemotron', [NVIDIA_KEY_HEADER]: key }
}

function useKey(slot: KeySlot): OwnKeyState {
  void load(slot)
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => states[slot],
  )
}
export const useOwnKey = () => useKey('anthropic')
export const useNvidiaKey = () => useKey('nvidia')

/** Signing out of this device removes your own keys (AI and voice) from it. */
export function startOwnKeyGuard(client: SupabaseClient | null): () => void {
  if (!client) return () => {}
  const { data } = client.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      void removeOwnKey().catch(() => {})
      void removeNvidiaKey().catch(() => {})
      void removeVoiceKey().catch(() => {})
    }
  })
  return () => data.subscription.unsubscribe()
}
