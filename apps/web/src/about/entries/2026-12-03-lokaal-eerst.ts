import type { ChangelogEntry } from '../changelog'

export default {
  date: '2026-12-03',
  title: 'Lokaal eerst, anders de cloud',
  items: [
    'Bij "Alleen lokaal (Ollama)" kun je nu "Lokaal eerst, anders de cloud" aanzetten. Staat Ollama uit of kent het je model niet, dan stelt NEXUS AI dezelfde vraag aan de server in plaats van te stoppen.',
    'NEXUS AI zegt in het gesprek wanneer een vraag naar de cloud ging. Zonder dat vinkje blijft alles op je computer, zoals voordien.',
  ],
} satisfies ChangelogEntry
