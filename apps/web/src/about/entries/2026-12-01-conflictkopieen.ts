import type { ChangelogEntry } from '../changelog'

export default {
  date: '2026-12-01',
  title: 'Geen valse conflictkopieën meer',
  items: [
    'Schreef je een notitie of agenda-item in stukjes, dan maakte NEXUS soms een "(conflictkopie)" van je eigen vorige versie, alsof een ander apparaat ze had aangepast. Dat gebeurt niet meer. Bestaande kopieën mag je gewoon verwijderen.',
    'Pas je echt hetzelfde aan op twee apparaten tegelijk, dan blijft de andere versie nog steeds bewaard als conflictkopie.',
  ],
} satisfies ChangelogEntry
