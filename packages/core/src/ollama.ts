/**
 * NEXUS AI on the person's own computer: talks to Ollama (https://ollama.com) instead of the NEXUS
 * server, so nothing leaves the computer. NEXUS keeps its conversation in the Anthropic message
 * shape; this file translates that to Ollama's /api/chat and the streamed answer back. Pure logic,
 * tested with the request and answer shapes from Ollama's API documentation (docs/api.md).
 */
import type { AiToolDef } from './aiTools'

export const OLLAMA_DEFAULT_URL = 'http://127.0.0.1:11434'
export const OLLAMA_DEFAULT_MODEL = 'qwen3'

/** The parts of an Anthropic message NEXUS AI sends: text, tool calls and tool results. */
export type AiBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | { type: 'tool_result'; tool_use_id: string; content?: unknown; is_error?: boolean }
  | { type: string; [key: string]: unknown }
export interface AiMessage {
  role: 'user' | 'assistant'
  content: string | AiBlock[]
}

export interface OllamaMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  tool_calls?: Array<{ function: { name: string; arguments: Record<string, unknown> } }>
  tool_name?: string
}
export interface OllamaChatRequest {
  model: string
  messages: OllamaMessage[]
  tools?: Array<{ type: 'function'; function: { name: string; description: string; parameters: AiToolDef['input_schema'] } }>
  stream: true
}

/**
 * Only an Ollama on this computer: "alleen lokaal" means the notes and agenda NEXUS AI reads never
 * go to another machine. Returns the cleaned base URL, or null.
 */
export function localOllamaUrl(raw: string): string | null {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (host !== '127.0.0.1' && host !== 'localhost' && host !== '::1') return null
  if (url.username || url.password || url.search || url.hash) return null
  return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`
}

const textOf = (blocks: AiBlock[]) =>
  blocks
    .filter((b): b is { type: 'text'; text: string } => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('\n')

function resultText(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) return textOf(content as AiBlock[])
  return ''
}

/** The /api/chat request for a NEXUS AI conversation: same system prompt and actions as the server. */
export function toOllamaChat(input: { model: string; system: string; messages: AiMessage[]; tools: AiToolDef[] }): OllamaChatRequest {
  const out: OllamaMessage[] = [{ role: 'system', content: input.system }]
  // A tool result only says which call it answers; Ollama wants the tool's name.
  const names = new Map<string, string>()
  for (const message of input.messages) {
    if (typeof message.content === 'string') {
      out.push({ role: message.role, content: message.content })
      continue
    }
    if (message.role === 'assistant') {
      const calls = message.content.filter((b): b is { type: 'tool_use'; id: string; name: string; input: unknown } => b.type === 'tool_use')
      for (const call of calls) names.set(call.id, call.name)
      out.push({
        role: 'assistant',
        content: textOf(message.content),
        ...(calls.length > 0
          ? { tool_calls: calls.map((c) => ({ function: { name: c.name, arguments: (c.input ?? {}) as Record<string, unknown> } })) }
          : {}),
      })
      continue
    }
    for (const block of message.content) {
      if (block.type !== 'tool_result') continue
      const r = block as { tool_use_id: string; content?: unknown; is_error?: boolean }
      out.push({ role: 'tool', tool_name: names.get(r.tool_use_id) ?? '', content: (r.is_error ? 'Fout: ' : '') + resultText(r.content) })
    }
    const text = textOf(message.content)
    if (text) out.push({ role: 'user', content: text })
  }
  return {
    model: input.model,
    messages: out,
    stream: true,
    ...(input.tools.length > 0
      ? { tools: input.tools.map((t) => ({ type: 'function' as const, function: { name: t.name, description: t.description, parameters: t.input_schema } })) }
      : {}),
  }
}

/** One line of Ollama's streamed answer, as far as NEXUS uses it. */
interface OllamaChunk {
  model?: string
  message?: { content?: string; tool_calls?: Array<{ function?: { name?: unknown; arguments?: unknown } }> }
  done?: boolean
  prompt_eval_count?: number
  eval_count?: number
  error?: string
}

/** The finished answer, in the shape the NEXUS AI session expects from the server. */
export interface AiAnswer {
  role: 'assistant'
  content: Array<{ type: 'text'; text: string } | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }>
  stop_reason: 'end_turn' | 'tool_use'
  model: string
  usage: { input_tokens: number; output_tokens: number }
}

/**
 * Reads Ollama's streamed answer line by line: [onText] for each piece of text, and at the end the
 * whole answer with its tool calls (Ollama gives them no id, so NEXUS numbers them).
 */
export class OllamaAnswer {
  private text = ''
  private calls: Array<{ name: string; input: Record<string, unknown> }> = []
  private model = ''
  private usage = { input_tokens: 0, output_tokens: 0 }
  private finished = false

  constructor(private readonly onText: (text: string) => void) {}

  /** Feeds one line; throws with Ollama's own message when it reports an error. */
  line(raw: string): void {
    const trimmed = raw.trim()
    if (!trimmed) return
    const chunk = JSON.parse(trimmed) as OllamaChunk
    if (typeof chunk.error === 'string') throw new Error(chunk.error)
    if (typeof chunk.model === 'string') this.model = chunk.model
    const piece = chunk.message?.content
    if (typeof piece === 'string' && piece) {
      this.text += piece
      this.onText(piece)
    }
    for (const call of chunk.message?.tool_calls ?? []) {
      const name = call.function?.name
      const args = call.function?.arguments
      if (typeof name !== 'string' || !name) continue
      // Some models send the arguments as a JSON string instead of an object.
      const input = typeof args === 'string' ? safeObject(args) : args && typeof args === 'object' ? (args as Record<string, unknown>) : {}
      this.calls.push({ name, input })
    }
    if (chunk.done) {
      this.finished = true
      this.usage = { input_tokens: chunk.prompt_eval_count ?? 0, output_tokens: chunk.eval_count ?? 0 }
    }
  }

  get done(): boolean {
    return this.finished
  }

  result(): AiAnswer {
    const stamp = Date.now().toString(36)
    return {
      role: 'assistant',
      content: [
        ...(this.text ? [{ type: 'text' as const, text: this.text }] : []),
        ...this.calls.map((c, i) => ({ type: 'tool_use' as const, id: `ollama_${stamp}_${i}`, name: c.name, input: c.input })),
      ],
      stop_reason: this.calls.length > 0 ? 'tool_use' : 'end_turn',
      model: this.model ? `ollama:${this.model}` : 'ollama',
      usage: this.usage,
    }
  }
}

function safeObject(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw) as unknown
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** The model names from Ollama's /api/tags, for the picker in settings. */
export function ollamaModels(raw: unknown): string[] {
  const models = (raw as { models?: unknown } | null)?.models
  if (!Array.isArray(models)) return []
  return models
    .map((m) => (m && typeof m === 'object' ? (m as { name?: unknown }).name : undefined))
    .filter((n): n is string => typeof n === 'string' && n.length > 0)
    .sort()
}
