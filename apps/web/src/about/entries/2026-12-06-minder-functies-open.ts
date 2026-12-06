import type { ChangelogEntry } from '../changelog'

export default {
  date: '2026-12-06',
  title: 'Database nog wat beter afgeschermd',
  items: [
    'Zonder aanmelding kan niemand nog de hulpfuncties van de database oproepen, bijvoorbeeld om na te gaan of twee accounts bevriend zijn.',
    'Je merkt er niets van. In Database-check staat een nieuwe stap "Minder databasefuncties bereikbaar zonder login".',
  ],
} satisfies ChangelogEntry
