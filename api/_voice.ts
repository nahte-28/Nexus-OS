import { capVoiceText, cleanVoiceKey, isVoiceId, VOICE_MODEL } from './_core.js'
import { cors, emailForToken, json } from './_shared.js'

/**
 * NEXUS AI reads an answer aloud with an ElevenLabs voice. Served by api/ai.ts at /api/ai?voice=1:
 * the Hobby plan of Vercel allows at most 12 functions, so this is no function of its own. The key is the person's own (header
 * x-nexus-tts-key): they pay for their own use, and it is used for this one request, never stored
 * or logged here. Only the voices in NEXUS_VOICES and a fixed ElevenLabs URL are reachable, so this
 * is no general proxy. Any signed-in account may use it.
 */

const MAX_BODY_BYTES = 20_000
const OUTPUT_FORMAT = 'mp3_44100_64'

/** A Dutch message for an error answer of ElevenLabs. */
export function voiceErrorText(status: number, body: unknown): string {
  const detail = (body as { detail?: { status?: string; message?: string } | string } | null)?.detail
  const code = typeof detail === 'object' && detail ? `${detail.status ?? ''} ${detail.message ?? ''}` : String(detail ?? '')
  if (status === 401) return 'Je ElevenLabs-sleutel werkt niet. Kijk hem na in NEXUS AI › Spraak.'
  if (status === 402 || /paid_plan|library|payment/i.test(code)) {
    return 'Deze stem komt uit de ElevenLabs-bibliotheek, en die werkt via de API alleen met een betaald ElevenLabs-abonnement. Kies een van de standaardstemmen (Sarah, Matilda, George of Will), of neem een abonnement.'
  }
  if (status === 429 || /quota|limit/i.test(code)) return 'Je ElevenLabs-tegoed is op, of je zit even aan de limiet. Probeer het later opnieuw.'
  if (status === 404 || /voice_not_found/i.test(code)) return 'Deze stem is niet beschikbaar op je ElevenLabs-account.'
  return `ElevenLabs gaf een fout (${status}).`
}

export async function readAloud(request: Request): Promise<Response> {
  const key = cleanVoiceKey(request.headers.get('x-nexus-tts-key') ?? '')
  if (!key) return json(request, 400, 'Zet eerst je eigen ElevenLabs-sleutel in NEXUS AI › Spraak.')
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json(request, 401, 'Meld je aan om een stem te gebruiken.')
  let email: string | null
  try {
    email = await emailForToken(token)
  } catch (err) {
    return json(request, 503, err instanceof Error ? err.message : 'Aanmelding controleren mislukt.')
  }
  if (!email) return json(request, 401, 'Je sessie is verlopen. Meld je opnieuw aan.')

  const raw = await request.text()
  if (raw.length > MAX_BODY_BYTES) return json(request, 413, 'Deze tekst is te lang om voor te lezen.')
  let text: string
  let voice: string
  try {
    const parsed = JSON.parse(raw) as { text?: unknown; voice?: unknown }
    if (typeof parsed.text !== 'string' || !parsed.text.trim() || !isVoiceId(parsed.voice)) throw new Error('bad')
    text = capVoiceText(parsed.text.trim())
    voice = parsed.voice
  } catch {
    return json(request, 400, 'Ongeldige aanvraag.')
  }

  let upstream: Response
  try {
    upstream = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=${OUTPUT_FORMAT}`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: VOICE_MODEL, language_code: 'nl' }),
      signal: AbortSignal.timeout(25_000),
    })
  } catch {
    return json(request, 502, 'ElevenLabs is niet bereikbaar.')
  }
  if (!upstream.ok) {
    const body = await upstream.json().catch(() => null)
    return json(request, upstream.status === 429 ? 429 : 502, voiceErrorText(upstream.status, body))
  }
  return new Response(upstream.body, { status: 200, headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store', ...cors(request) } })
}
