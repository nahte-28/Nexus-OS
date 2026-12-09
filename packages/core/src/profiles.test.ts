import { describe, expect, it } from 'vitest'
import {
  addProfileChange,
  agendaPhase,
  explainActive,
  lessonBlocks,
  parseAgendaRule,
  parseWorkRule,
  workPhase,
  parseProfileHistory,
  klashubLink,
  activeProfile,
  chooseProfile,
  defaultProfilesState,
  linkedEvents,
  calendarSources,
  plannedCalendarNotices,
  isWindowOpen,
  mergeFirstSync,
  moveItem,
  notificationPopsUp,
  newerState,
  nextLesson,
  parseProfilesState,
  linkedAllDay,
  profileApps,
  profileAppsWithModules,
  chooseProfileApps,
  DEFAULT_PROFILES,
  DEFAULT_WORK,
  PROFILE_IDS,
  SCHOOL_ONLY_APPS,
  type ProfilesState,
} from './profiles'

const ZONE = 'Europe/Brussels'
/** Brussels wall-clock time on a given date (October 2026 is summer time, UTC+2). */
const at = (iso: string) => new Date(iso).getTime()
const state = (): ProfilesState => {
  const s = defaultProfilesState()
  s.schedule.timeZone = ZONE
  return s
}

describe('profile schedule', () => {
  // 2026-10-20 is a Tuesday.
  it('switches to School Mode at 08:30, not at 08:29', () => {
    expect(activeProfile(state(), at('2026-10-20T08:29:00+02:00'))).toEqual({ id: 'personal', reason: 'default' })
    expect(activeProfile(state(), at('2026-10-20T08:30:00+02:00'))).toEqual({ id: 'school', reason: 'schedule' })
  })

  it('switches back at 18:00 and stays off at the weekend', () => {
    expect(activeProfile(state(), at('2026-10-20T17:59:00+02:00')).id).toBe('school')
    expect(activeProfile(state(), at('2026-10-20T18:00:00+02:00')).id).toBe('personal')
    expect(activeProfile(state(), at('2026-10-24T10:00:00+02:00')).id).toBe('personal') // Saturday
  })

  it('works out the right profile when NEXUS reopens mid-morning', () => {
    expect(activeProfile(state(), at('2026-10-21T11:00:00+02:00')).id).toBe('school')
  })

  it('keeps the wall-clock times across the switch to winter time', () => {
    // 2026-10-26 (Monday) is after the change to UTC+1.
    expect(activeProfile(state(), at('2026-10-26T08:30:00+01:00')).id).toBe('school')
    expect(activeProfile(state(), at('2026-10-26T08:29:00+01:00')).id).toBe('personal')
  })

  it('handles windows that run past midnight', () => {
    const s = state()
    s.schedule = { ...s.schedule, days: [5], start: '22:00', end: '06:00' }
    expect(isWindowOpen(s.schedule, at('2026-10-23T23:00:00+02:00'))).toBe(true) // Friday night
    expect(isWindowOpen(s.schedule, at('2026-10-24T05:59:00+02:00'))).toBe(true) // Saturday early
    expect(isWindowOpen(s.schedule, at('2026-10-24T06:00:00+02:00'))).toBe(false)
  })

  it('does nothing when automation is off', () => {
    const s = state()
    s.schedule.enabled = false
    expect(activeProfile(s, at('2026-10-20T10:00:00+02:00')).id).toBe('personal')
  })
})

describe('manual override', () => {
  it('keeps a manual Gaming Mode until the schedule window closes', () => {
    const s = chooseProfile(state(), 'gaming', at('2026-10-20T09:00:00+02:00'))
    expect(activeProfile(s, at('2026-10-20T12:00:00+02:00'))).toEqual({ id: 'gaming', reason: 'override' })
    expect(activeProfile(s, at('2026-10-20T18:00:00+02:00'))).toEqual({ id: 'personal', reason: 'default' })
  })

  it('keeps an "until I switch back" choice across schedule changes', () => {
    const s = chooseProfile(state(), 'developer', at('2026-10-20T07:00:00+02:00'), 'until-manual')
    expect(activeProfile(s, at('2026-10-20T10:00:00+02:00')).id).toBe('developer')
    expect(activeProfile(s, at('2026-10-21T20:00:00+02:00')).id).toBe('developer')
  })

  it('clears the override when you pick what the schedule would pick', () => {
    const t = at('2026-10-20T10:00:00+02:00')
    const gaming = chooseProfile(state(), 'gaming', t)
    const back = chooseProfile(gaming, 'school', t)
    expect(back.override).toBeNull()
    expect(back.revision).toBe(2)
  })
})

describe('sync and storage', () => {
  it('keeps the copy with the higher revision', () => {
    const a = { ...state(), revision: 3 }
    const b = { ...state(), revision: 5, defaultProfile: 'gaming' as const }
    expect(newerState(a, b)).toBe(b)
    expect(newerState(b, a)).toBe(b)
  })

  it('repairs broken or old stored data', () => {
    expect(parseProfilesState(null).defaultProfile).toBe('personal')
    const parsed = parseProfilesState({ schedule: { start: 'nope' }, defaultProfile: 'x', override: { profile: 'y' } })
    expect(parsed.schedule.start).toBe('08:30')
    expect(parsed.defaultProfile).toBe('personal')
    expect(parsed.override).toBeNull()
  })

  it('always shows Profiles, Settings and Help', () => {
    const apps = profileApps({ ...state().profiles.gaming, apps: [] })
    expect(apps).toEqual(['profiles', 'settings', 'help'])
  })
})

describe('apps per profiel', () => {
  it('shows modules in every profile until one hides them', () => {
    const gaming = { ...state().profiles.gaming, apps: ['notes', 'assistant'] as const }
    expect(profileAppsWithModules({ ...gaming, apps: [...gaming.apps] }, ['darts', 'teams'])).toEqual(['notes', 'assistant', 'darts', 'teams'])
    expect(profileAppsWithModules({ ...gaming, apps: ['darts', 'notes'], hidden: ['teams'] }, ['darts', 'teams'])).toEqual(['darts', 'notes'])
  })

  it('hides a module you untick here only, and keeps hidden modules that are off now', () => {
    const school = { ...state().profiles.school, hidden: ['gaming' as const] }
    const next = chooseProfileApps(school, ['agenda', 'teams', 'settings'], ['darts', 'teams'])
    expect(next).toEqual({ apps: ['agenda', 'teams'], hidden: ['gaming', 'darts'] })
    expect(chooseProfileApps({ ...school, hidden: ['darts'] }, ['agenda', 'darts'], ['darts']).hidden).toEqual([])
  })

  it('keeps the hidden modules when the profiles come back from sync', () => {
    const s = state()
    s.profiles.gaming = { ...s.profiles.gaming, hidden: ['darts', 'darts', 7 as never] }
    expect(parseProfilesState(JSON.parse(JSON.stringify(s))).profiles.gaming.hidden).toEqual(['darts'])
    expect(parseProfilesState(JSON.parse(JSON.stringify(defaultProfilesState()))).profiles.school.hidden).toEqual([])
  })
})

describe('next lesson', () => {
  const lessons = [
    { id: '1', day: 2, start: '09:45', end: '10:35', subject: 'Networking' },
    { id: '2', day: 2, start: '13:00', end: '13:50', subject: 'Wiskunde' },
    { id: '3', day: 4, start: '08:30', end: '09:20', subject: 'Engels' },
  ]

  it('finds the next lesson today, then on later days', () => {
    expect(nextLesson(lessons, at('2026-10-20T08:00:00+02:00'), ZONE)?.lesson.subject).toBe('Networking')
    expect(nextLesson(lessons, at('2026-10-20T10:00:00+02:00'), ZONE)?.lesson.subject).toBe('Networking') // still running
    expect(nextLesson(lessons, at('2026-10-20T11:00:00+02:00'), ZONE)?.lesson.subject).toBe('Wiskunde')
    expect(nextLesson(lessons, at('2026-10-20T15:00:00+02:00'), ZONE)).toMatchObject({ lesson: { subject: 'Engels' }, inDays: 2 })
    expect(nextLesson([], at('2026-10-20T15:00:00+02:00'), ZONE)).toBeNull()
  })

  it('never opens a calendar link as KlasHub', () => {
    expect(klashubLink(' https://klashub.vercel.app ')).toBe('https://klashub.vercel.app/')
    expect(klashubLink('https://apih.ap.be/ical/abc.ics')).toBeNull()
    expect(klashubLink('https://example.com/rooster.ics')).toBeNull()
    expect(klashubLink('webcal://apih.ap.be/x')).toBeNull()
    expect(klashubLink('http://klashub.vercel.app')).toBeNull()
    const s = parseProfilesState({ klashubUrl: 'https://apih.ap.be/ical/abc.ics' })
    expect(s.klashubUrl).toBe('https://klashub.vercel.app')
  })

  it('adds KlasHub to copies stored before it existed', () => {
    const old = { profiles: { school: { apps: ['notes', 'reminders'] }, gaming: { apps: ['notes'] } }, revision: 3 }
    const s = parseProfilesState(old)
    expect(s.profiles.school.apps).toEqual(['klashub', 'agenda', 'study', 'grades', 'habits', 'flashcards', 'insights', 'files', 'notes', 'reminders'])
    expect(s.profiles.gaming.apps).toEqual(['notes'])
    expect(s.klashubUrl).toBe('https://klashub.vercel.app')
    // Once upgraded, removing it sticks.
    const removed = parseProfilesState({ ...s, profiles: { ...s.profiles, school: { ...s.profiles.school, apps: ['notes'] } } })
    expect(removed.profiles.school.apps).toEqual(['notes'])
  })

  it('adds the Agenda app to copies stored before NEXUS Life, once', () => {
    const old = { schema: 2, profiles: { school: { apps: ['klashub', 'notes'] }, personal: { apps: ['notes'] }, gaming: { apps: ['notes'] } } }
    const s = parseProfilesState(old)
    expect(s.profiles.school.apps).toEqual(['klashub', 'agenda', 'study', 'grades', 'habits', 'flashcards', 'insights', 'files', 'notes'])
    expect(s.profiles.personal.apps).toEqual(['agenda', 'study', 'grades', 'habits', 'journal', 'flashcards', 'insights', 'finance', 'files', 'notes'])
    expect(s.profiles.gaming.apps).toEqual(['notes'])
    const removed = parseProfilesState({ ...s, profiles: { ...s.profiles, personal: { ...s.profiles.personal, apps: ['notes'] } } })
    expect(removed.profiles.personal.apps).toEqual(['notes'])
  })

  it('adds Studie after the Agenda in copies stored before it, once', () => {
    const s = parseProfilesState({ schema: 4, profiles: { school: { apps: ['klashub', 'agenda', 'notes'] }, personal: { apps: ['notes'] }, gaming: { apps: ['notes'] } } })
    expect(s.profiles.school.apps).toEqual(['klashub', 'agenda', 'study', 'grades', 'habits', 'flashcards', 'insights', 'notes'])
    expect(s.profiles.personal.apps).toEqual(['study', 'grades', 'habits', 'journal', 'flashcards', 'insights', 'finance', 'notes'])
    expect(s.profiles.gaming.apps).toEqual(['notes'])
    expect(parseProfilesState({ ...s, profiles: { ...s.profiles, school: { ...s.profiles.school, apps: ['notes'] } } }).profiles.school.apps).toEqual(['notes'])
  })

  it('adds the Dagboek after Gewoontes in Persoonlijk in copies stored before it, once', () => {
    const s = parseProfilesState({ schema: 11, profiles: { personal: { apps: ['habits', 'notes'] }, school: { apps: ['habits'] } } })
    expect(s.profiles.personal.apps).toEqual(['habits', 'journal', 'notes'])
    expect(s.profiles.school.apps).toEqual(['habits'])
    expect(parseProfilesState({ ...s, profiles: { ...s.profiles, personal: { ...s.profiles.personal, apps: ['notes'] } } }).profiles.personal.apps).toEqual(['notes'])
  })

  it('adds Financiën and its dashboard card to Persoonlijk in copies stored before it, once', () => {
    const s = parseProfilesState({ schema: 9, profiles: { personal: { apps: ['insights', 'notes'], widgets: ['deadlines', 'notes', 'devices'] }, gaming: { apps: ['notes'], widgets: ['devices'] } } })
    // Budget, the app before it, is replaced where it stood.
    expect(parseProfilesState({ schema: 10, profiles: { personal: { apps: ['notes', 'budget', 'insights'] } } }).profiles.personal.apps).toEqual(['notes', 'finance', 'insights', 'journal'])
    expect(s.profiles.personal.apps).toEqual(['insights', 'finance', 'notes', 'journal'])
    expect(s.profiles.personal.widgets).toEqual(['today', 'profile', 'agenda_week', 'deadlines', 'notes', 'finance', 'devices', 'habits', 'quick_note', 'focus_meter', 'goals', 'grades', 'weather', 'clock', 'shortcuts'])
    expect(s.profiles.gaming.widgets).toEqual(['profile', 'gaming', 'devices', 'clock', 'shortcuts'])
    const removed = parseProfilesState({ ...s, profiles: { ...s.profiles, personal: { ...s.profiles.personal, widgets: ['notes'] } } })
    expect(removed.profiles.personal.widgets).toEqual(['notes'])
  })

  it('keeps a calendar link from either side on the first sync of a device', () => {
    const browser = { ...defaultProfilesState(), calendarUrl: 'https://apih.ap.be/x.ics', revision: 4 }
    const phone = { ...defaultProfilesState(), defaultProfile: 'gaming' as const, revision: 9 }
    const merged = mergeFirstSync(phone, browser)
    expect(merged).toMatchObject({ defaultProfile: 'gaming', calendarUrl: 'https://apih.ap.be/x.ics', revision: 10 })
    // Nothing to add: the account copy stays as it is, so the device just adopts it.
    expect(mergeFirstSync({ ...defaultProfilesState(), revision: 1 }, browser)).toBe(browser)
  })

  it('keeps module switches and klasagenda choices on every device, merging them on the first sync', () => {
    const pc = { ...defaultProfilesState(), features: { teams: true, bridge: false }, classAgenda: { g1: false }, revision: 9 }
    const phone = { ...defaultProfilesState(), features: { teams: false, vault: true }, classAgenda: { g2: true }, revision: 4 }
    const merged = mergeFirstSync(pc, phone)
    expect(merged.features).toEqual({ teams: true, bridge: false, vault: true })
    expect(merged.classAgenda).toEqual({ g1: false, g2: true })
    expect(parseProfilesState({ ...pc, features: { teams: 'ja', nope: true, vault: false }, classAgenda: { g: 1, h: true } })).toMatchObject({ features: { vault: false }, classAgenda: { h: true } })
  })

  it('keeps other calendar links from both devices and drops bad ones', () => {
    const club = { id: 'c1', name: 'Voetbal', url: 'https://club.example.be/a.ics' }
    const work = { id: 'c2', name: 'Werk', url: 'https://outlook.office365.com/x/calendar.ics' }
    const pc = { ...defaultProfilesState(), extraCalendars: [club], revision: 9 }
    const phone = { ...defaultProfilesState(), extraCalendars: [{ ...club, id: 'other' }, work], revision: 4 }
    expect(mergeFirstSync(pc, phone).extraCalendars).toEqual([club, work])
    const parsed = parseProfilesState({ ...pc, extraCalendars: [club, { id: 'x', name: 'Thuis', url: 'https://nas.local/a.ics' }, { id: 'c1', name: 'dubbel', url: club.url }], extraEvents: { c1: { events: [{ start: 1, end: 2, subject: 'Match' }], syncedAt: 5 }, c9: 'nee' } })
    expect(parsed.extraCalendars).toEqual([club])
    expect(parsed.extraEvents).toEqual({ c1: { events: [{ start: 1, end: 2, subject: 'Match' }], syncedAt: 5 } })
    expect(linkedEvents(parsed)).toEqual([{ start: 1, end: 2, subject: 'Match', room: 'Voetbal', source: 'c1' }])
    expect(calendarSources({ ...parsed, googleUrl: 'x', calendarLook: { google: { color: 'red', hidden: true } } })).toEqual([
      { id: 'school', name: 'Lessen', color: 'blue', hidden: false, notify: false },
      { id: 'google', name: 'Google Agenda', color: 'red', hidden: true, notify: true },
      { id: 'c1', name: 'Voetbal', color: 'amber', hidden: false, notify: true },
    ])
    expect(parseProfilesState({ calendarLook: { c1: { color: 'green', hidden: 1 }, c2: { color: 'neon' } } }).calendarLook).toEqual({ c1: { color: 'green', hidden: false } })
  })

  it('plans a notice before calendar events for the phone and watch, not before lessons unless asked', () => {
    const now = Date.parse('2026-11-05T12:00:00Z')
    const match = { start: Date.parse('2026-11-05T19:00:00Z'), end: Date.parse('2026-11-05T22:00:00Z'), subject: 'Competitie' }
    const lesson = { start: Date.parse('2026-11-06T07:30:00Z'), end: Date.parse('2026-11-06T09:30:00Z'), subject: 'Netwerken' }
    const state = { ...defaultProfilesState(), calendarEvents: [lesson], extraCalendars: [{ id: 'c1', name: 'Darts', url: 'https://x.example/a.ics' }], extraEvents: { c1: { events: [match, { ...match, start: now + 60_000, subject: 'Te laat' }], syncedAt: now } } }
    expect(plannedCalendarNotices(state, now)).toEqual([{ ref: expect.stringMatching(/^calendar:c1:\d+:\w+$/), at: match.start - 30 * 60_000, title: '20:00 Competitie', text: 'Over 30 min · Darts' }])
    const withLessons = plannedCalendarNotices({ ...state, calendarLead: 60, calendarLook: { school: { color: 'blue', hidden: false, notify: true }, c1: { color: 'red', hidden: false, notify: false } } }, now)
    expect(withLessons.map((n) => [n.title, n.at])).toEqual([['08:30 Netwerken', lesson.start - 60 * 60_000]])
  })

  it('returns to the profile picked before school, not the default', () => {
    // Monday 07:30: Gaming by hand, before the window opens.
    let s = chooseProfile(state(), 'gaming', at('2026-10-19T07:30:00+02:00'))
    expect(s.override).toBeNull()
    expect(activeProfile(s, at('2026-10-19T07:45:00+02:00'))).toEqual({ id: 'gaming', reason: 'return' })
    expect(activeProfile(s, at('2026-10-19T09:00:00+02:00')).id).toBe('school')
    expect(activeProfile(s, at('2026-10-19T18:00:00+02:00'))).toEqual({ id: 'gaming', reason: 'return' })
    // Picking the default again forgets it.
    s = chooseProfile(s, 'personal', at('2026-10-19T19:00:00+02:00'))
    expect(s.returnProfile).toBeNull()
    expect(activeProfile(s, at('2026-10-19T19:00:00+02:00'))).toEqual({ id: 'personal', reason: 'default' })
  })

  it('ends a timed choice at its end time', () => {
    const until = at('2026-10-19T10:00:00+02:00')
    const s = chooseProfile(state(), 'gaming', at('2026-10-19T09:00:00+02:00'), 'until-time', until)
    expect(activeProfile(s, at('2026-10-19T09:59:00+02:00'))).toEqual({ id: 'gaming', reason: 'override' })
    expect(activeProfile(s, until).id).toBe('school')
    expect(parseProfilesState(JSON.parse(JSON.stringify(s))).override).toMatchObject({ mode: 'until-time', until })
  })

  it('lets chosen apps through while quiet', () => {
    const school = { ...defaultProfilesState().profiles.school, allowApps: ['Smartschool'] }
    expect(notificationPopsUp(school, 'smartschool ')).toBe(true)
    expect(notificationPopsUp(school, 'WhatsApp')).toBe(false)
    expect(notificationPopsUp(defaultProfilesState().profiles.personal, 'WhatsApp')).toBe(true)
  })

  it('moves an app up or down', () => {
    expect(moveItem(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b'])
    expect(moveItem(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c'])
  })
})

describe('profiles 2.0: profile by the agenda and why it is active', () => {
  const agendaState = (): ProfilesState => {
    const s = state()
    s.schedule = { ...s.schedule, enabled: false }
    s.agenda = { enabled: true, profile: 'school', leadMinutes: 10, bridgeMinutes: 60 }
    // Tuesday 2026-10-20: Wiskunde 08:30-10:00 from the school calendar, Fysica 10:30-12:00 in the timetable.
    s.calendarEvents = [{ start: at('2026-10-20T08:30:00+02:00'), end: at('2026-10-20T10:00:00+02:00'), subject: 'Wiskunde', room: 'A1' }]
    s.lessons = [
      { id: 'f', day: 2, start: '10:30', end: '12:00', subject: 'Fysica' },
      { id: 'dup', day: 2, start: '08:30', end: '10:00', subject: 'wiskunde' },
      { id: 'late', day: 2, start: '15:00', end: '16:00', subject: 'Labo' },
    ]
    return s
  }

  it('switches a little before a lesson, keeps it through short breaks and lets go after', () => {
    const s = agendaState()
    expect(activeProfile(s, at('2026-10-20T08:15:00+02:00'))).toEqual({ id: 'personal', reason: 'default' })
    expect(activeProfile(s, at('2026-10-20T08:21:00+02:00'))).toEqual({ id: 'school', reason: 'agenda' })
    expect(explainActive(s, at('2026-10-20T08:21:00+02:00'))).toBe('Les Wiskunde begint om 08:30')
    expect(explainActive(s, at('2026-10-20T09:00:00+02:00'))).toBe('Les Wiskunde, 08:30–10:00 in A1')
    expect(explainActive(s, at('2026-10-20T10:10:00+02:00'))).toBe('Pauze tussen Wiskunde en Fysica (10:30)')
    // Three hours until Labo is longer than the bridge.
    expect(activeProfile(s, at('2026-10-20T13:00:00+02:00')).reason).toBe('default')
    expect(lessonBlocks(s, at('2026-10-20T09:00:00+02:00')).filter((b) => b.subject.toLowerCase() === 'wiskunde')).toHaveLength(1)
    expect(agendaPhase({ ...s, agenda: { ...s.agenda, enabled: false } }, at('2026-10-20T09:00:00+02:00'))).toBeNull()
  })

  it('lets a choice by hand or by a flow win until the lesson ends, and names who chose', () => {
    const s = chooseProfile(agendaState(), 'gaming', at('2026-10-20T09:00:00+02:00'), 'until-change', undefined, 'flow Pauze')
    expect(activeProfile(s, at('2026-10-20T09:30:00+02:00'))).toEqual({ id: 'gaming', reason: 'override' })
    expect(explainActive(s, at('2026-10-20T09:30:00+02:00'))).toBe('Gekozen door flow Pauze, tot het schema wisselt')
    expect(activeProfile(s, at('2026-10-20T13:00:00+02:00')).id).toBe('personal')
    // Picking what the agenda already gives clears the choice.
    expect(chooseProfile(agendaState(), 'school', at('2026-10-20T09:00:00+02:00')).override).toBeNull()
  })

  it('keeps the rule and its history through storage', () => {
    const s = parseProfilesState(JSON.parse(JSON.stringify(agendaState())))
    expect(s.agenda).toEqual({ enabled: true, profile: 'school', leadMinutes: 10, bridgeMinutes: 60 })
    expect(parseProfilesState({}).agenda.enabled).toBe(false)
    expect(parseAgendaRule({ enabled: true, profile: 'x', leadMinutes: 7, bridgeMinutes: 30 })).toEqual({ enabled: true, profile: 'school', leadMinutes: 10, bridgeMinutes: 30 })
    let history = addProfileChange([], { at: 1, profile: 'school', from: null, reason: 'agenda', why: 'Les A' })
    expect(addProfileChange(history, { at: 2, profile: 'school', from: 'school', reason: 'agenda', why: 'Les A' })).toBe(history)
    history = addProfileChange(history, { at: 3, profile: 'personal', from: 'school', reason: 'default', why: 'Je standaardprofiel' })
    expect(parseProfileHistory(JSON.parse(JSON.stringify([...history, { at: 'x' }]))).map((c) => c.at)).toEqual([3, 1])
  })
})

describe('profile by the work rota', () => {
  const D = (iso: string) => at(iso)
  // Wednesday 2026-10-21: shift 09:00-17:00 in Google Agenda, a whole-day event and an unrelated one.
  const workState = (): ProfilesState => {
    const s = state()
    s.schedule = { ...s.schedule, enabled: false }
    s.work = { enabled: true, profile: 'developer', match: 'werken', leadMinutes: 15 }
    s.googleEvents = [
      { start: D('2026-10-21T09:00:00+02:00'), end: D('2026-10-21T17:00:00+02:00'), subject: 'Werken' },
      { start: D('2026-10-21T00:00:00+02:00'), end: D('2026-10-22T00:00:00+02:00'), subject: 'Werken thuis (hele dag)' },
      { start: D('2026-10-21T19:00:00+02:00'), end: D('2026-10-21T20:00:00+02:00'), subject: 'Tandarts' },
    ]
    s.extraCalendars = [{ id: 'club', name: 'Club', url: 'https://example.com/a.ics' }]
    s.extraEvents = { club: { syncedAt: 1, events: [{ start: D('2026-10-22T08:00:00+02:00'), end: D('2026-10-22T12:00:00+02:00'), subject: 'Extra WERKEN-shift' }] } }
    return s
  }

  it('switches a little before a shift and back after it, whatever the case of the title', () => {
    const s = workState()
    expect(activeProfile(s, D('2026-10-21T08:30:00+02:00'))).toEqual({ id: 'personal', reason: 'default' })
    expect(activeProfile(s, D('2026-10-21T08:45:00+02:00'))).toEqual({ id: 'developer', reason: 'work' })
    expect(explainActive(s, D('2026-10-21T08:50:00+02:00'))).toBe('Shift Werken begint om 09:00')
    expect(explainActive(s, D('2026-10-21T12:00:00+02:00'))).toBe('Shift Werken, 09:00–17:00')
    expect(activeProfile(s, D('2026-10-21T17:00:00+02:00')).reason).toBe('default')
    // A shift from another linked calendar counts too.
    expect(activeProfile(s, D('2026-10-22T09:00:00+02:00'))).toEqual({ id: 'developer', reason: 'work' })
  })

  it('ignores whole days, other titles, and an empty rule', () => {
    const s = workState()
    s.googleEvents = s.googleEvents.filter((e) => e.subject !== 'Werken')
    expect(workPhase(s, D('2026-10-21T12:00:00+02:00'))).toBeNull()
    expect(workPhase({ ...workState(), work: { ...s.work, enabled: false } }, D('2026-10-21T12:00:00+02:00'))).toBeNull()
    expect(workPhase({ ...workState(), work: { ...s.work, match: '  ' } }, D('2026-10-21T12:00:00+02:00'))).toBeNull()
    expect(workPhase({ ...workState(), work: { ...s.work, match: 'tandarts' } }, D('2026-10-21T19:30:00+02:00'))?.kind).toBe('during')
  })

  it('lets the hours and a lesson go first, and a choice by hand hold until the shift ends', () => {
    const lesson = workState()
    lesson.agenda = { enabled: true, profile: 'school', leadMinutes: 0, bridgeMinutes: 0 }
    lesson.calendarEvents = [{ start: D('2026-10-21T10:00:00+02:00'), end: D('2026-10-21T11:00:00+02:00'), subject: 'Wiskunde' }]
    expect(activeProfile(lesson, D('2026-10-21T10:30:00+02:00'))).toEqual({ id: 'school', reason: 'agenda' })
    expect(activeProfile(lesson, D('2026-10-21T11:30:00+02:00'))).toEqual({ id: 'developer', reason: 'work' })
    const hours = workState()
    hours.schedule = { ...hours.schedule, enabled: true, days: [3], start: '08:00', end: '18:00', profile: 'school' }
    expect(activeProfile(hours, D('2026-10-21T12:00:00+02:00'))).toEqual({ id: 'school', reason: 'schedule' })

    const s = chooseProfile(workState(), 'gaming', D('2026-10-21T12:00:00+02:00'))
    expect(activeProfile(s, D('2026-10-21T14:00:00+02:00'))).toEqual({ id: 'gaming', reason: 'override' })
    expect(activeProfile(s, D('2026-10-21T17:30:00+02:00')).reason).toBe('default')
    // Picking what the rota already gives clears the choice.
    expect(chooseProfile(workState(), 'developer', D('2026-10-21T12:00:00+02:00')).override).toBeNull()
  })

  it('repairs stored copies: older ones have the rule off, bad values fall back', () => {
    expect(parseProfilesState({}).work).toEqual({ enabled: false, profile: 'work', match: 'Werken', leadMinutes: 0 })
    expect(parseWorkRule({ enabled: true, profile: 'nope', match: '  Shift  ', leadMinutes: 7 })).toEqual({ enabled: true, profile: 'work', match: 'Shift', leadMinutes: 0 })
    expect(parseWorkRule({ match: 'x'.repeat(100) }).match).toHaveLength(40)
    expect(parseProfileHistory([{ at: 1, profile: 'developer', from: null, reason: 'work', why: 'Shift Werken' }])).toHaveLength(1)
    expect(parseProfilesState(JSON.parse(JSON.stringify(workState()))).work.match).toBe('werken')
  })

  it('has its own Werkshift profile without school apps, and old stored copies get it', () => {
    const work = DEFAULT_PROFILES.work
    expect(work.name).toBe('Werkshift')
    expect(work.apps.some((a) => SCHOOL_ONLY_APPS.includes(a))).toBe(false)
    expect(work.widgets).not.toContain('klashub')
    expect(PROFILE_IDS).toContain('work')
    // A copy saved before the profile existed has only four profiles: the fifth comes from the defaults.
    const old = JSON.parse(JSON.stringify(defaultProfilesState()))
    delete old.profiles.work
    expect(parseProfilesState(old).profiles.work.id).toBe('work')
    // The rota switches to it during a shift by default.
    expect(DEFAULT_WORK.profile).toBe('work')
  })
})

describe('all-day events in the profiles state', () => {
  it('keeps valid all-day events and drops broken ones', () => {
    const parsed = parseProfilesState({
      googleAllDay: [{ date: '2026-12-24', end: '2026-12-25', subject: 'Kerstavond' }, { date: 'x', end: 'y', subject: 'kapot' }],
      extraCalendars: [{ id: 'c1', name: 'Club', url: 'https://club.example.be/a.ics' }],
      extraEvents: { c1: { events: [], allDay: [{ date: '2026-12-28', end: '2026-12-31', subject: 'Kamp' }], syncedAt: 1 } },
    })
    expect(parsed.googleAllDay).toEqual([{ date: '2026-12-24', end: '2026-12-25', subject: 'Kerstavond' }])
    expect(linkedAllDay(parsed)).toEqual([
      { date: '2026-12-24', end: '2026-12-25', subject: 'Kerstavond', source: 'google' },
      { date: '2026-12-28', end: '2026-12-31', subject: 'Kamp', room: 'Club', source: 'c1' },
    ])
    expect(parseProfilesState(null).googleAllDay).toEqual([])
  })
})
