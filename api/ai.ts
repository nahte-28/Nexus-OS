import Anthropic from '@anthropic-ai/sdk'
import { aiAccess, aiErrorText, aiKey, aiProvider, allowedEmails, cors, DEFAULT_MODEL, env, json, nvidiaKey } from './_shared.js'
import { AI_SYSTEM_PROMPT, AI_TOOLS, NVIDIA_CHAT_URL, NVIDIA_DEFAULT_MODEL, AiAnswerError, OpenAiStream, toOpenAiChat, type AiMessage } from './_core.js'
import { readAloud } from './_voice.js'

export { allowedEmails, DEFAULT_MODEL }

/**
 * NEXUS AI: a thin, authenticated proxy to Claude. The model only proposes actions;
 * the NEXUS client runs a tool after the user allowed it, then sends the result back.
 *
 * Whoever sets their own Anthropic key in NEXUS AI sends it along (header x-nexus-ai-key) and
 * pays for their own requests; it is used for that request only, never stored here.
 *
 * Vercel environment variables:
 *   ANTHROPIC_API_KEY         optional, the shared key for the accounts below
 *   NEXUS_AI_ALLOWED_EMAILS   optional, comma-separated accounts that may use the shared key
 *   VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY   already set for the web app; used to check logins
 *   NEXUS_AI_MODEL            optional, defaults to claude-opus-5-5
 *   NEXUS_NEMOTRON_MODEL      optional, the Nemotron model on NVIDIA (defaults to nvidia/nemotron-3-ultra-550b-a55b)
 *
 * Nemotron (header x-nexus-ai-provider: nemotron) only runs on the person's own NVIDIA key, sent
 * in x-nexus-nvidia-key (never in x-nexus-ai-key); there is no shared NVIDIA key.
 */

const MAX_MESSAGES = 80
const MAX_BODY_BYTES = 400_000

export const SYSTEM_PROMPT = AI_SYSTEM_PROMPT
export const TOOLS = AI_TOOLS as Anthropic.Beta.BetaTool[]

/**
 * The actions the client allows (Intelligence 2.0: modules can be switched off for NEXUS AI).
 * Without a list, as from older apps, every action stays available; unknown names are ignored.
 */
export function pickTools(names: unknown): Anthropic.Beta.BetaTool[] {
  if (!Array.isArray(names)) return TOOLS
  const wanted = new Set(names.filter((n): n is string => typeof n === 'string'))
  return TOOLS.filter((t) => wanted.has(t.name))
}

/** Checks the shape of the conversation the client sends; returns an error text or null. */
export function checkMessages(messages: unknown): string | null {
  if (!Array.isArray(messages) || messages.length === 0) return 'Het gesprek is leeg.'
  if (messages.length > MAX_MESSAGES) return 'Dit gesprek is te lang. Begin een nieuw gesprek.'
  for (const m of messages) {
    if (typeof m !== 'object' || m === null) return 'Ongeldig bericht.'
    const { role, content } = m as { role?: unknown; content?: unknown }
    if (role !== 'user' && role !== 'assistant') return 'Ongeldige rol in het gesprek.'
    if (typeof content !== 'string' && !Array.isArray(content)) return 'Ongeldige inhoud in het gesprek.'
  }
  if ((messages[0] as { role: string }).role !== 'user') return 'Een gesprek begint met de gebruiker.'
  return null
}

export function OPTIONS(request: Request): Response {
  return new Response(null, { status: 204, headers: cors(request) })
}

export async function POST(request: Request): Promise<Response> {
  // /api/ai?voice=1 reads an answer aloud (api/_voice.ts); it shares this function for the Hobby limit.
  if (new URL(request.url).searchParams.has('voice')) return readAloud(request)
  const denied = await aiAccess(request, { nemotron: true })
  if (denied) return denied

  const raw = await request.text()
  if (raw.length > MAX_BODY_BYTES) return json(request, 413, 'Dit gesprek is te groot. Begin een nieuw gesprek.')
  let messages: Anthropic.Beta.BetaMessageParam[]
  let tools: Anthropic.Beta.BetaTool[]
  try {
    const parsed = JSON.parse(raw) as { messages: Anthropic.Beta.BetaMessageParam[]; tools?: unknown }
    messages = parsed.messages
    tools = pickTools(parsed.tools)
  } catch {
    return json(request, 400, 'Ongeldige aanvraag.')
  }
  const problem = checkMessages(messages)
  if (problem) return json(request, 400, problem)

  if (aiProvider(request) === 'nemotron') return nemotronAnswer(request, messages as unknown as AiMessage[], tools)

  const client = new Anthropic({ apiKey: aiKey(request) })
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: unknown) => controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))
      try {
        const stream = client.beta.messages.stream({
          model: env('NEXUS_AI_MODEL') ?? DEFAULT_MODEL,
          max_tokens: 16000,
          output_config: { effort: 'medium' },
          // On a policy decline the API re-runs the turn on a fallback model it picks.
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          cache_control: { type: 'ephemeral' },
          system: SYSTEM_PROMPT,
          ...(tools.length > 0 ? { tools } : {}),
          messages,
        })
        stream.on('text', (text) => send({ type: 'text', text }))
        const message = await stream.finalMessage()
        send({
          type: 'done',
          message: {
            role: 'assistant',
            content: message.content,
            stop_reason: message.stop_reason,
            model: message.model,
            usage: { input_tokens: message.usage.input_tokens, output_tokens: message.usage.output_tokens },
          },
        })
      } catch (err) {
        send({ type: 'error', message: aiErrorText(err, request) })
      } finally {
        controller.close()
      }
    },
  })
  return new Response(body, {
    headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', ...cors(request) },
  })
}

const NEMOTRON_TIMEOUT_MS = 55_000
const isTimeout = (err: unknown) => err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')

/** A Dutch message for an NVIDIA error status; says it is about the person's own key. */
export function nvidiaErrorText(status: number): string {
  if (status === 401 || status === 403) return 'Je NVIDIA-sleutel werkt niet. Kijk hem na in NEXUS AI › Eigen sleutel.'
  if (status === 404) return 'NVIDIA kent dit Nemotron-model niet (meer). Probeer het later opnieuw of kies Claude.'
  if (status === 429) return 'Even te veel aanvragen op je NVIDIA-sleutel, of je gratis limiet is op. Probeer het zo opnieuw.'
  return status >= 500 ? 'NVIDIA heeft het even druk of is stuk. Probeer het zo opnieuw.' : `De AI-dienst van NVIDIA gaf een fout (${status}).`
}

/**
 * The same conversation, answered by Nemotron on NVIDIA. NVIDIA's stream is translated to the same
 * NDJSON events as Claude's, so the app does not know the difference. Only the fixed NVIDIA address
 * is called, and the key is used for this request only.
 */
async function nemotronAnswer(request: Request, messages: AiMessage[], tools: Anthropic.Beta.BetaTool[]): Promise<Response> {
  const key = nvidiaKey(request)
  if (!key) return json(request, 400, 'Je NVIDIA-sleutel ziet er niet uit als een NVIDIA-sleutel (nvapi-...).')
  const model = env('NEXUS_NEMOTRON_MODEL') ?? NVIDIA_DEFAULT_MODEL
  const chat = toOpenAiChat({ model, system: SYSTEM_PROMPT, messages, tools: tools as unknown as typeof AI_TOOLS })
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      // The reader may be gone (closed tab); then there is nobody to tell.
      const send = (event: unknown) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))
        } catch {
          // Stream already closed.
        }
      }
      try {
        // Vercel stops a function after 60 s without a word; end earlier, with a message, instead.
        const upstream = await fetch(NVIDIA_CHAT_URL, {
          method: 'POST',
          signal: AbortSignal.any([AbortSignal.timeout(NEMOTRON_TIMEOUT_MS), request.signal]),
          headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', accept: 'text/event-stream' },
          body: JSON.stringify(chat),
        })
        if (!upstream.ok || !upstream.body) {
          send({ type: 'error', message: nvidiaErrorText(upstream.status) })
          return
        }
        const answer = new OpenAiStream((text) => send({ type: 'text', text }))
        const reader = upstream.body.pipeThrough(new TextDecoderStream()).getReader()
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
        send({ type: 'done', message: answer.result() })
      } catch (err) {
        // Only our own Dutch texts go to the app; what the service or the network says stays here.
        send({ type: 'error', message: err instanceof AiAnswerError ? err.message : isTimeout(err) ? 'NVIDIA antwoordde niet op tijd. Probeer een kortere vraag of probeer het zo opnieuw.' : 'NVIDIA is niet bereikbaar.' })
      } finally {
        try {
          controller.close()
        } catch {
          // Already closed.
        }
      }
    },
  })
  return new Response(body, {
    headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', ...cors(request) },
  })
}
