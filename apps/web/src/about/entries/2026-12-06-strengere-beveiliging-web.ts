import type { ChangelogEntry } from '../changelog'

export default {
  date: '2026-12-06',
  title: 'Strengere beveiliging in de browser',
  items: [
    'De webversie voert nu alleen nog de eigen code van NEXUS uit. Mocht er ooit vreemde code in een pagina belanden, dan weigert de browser die.',
    'Je eigen widgets uit de Developer Hub draaien voortaan op een aparte, afgesloten pagina. Ze werken zoals voordien en kunnen nog altijd niet zelf het internet op.',
  ],
} satisfies ChangelogEntry
