import { useSyncExternalStore } from 'react'
import { cleanVoiceKey, voiceKeyHint } from '@nexus/core'
import { getValue, update } from '../state/db'

/**
 * Your own ElevenLabs key for the voices of NEXUS AI. Same care as your own Anthropic key
 * (ownKey.ts): it stays on this device, encrypted with a key the browser will not hand out, goes
 * along only with a request to read an answer aloud, is not synced or backed up, and signing out
 * removes it.
 */

export const VOICE_KEY_HEADER = 'x-nexus-tts-key'
const RECORD = 'ai-voice-key'

interface Sealed {
  wrap: CryptoKey
  iv: Uint8Array<ArrayBuffer>
  data: ArrayBuffer
  hint: string
  savedAt: number
}

/** Where the sealed key lives; the default is this device's IndexedDB. */
export interface VoiceKeyVault {
  load(): Promise<Sealed | undefined>
  save(value: Sealed): Promise<void>
  clear(): Promise<void>
}

const idbVault: VoiceKeyVault = {
  load: () => getValue<Sealed>('connect', RECORD),
  save: (value) => update('connect', { put: [value], key: RECORD }),
  clear: () => update('connect', { remove: [RECORD] }),
}

export interface VoiceKeyState {
  loaded: boolean
  hint: string | null
  savedAt: number | null
}

let vault: VoiceKeyVault = idbVault
let state: VoiceKeyState = { loaded: false, hint: null, savedAt: null }
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()
const set = (next: VoiceKeyState) => {
  state = next
  listeners.forEach((l) => l())
}

/** For tests: another place to keep the sealed key. */
export function setVoiceKeyVault(v: VoiceKeyVault): void {
  vault = v
  loading = null
  state = { loaded: false, hint: null, savedAt: null }
}

function load(): Promise<void> {
  loading ??= vault.load().then(
    (sealed) => set({ loaded: true, hint: sealed?.hint ?? null, savedAt: sealed?.savedAt ?? null }),
    () => set({ loaded: true, hint: null, savedAt: null }),
  )
  return loading
}

export async function saveVoiceKey(raw: string, now = Date.now()): Promise<void> {
  const key = cleanVoiceKey(raw)
  if (!key) throw new Error('Dat lijkt geen ElevenLabs-sleutel. Je maakt er een bij elevenlabs.io, onder Developers › API Keys.')
  const wrap = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrap, new TextEncoder().encode(key))
  const sealed: Sealed = { wrap, iv, data, hint: voiceKeyHint(key), savedAt: now }
  await vault.save(sealed)
  loading = Promise.resolve()
  set({ loaded: true, hint: sealed.hint, savedAt: now })
}

export async function removeVoiceKey(): Promise<void> {
  await vault.clear()
  loading = Promise.resolve()
  set({ loaded: true, hint: null, savedAt: null })
}

/** The key itself, only to send it along with a request to read something aloud. */
export async function readVoiceKey(): Promise<string | null> {
  const sealed = await vault.load().catch(() => undefined)
  if (!sealed) return null
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.iv }, sealed.wrap, sealed.data)
    return cleanVoiceKey(new TextDecoder().decode(plain))
  } catch {
    return null
  }
}

export function useVoiceKey(): VoiceKeyState {
  void load()
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}
