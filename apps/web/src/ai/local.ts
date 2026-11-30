import { AI_SYSTEM_PROMPT, AI_TOOLS, localOllamaUrl, OLLAMA_DEFAULT_MODEL, OLLAMA_DEFAULT_URL, OllamaAnswer, ollamaModels, toOllamaChat, type AiMessage } from '@nexus/core'
import { readStorage, writeStorage } from '../state/storage'
import type { Transport } from './session'

type DoneMessage = Extract<Parameters<Parameters<Transport>[1]>[0], { type: 'done' }>['message']

/**
 * "Alleen lokaal": NEXUS AI talks to Ollama on this computer instead of the NEXUS server, so the
 * notes and agenda it reads never leave the computer. A setting of this device only: another
 * computer may not have Ollama.
 */
export interface LocalAi {
  on: boolean
  url: string
  model: string
}

const KEY = 'nexus.ai.local'
const DEFAULTS: LocalAi = { on: false, url: OLLAMA_DEFAULT_URL, model: OLLAMA_DEFAULT_MODEL }

function read(): LocalAi {
  let raw: Partial<LocalAi> | null = null
  try {
    raw = JSON.parse(readStorage(KEY) ?? 'null') as Partial<LocalAi> | null
  } catch {
    // Broken value: start from the defaults.
  }
  return {
    on: raw?.on === true,
    url: typeof raw?.url === 'string' && localOllamaUrl(raw.url) ? raw.url : DEFAULTS.url,
    model: typeof raw?.model === 'string' && raw.model.trim() ? raw.model.trim() : DEFAULTS.model,
  }
}

let current = read()
const listeners = new Set<() => void>()

export const localAiStore = {
  getSnapshot: () => current,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  set(patch: Partial<LocalAi>) {
    current = { ...current, ...patch }
    writeStorage(KEY, JSON.stringify(current))
    listeners.forEach((l) => l())
  },
}

/** Dutch help for the one thing that usually goes wrong: Ollama refuses NEXUS's origin, or is off. */
export function ollamaHelp(url: string): string {
  return `Ollama is niet bereikbaar op ${url}. Start Ollama, en zet de omgevingsvariabele OLLAMA_ORIGINS op ${location.origin} (Windows: Systeem › Geavanceerde systeeminstellingen › Omgevingsvariabelen), en start Ollama daarna opnieuw.`
}

/** The models Ollama has on this computer, or an error text. */
export async function listOllamaModels(rawUrl: string): Promise<string[] | string> {
  const url = localOllamaUrl(rawUrl)
  if (!url) return 'Alleen een Ollama op deze computer kan: http://127.0.0.1:11434 of http://localhost:11434.'
  try {
    const response = await fetch(`${url}/api/tags`)
    if (!response.ok) return `Ollama gaf een fout (${response.status}).`
    return ollamaModels(await response.json())
  } catch {
    return ollamaHelp(url)
  }
}

/** Sends the conversation to Ollama on this computer and streams the answer, like the server does. */
export function ollamaTransport(settings: () => LocalAi = localAiStore.getSnapshot): Transport {
  return async (messages, onEvent, tools) => {
    const { url: rawUrl, model } = settings()
    const url = localOllamaUrl(rawUrl)
    if (!url) throw new Error('Alleen een Ollama op deze computer kan. Kijk het adres na in NEXUS AI › Wat NEXUS AI mag zien.')
    const wanted = tools ? new Set(tools) : null
    const body = toOllamaChat({
      model,
      system: AI_SYSTEM_PROMPT,
      messages: messages as AiMessage[],
      tools: AI_TOOLS.filter((t) => !wanted || wanted.has(t.name)),
    })
    let response: Response
    try {
      response = await fetch(`${url}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    } catch {
      throw new Error(ollamaHelp(url))
    }
    if (!response.ok || !response.body) {
      const err = (await response.json().catch(() => null)) as { error?: string } | null
      const why = err?.error ?? `fout ${response.status}`
      throw new Error(response.status === 404 ? `Ollama kent het model "${model}" niet (${why}). Kies een ander model of haal het op met: ollama pull ${model}` : `Ollama gaf een fout: ${why}`)
    }
    const answer = new OllamaAnswer((text) => onEvent({ type: 'text', text }))
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (value) buffer += value
      let newline: number
      while ((newline = buffer.indexOf('\n')) >= 0) {
        answer.line(buffer.slice(0, newline))
        buffer = buffer.slice(newline + 1)
      }
      if (done) break
    }
    answer.line(buffer)
    // Same shape as the server's answer; the session only reads text and tool_use blocks.
    onEvent({ type: 'done', message: answer.result() as unknown as DoneMessage })
  }
}

/** Server or local, chosen again for every question, so switching takes effect at once. */
export function chooseTransport(server: Transport, local: Transport = ollamaTransport()): Transport {
  return (messages, onEvent, tools) => (localAiStore.getSnapshot().on ? local : server)(messages, onEvent, tools)
}
