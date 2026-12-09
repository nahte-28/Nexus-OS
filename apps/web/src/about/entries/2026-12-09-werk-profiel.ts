import type { ChangelogEntry } from '../changelog'

export default {
  date: '2026-12-09',
  title: 'Een eigen Werkshift-profiel',
  items: [
    'Er is een vijfde profiel bijgekomen: Werkshift, met je afspraken, taken en notities en zonder schoolapps. Je werkrooster kiest het nu standaard.',
    'Je kunt het zoals de andere profielen aanpassen in Profielen. Heb je het werkrooster al aan met een ander profiel, dan blijft dat zoals het was.',
    'Flows op de server kennen het Werkshift-profiel nog niet: een flow die dit profiel kiest, werkt alleen als NEXUS op dat moment open staat.',
  ],
} satisfies ChangelogEntry
