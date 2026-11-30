import { describe, expect, it } from 'vitest'
import { checkCommand, LAUNCHER_COMMANDS } from './launcher'
import { localDateTime, quickCommand } from './quickCommand'

// Monday 30 November 2026, 14:00 local time.
const NOW = new Date(2026, 10, 30, 14, 0).getTime()
const APPS = [
  { id: 'agenda' as const, title: 'Agenda' },
  { id: 'notes' as const, title: 'Notities' },
  { id: 'gaming' as const, title: 'Gaming Companion' },
]
const q = (text: string) => quickCommand(text, NOW, APPS)

describe('quickCommand', () => {
  it('opens an app by name', () => {
    expect(q('open de agenda')).toEqual({ kind: 'open', app: 'agenda', summary: 'Agenda openen' })
    expect(q('Notities openen')).toMatchObject({ kind: 'open', app: 'notes' })
    expect(q('open iets onbekends')).toBeNull()
  })

  it('fills in a reminder with the moment from the sentence', () => {
    const r = q('herinner me morgen om 9u aan de bib')
    expect(r).toMatchObject({ kind: 'command', id: 'reminder.new', values: { title: 'de bib', at: '2026-12-01T09:00' } })
    expect(q('herinnering vrijdag 14:30 tandarts')).toMatchObject({ id: 'reminder.new', values: { title: 'tandarts', at: '2026-12-04T14:30' } })
  })

  it('fills in a deadline', () => {
    expect(q('deadline verslag Linux vrijdag')).toMatchObject({ id: 'deadline.new', values: { title: 'verslag Linux', dueAt: '2026-12-04T23:59' } })
    expect(q('labo indienen tegen 3/12 12u')).toMatchObject({ id: 'deadline.new', values: { dueAt: '2026-12-03T12:00' } })
  })

  it('makes a note, switches profile and starts focus or gaming', () => {
    expect(q('nieuwe notitie: idee voor Nexus')).toMatchObject({ id: 'note.new', values: { title: 'idee voor Nexus' } })
    expect(q('wissel naar gaming')).toMatchObject({ id: 'profile.switch', values: { profile: 'gaming' } })
    expect(q('profiel werk')).toMatchObject({ values: { profile: 'school' } })
    expect(q('start focus')).toMatchObject({ id: 'focus.start' })
    expect(q('start gaming')).toMatchObject({ id: 'gaming.start' })
  })

  it('leaves ordinary searches alone', () => {
    for (const text of ['linux', 'chmod oefeningen', 'ag', 'wat moet ik nog doen']) expect(q(text)).toBeNull()
  })

  it('only fills in values the command accepts', () => {
    for (const text of ['herinner me morgen om 9u aan de bib', 'deadline verslag vrijdag', 'notitie x', 'profiel school', 'start focus']) {
      const r = q(text)
      if (r?.kind !== 'command') throw new Error(text)
      const command = LAUNCHER_COMMANDS.find((c) => c.id === r.id)!
      expect(checkCommand(command, r.values, NOW)).toBeNull()
    }
  })
})

describe('localDateTime', () => {
  it('writes local time for a datetime-local field', () => {
    expect(localDateTime(new Date(2026, 0, 5, 7, 3).getTime())).toBe('2026-01-05T07:03')
  })
})
