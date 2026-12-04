import { describe, expect, it } from 'vitest'
import { capVoiceText, cleanVoiceKey, isVoiceId, NEXUS_VOICES, voiceKeyHint, VOICE_MAX_CHARS } from './voices'

describe('voices', () => {
  it('offers eight voices with their own id, four of them for the free ElevenLabs plan', () => {
    expect(NEXUS_VOICES).toHaveLength(8)
    expect(new Set(NEXUS_VOICES.map((v) => v.id)).size).toBe(8)
    expect(NEXUS_VOICES.filter((v) => v.free)).toHaveLength(4)
    expect(isVoiceId(NEXUS_VOICES[0].id)).toBe(true)
    expect(isVoiceId('21m00Tcm4TlvDq8ikWAM')).toBe(false)
    expect(isVoiceId(null)).toBe(false)
  })

  it('accepts a key that looks like an ElevenLabs key, not an Anthropic one', () => {
    expect(cleanVoiceKey('  sk_0123456789abcdef0123456789abcdef  ')).toBe('sk_0123456789abcdef0123456789abcdef')
    expect(cleanVoiceKey('kort')).toBeNull()
    expect(cleanVoiceKey('sk-ant-0123456789abcdef0123456789')).toBeNull()
    expect(cleanVoiceKey('met spatie 0123456789abcdef0123456789')).toBeNull()
    expect(voiceKeyHint('sk_0123456789abcdef0123456789abcdef')).toBe('…cdef')
  })

  it('cuts long text at the end of a sentence', () => {
    expect(capVoiceText('Kort.')).toBe('Kort.')
    const long = 'Dit is een zin. '.repeat(400)
    const cut = capVoiceText(long)
    expect(cut.length).toBeLessThanOrEqual(VOICE_MAX_CHARS)
    expect(cut.endsWith('zin.')).toBe(true)
    expect(capVoiceText('a'.repeat(3000))).toHaveLength(VOICE_MAX_CHARS)
  })
})
