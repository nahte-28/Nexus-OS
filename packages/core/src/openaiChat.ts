/**
 * NEXUS AI with another provider than Claude: any service that speaks the OpenAI chat format,
 * today NVIDIA's hosted Nemotron. NEXUS keeps its conversation in the Anthropic message shape; this
 * file translates that to /v1/chat/completions and the streamed answer (server-sent events) back to
 * the shape the NEXUS AI session expects. Pure logic, tested with the request and stream shapes of
 * the OpenAI chat API.
 */
import type { AiToolDef } from './aiTools'
import type { AiAnswer, AiBlock, AiMessage } from './ollama'

/** The one address the server sends NVIDIA requests to (no general proxy). */
export const NVIDIA_CHAT_URL = 'https://integrate.api.nvidia.com/v1/chat/completions'
export const NVIDIA_DEFAULT_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b'
/** Header that tells the NEXUS server which provider a request is for; absent means Claude. */
export const AI_PROVIDER_HEADER = 'x-nexus-ai-provider'
/** Header with the person's own NVIDIA key; never x-nexus-ai-key, which is for Anthropic keys only. */
export const NVIDIA_KEY_HEADER = 'x-nexus-nvidia-key'
export type AiProvider = 'claude' | 'nemotron'

const NVIDIA_KEY = /^nvapi-[A-Za-z0-9_-]{20,300}$/

/** A key without spaces around it; null when it does not look like an NVIDIA key. */
export function cleanNvidiaKey(raw: string): string | null {
  const key = raw.trim()
  return NVIDIA_KEY.test(key) ? key : null
}

/** "nvapi-…a1b2": enough to recognise your key, not enough to use it. */
export const nvidiaKeyHint = (key: string) => `nvapi-…${key.slice(-4)}`

/** The value of the provider header; anything unknown is Claude. */
export function parseProvider(raw: unknown): AiProvider {
  return raw === 'nemotron' ? 'nemotron' : 'claude'
}

export interface OpenAiToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}
export type OpenAiMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: OpenAiToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string }

export interface OpenAiChatRequest {
  model: string
  messages: OpenAiMessage[]
  tools?: Array<{ type: 'function'; function: { name: string; description: string; parameters: AiToolDef['input_schema'] } }>
  stream: true
  stream_options: { include_usage: true }
  max_tokens: number
  temperature: number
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

/**
 * The /v1/chat/completions request for a NEXUS AI conversation: same system prompt and actions as
 * Claude gets. Every tool call keeps its id, and every tool result answers the call with that id.
 */
export function toOpenAiChat(input: { model: string; system: string; messages: AiMessage[]; tools: AiToolDef[]; maxTokens?: number }): OpenAiChatRequest {
  const out: OpenAiMessage[] = [{ role: 'system', content: input.system }]
  for (const message of input.messages) {
    if (typeof message.content === 'string') {
      out.push({ role: message.role, content: message.content })
      continue
    }
    if (message.role === 'assistant') {
      const calls = message.content.filter((b): b is { type: 'tool_use'; id: string; name: string; input: unknown } => b.type === 'tool_use')
      const text = textOf(message.content)
      out.push({
        role: 'assistant',
        content: text || null,
        ...(calls.length > 0
          ? { tool_calls: calls.map((c) => ({ id: c.id, type: 'function' as const, function: { name: c.name, arguments: JSON.stringify(c.input ?? {}) } })) }
          : {}),
      })
      continue
    }
    // Tool results first (they directly follow the assistant's calls), then what the person typed.
    for (const block of message.content) {
      if (block.type !== 'tool_result') continue
      const r = block as { tool_use_id: string; content?: unknown; is_error?: boolean }
      out.push({ role: 'tool', tool_call_id: r.tool_use_id, content: (r.is_error ? 'Fout: ' : '') + resultText(r.content) })
    }
    const text = textOf(message.content)
    if (text) out.push({ role: 'user', content: text })
  }
  return {
    model: input.model,
    messages: out,
    stream: true,
    stream_options: { include_usage: true },
    max_tokens: input.maxTokens ?? 8000,
    temperature: 0.2,
    ...(input.tools.length > 0
      ? { tools: input.tools.map((t) => ({ type: 'function' as const, function: { name: t.name, description: t.description, parameters: t.input_schema } })) }
      : {}),
  }
}

/** An error whose text is a Dutch message that is safe to show the person. */
export class AiAnswerError extends Error {}

/** One streamed chunk, as far as NEXUS uses it. */
interface OpenAiChunk {
  model?: string
  choices?: Array<{
    delta?: { content?: string | null; tool_calls?: Array<{ index?: number; id?: string; function?: { name?: string; arguments?: string } }> }
    finish_reason?: string | null
  }>
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null
  error?: { message?: string } | string
}

/**
 * Reads the streamed answer line by line ("data: {...}" and a final "data: [DONE]"): [onText] for
 * each piece of text, and at the end the whole answer with its tool calls. A model's own reasoning
 * (reasoning_content) is not part of the answer and is ignored.
 */
export class OpenAiStream {
  private text = ''
  private calls = new Map<number, { id: string; name: string; args: string }>()
  private model = ''
  private usage = { input_tokens: 0, output_tokens: 0 }
  private finished = false
  private finish: string | null = null

  constructor(
    private readonly onText: (text: string) => void,
    private readonly label = 'nvidia',
  ) {}

  /** Feeds one line; throws with the service's own message when the stream reports an error. */
  line(raw: string): void {
    const trimmed = raw.trim()
    if (!trimmed.startsWith('data:')) return
    const data = trimmed.slice(5).trim()
    if (!data) return
    if (data === '[DONE]') {
      this.finished = true
      return
    }
    let chunk: OpenAiChunk
    try {
      chunk = JSON.parse(data) as OpenAiChunk
    } catch {
      return
    }
    // What the service says about its error is not passed on: it can echo the request.
    if (chunk.error) throw new AiAnswerError('De AI-dienst meldde een fout.')
    if (typeof chunk.model === 'string' && chunk.model) this.model = chunk.model
    if (chunk.usage) this.usage = { input_tokens: chunk.usage.prompt_tokens ?? 0, output_tokens: chunk.usage.completion_tokens ?? 0 }
    for (const choice of chunk.choices ?? []) {
      if (choice.finish_reason) this.finish = choice.finish_reason
      const piece = choice.delta?.content
      if (typeof piece === 'string' && piece) {
        this.text += piece
        this.onText(piece)
      }
      for (const call of choice.delta?.tool_calls ?? []) {
        const index = typeof call.index === 'number' ? call.index : 0
        const known = this.calls.get(index) ?? { id: '', name: '', args: '' }
        if (typeof call.id === 'string' && call.id) known.id = call.id
        if (typeof call.function?.name === 'string') known.name += call.function.name
        if (typeof call.function?.arguments === 'string') known.args += call.function.arguments
        this.calls.set(index, known)
      }
    }
  }

  get done(): boolean {
    return this.finished
  }

  /**
   * The finished answer. Throws (Dutch text) when it is not complete: the stream stopped early, ran
   * out of room, or a call's arguments are cut off. An action must never run with lost parameters.
   */
  result(): AiAnswer {
    if (!this.finished && !this.finish) throw new AiAnswerError('Het antwoord van de AI brak halverwege af. Probeer het opnieuw.')
    if (this.finish === 'length') throw new AiAnswerError('Het antwoord van de AI was te lang en werd afgekapt. Vraag het in kleinere stukken.')
    const stamp = Date.now().toString(36)
    const calls = [...this.calls.entries()]
      .sort((a, b) => a[0] - b[0])
      .filter(([, c]) => c.name)
      .map(([, c], i) => ({ id: c.id || `${this.label}_${stamp}_${i}`, name: c.name, input: parseArguments(c.args) }))
    return {
      role: 'assistant',
      content: [...(this.text ? [{ type: 'text' as const, text: this.text }] : []), ...calls.map((c) => ({ type: 'tool_use' as const, ...c }))],
      stop_reason: calls.length > 0 ? 'tool_use' : 'end_turn',
      model: this.model ? `${this.label}:${this.model}` : this.label,
      usage: this.usage,
    }
  }
}

/** The arguments of a call arrive as a JSON string; none at all means no arguments, broken JSON is an error. */
function parseArguments(raw: string): Record<string, unknown> {
  if (!raw.trim()) return {}
  try {
    const v = JSON.parse(raw) as unknown
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
  } catch {
    // Falls through to the error below.
  }
  throw new AiAnswerError('Een actie van de AI kwam niet compleet binnen. Probeer het opnieuw.')
}
