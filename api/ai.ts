import Anthropic from '@anthropic-ai/sdk'
import { aiAccess, aiErrorText, aiKey, allowedEmails, cors, DEFAULT_MODEL, env, json } from './_shared.js'
import { AI_SYSTEM_PROMPT, AI_TOOLS } from './_core.js'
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
  const denied = await aiAccess(request)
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
