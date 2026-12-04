/**
 * The voices people can pick for NEXUS AI when it reads an answer aloud (ElevenLabs). The ids are
 * the only ones the server will ask ElevenLabs for, so the endpoint is no general speech proxy.
 */

export interface NexusVoice {
  id: string
  name: string
  /** One line for the picker, in Dutch. */
  about: string
  /** A default ElevenLabs voice: works with the free ElevenLabs plan too. The others need a paid plan. */
  free?: boolean
}

export const NEXUS_VOICES: readonly NexusVoice[] = [
  { id: 'tRyB8BgRzpNUv3o2XWD4', name: 'Walter', about: 'Warme Vlaamse mannenstem.' },
  { id: 'ANHrhmaFeVN0QJaa0PhL', name: 'Vlaamse vrouwenstem', about: 'Levendig, met veel variatie in de stem.' },
  { id: 's7Z6uboUuE4Nd8Q2nye6', name: 'Hans', about: 'Kalme, heldere Vlaamse mannenstem.' },
  { id: 'OlBRrVAItyi00MuGMbna', name: 'Roos', about: 'Rustige Nederlandse vrouwenstem, alsof ze het aan een vriend uitlegt.' },
  // The default voices of ElevenLabs: English-speaking voices that read Dutch with an accent.
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah', about: 'Zachte vrouwenstem.', free: true },
  { id: 'XrExE9yKIg1WjnnlVkGX', name: 'Matilda', about: 'Vriendelijke vrouwenstem.', free: true },
  { id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George', about: 'Warme mannenstem.', free: true },
  { id: 'bIHbv24MWmeRgasZH58o', name: 'Will', about: 'Vriendelijke, jonge mannenstem.', free: true },
]

export function isVoiceId(value: unknown): value is string {
  return typeof value === 'string' && NEXUS_VOICES.some((v) => v.id === value)
}

/** The ElevenLabs model: fast, cheap per letter and good in Dutch. */
export const VOICE_MODEL = 'eleven_flash_v2_5'

/** The most letters one request may read aloud; longer answers are cut at a sentence. */
export const VOICE_MAX_CHARS = 2000

/** An ElevenLabs key without spaces around it; null when it does not look like one. */
export function cleanVoiceKey(raw: string): string | null {
  const key = raw.trim()
  return /^[A-Za-z0-9_-]{20,200}$/.test(key) && !key.startsWith('sk-ant-') ? key : null
}

/** "sk_…a1b2": enough to recognise your key, not enough to use it. */
export const voiceKeyHint = (key: string) => `…${key.slice(-4)}`

/** Cuts text to at most [max] letters, at the end of a sentence when there is one. */
export function capVoiceText(text: string, max = VOICE_MAX_CHARS): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), cut.lastIndexOf('\n'))
  return end > max / 2 ? cut.slice(0, end + 1) : cut
}
