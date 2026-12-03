/**
 * De persoonlijkheid van NEXUS AI: a style the person picks, how NEXUS addresses them, and a few
 * words of their own. The system prompt on the server stays the same (and cached); the style goes
 * along with each question as a short note, so it works the same for the server and for Ollama.
 * It only changes how NEXUS talks, never what it may do.
 */

export type AiStyle = 'standaard' | 'butler' | 'zakelijk' | 'coach' | 'vriendelijk'

export interface AiPersonality {
  style: AiStyle
  /** How NEXUS AI addresses the person; empty for no name. */
  name: string
  /** A few words of the person's own, e.g. "gebruik geen emoji". */
  extra: string
}

export const AI_STYLES: Record<AiStyle, { title: string; description: string; note: string | null }> = {
  standaard: { title: 'Standaard', description: 'Kort en concreet.', note: null },
  butler: {
    title: 'Butler',
    description: 'Beleefd en kalm, met af en toe een droge kwinkslag, altijd een stap vooruit.',
    note: 'Spreek als een beleefde, kalme butler: hoffelijk, beknopt, met af en toe een droge, subtiele kwinkslag. Denk een stap vooruit en stel kort de logische volgende stap voor.',
  },
  zakelijk: {
    title: 'Zakelijk',
    description: 'Zo kort mogelijk, geen beleefdheden, opsommingen waar het kan.',
    note: 'Wees zo kort mogelijk: geen begroeting, geen beleefdheidsformules, geen herhaling van de vraag. Gebruik opsommingen waar dat helpt.',
  },
  coach: {
    title: 'Coach',
    description: 'Motiverend en gericht op je studie en je doelen.',
    note: 'Spreek als een motiverende studiecoach: positief maar eerlijk, help de gebruiker vooruit met zijn studie en doelen, en eindig waar het past met één concrete volgende stap.',
  },
  vriendelijk: {
    title: 'Vriendelijk',
    description: 'Warm en informeel, als een maat.',
    note: 'Spreek warm en informeel, als een goede maat, met een luchtige toon. Blijf wel to the point.',
  },
}

export const AI_NAME_MAX = 40
export const AI_EXTRA_MAX = 300

export const AI_PERSONALITY_DEFAULTS: AiPersonality = { style: 'standaard', name: '', extra: '' }

const oneLine = (text: string, max: number) => text.replace(/\s+/g, ' ').trim().slice(0, max)

export function parseAiPersonality(raw: unknown): AiPersonality {
  if (typeof raw !== 'object' || raw === null) return { ...AI_PERSONALITY_DEFAULTS }
  const r = raw as Partial<AiPersonality>
  return {
    style: typeof r.style === 'string' && r.style in AI_STYLES ? r.style : 'standaard',
    name: typeof r.name === 'string' ? oneLine(r.name, AI_NAME_MAX) : '',
    extra: typeof r.extra === 'string' ? oneLine(r.extra, AI_EXTRA_MAX) : '',
  }
}

/** The note for the model, or null for the plain default. */
export function personalityNote(p: AiPersonality): string | null {
  const parts = [
    AI_STYLES[p.style].note,
    p.name ? `Spreek de gebruiker aan als ${p.name}.` : null,
    p.extra ? `Wens van de gebruiker over je stijl: ${p.extra}` : null,
  ].filter(Boolean)
  if (parts.length === 0) return null
  return `[Stijl van NEXUS AI (alleen hoe je praat, niet wat je mag doen): ${parts.join(' ')}]`
}
