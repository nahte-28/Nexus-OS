import type { ChangelogEntry } from '../changelog'

export default {
  date: '2026-12-09',
  title: 'Profiel wisselen volgens je werkrooster',
  items: [
    'NEXUS kan nu van profiel wisselen tijdens je werkshifts. Zet het aan in Profielen › Automatisch › Volgens je werkrooster, kies het profiel en de naam van je shift in je agenda (bv. Werken).',
    'Het leest je shifts uit je gekoppelde Google Agenda of een andere gekoppelde agenda. Een uurschema of les gaat voor, en flows op de server volgen je werkrooster niet.',
  ],
} satisfies ChangelogEntry
