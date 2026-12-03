import { describe, expect, it } from 'vitest'
import { AI_PERSONALITY_DEFAULTS, parseAiPersonality, personalityNote } from './aiPersonality'

describe('de persoonlijkheid van NEXUS AI', () => {
  it('adds nothing for the default style', () => {
    expect(personalityNote(AI_PERSONALITY_DEFAULTS)).toBeNull()
  })

  it('writes the style, the name and the wish of the person as one note', () => {
    const note = personalityNote({ style: 'butler', name: 'Ethan', extra: 'Gebruik geen emoji.' })
    expect(note).toMatch(/^\[Stijl van NEXUS AI \(alleen hoe je praat, niet wat je mag doen\): Spreek als een beleefde, kalme butler/)
    expect(note).toContain('Spreek de gebruiker aan als Ethan.')
    expect(note).toContain('Wens van de gebruiker over je stijl: Gebruik geen emoji.')
    expect(personalityNote({ style: 'standaard', name: 'Ethan', extra: '' })).toBe('[Stijl van NEXUS AI (alleen hoe je praat, niet wat je mag doen): Spreek de gebruiker aan als Ethan.]')
  })

  it('reads stored settings safely and keeps them short', () => {
    expect(parseAiPersonality(null)).toEqual(AI_PERSONALITY_DEFAULTS)
    expect(parseAiPersonality({ style: 'piraat', name: '  Ethan\n', extra: 'x'.repeat(400) })).toEqual({ style: 'standaard', name: 'Ethan', extra: 'x'.repeat(300) })
    expect(parseAiPersonality({ style: 'coach' }).style).toBe('coach')
  })
})
