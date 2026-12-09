import { describe, expect, it, vi } from 'vitest'
import { defaultProfilesState, linkedEvents } from '@nexus/core'
import { visibleAllDay } from './agendaFeed'
import { calendarProblems, refreshCalendars, removeExtra, syncCalendar, syncExtra, syncGoogle } from './calendar'
import { ProfilesStore } from './store'

const NOW = Date.parse('2026-10-20T07:00:00Z')
const ICS = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;TZID=Europe/Brussels:20261020T083000\r\nDTEND;TZID=Europe/Brussels:20261020T101500\r\nSUMMARY:Networking\r\nEND:VEVENT\r\nEND:VCALENDAR'
const LINK = 'https://apih.ap.be/ical/student.ics'

describe('school calendar sync', () => {
  it('stores the lessons from the calendar link', async () => {
    const store = new ProfilesStore(() => NOW, defaultProfilesState())
    const fetch = vi.fn(async () => new Response(ICS))
    const error = await syncCalendar(LINK, store, { fetch, token: async () => 'token', now: () => NOW })
    expect(error).toBeNull()
    expect(fetch).toHaveBeenCalledWith('/api/calendar', expect.objectContaining({ method: 'POST', body: JSON.stringify({ url: LINK }) }))
    const { state } = store.getSnapshot()
    expect(state.calendarUrl).toBe(LINK)
    expect(state.calendarEvents).toEqual([{ start: Date.parse('2026-10-20T08:30:00+02:00'), end: Date.parse('2026-10-20T10:15:00+02:00'), subject: 'Networking' }])
  })

  it('explains what is wrong without touching the stored lessons', async () => {
    const store = new ProfilesStore(() => NOW, defaultProfilesState())
    const deps = { fetch: vi.fn(), token: async () => 'token', now: () => NOW }
    expect(await syncCalendar('https://example.com/x.ics', store, deps)).toMatch(/geen agendalink/)
    expect(await syncCalendar(LINK, store, { ...deps, token: async () => null })).toMatch(/Meld je aan/)
    const failing = { ...deps, fetch: vi.fn(async () => Response.json({ error: 'De agenda gaf een fout (404).' }, { status: 502 })) }
    expect(await syncCalendar(LINK, store, failing)).toBe('De agenda gaf een fout (404).')
    expect(deps.fetch).not.toHaveBeenCalled()
    expect(store.getSnapshot().state.calendarEvents).toEqual([])
  })

  it('stores a Google Agenda next to the lessons, and refuses other links', async () => {
    const store = new ProfilesStore(() => NOW, defaultProfilesState())
    const google = 'https://calendar.google.com/calendar/ical/me%40gmail.com/private-abc/basic.ics'
    const fetch = vi.fn(async () => new Response(ICS.replace('Networking', 'Tandarts')))
    const deps = { fetch, token: async () => 'token', now: () => NOW }
    expect(await syncGoogle(LINK, store, deps)).toMatch(/geen iCal-adres/)
    expect(await syncGoogle('https://calendar.google.com/calendar/embed?src=x', store, deps)).toMatch(/geen iCal-adres/)
    expect(await syncGoogle(google, store, deps)).toBeNull()
    const { state } = store.getSnapshot()
    expect(state).toMatchObject({ googleUrl: google, googleSyncedAt: NOW, calendarEvents: [] })
    expect(state.googleEvents.map((e) => e.subject)).toEqual(['Tandarts'])
  })
})

describe('other calendars', () => {
  const deps = (body = ICS) => ({ fetch: vi.fn(async () => new Response(body.replace('Networking', 'Training'))), token: async () => 'token', now: () => NOW })

  it('adds a calendar with its name, refreshes it in place and unlinks it', async () => {
    const store = new ProfilesStore(() => NOW, defaultProfilesState())
    const d = deps()
    expect(await syncExtra('webcal://club.example.be/agenda.ics', 'Voetbal', 'c1', store, d)).toBeNull()
    expect(d.fetch).toHaveBeenCalledWith('/api/calendar', expect.objectContaining({ body: JSON.stringify({ url: 'https://club.example.be/agenda.ics' }) }))
    let { state } = store.getSnapshot()
    expect(state.extraCalendars).toEqual([{ id: 'c1', name: 'Voetbal', url: 'https://club.example.be/agenda.ics' }])
    expect(linkedEvents(state)).toEqual([expect.objectContaining({ subject: 'Training', room: 'Voetbal' })])
    expect(await syncExtra('https://club.example.be/agenda.ics', 'Voetbal', 'c1', store, d)).toBeNull()
    expect(store.getSnapshot().state.extraCalendars).toHaveLength(1)
    expect(await syncExtra('https://club.example.be/agenda.ics', 'Nog eens', 'c2', store, d)).toMatch(/al gekoppeld/)
    removeExtra('c1', store)
    ;({ state } = store.getSnapshot())
    expect(state.extraCalendars).toEqual([])
    expect(state.extraEvents).toEqual({})
  })

  it('refuses local and IP addresses before asking the server', async () => {
    const store = new ProfilesStore(() => NOW, defaultProfilesState())
    const d = deps()
    for (const bad of ['http://club.example.be/a.ics', 'https://192.168.1.10/a.ics', 'https://localhost/a.ics', 'https://nas.local/a.ics', 'https://user:pw@club.example.be/a.ics'])
      expect(await syncExtra(bad, 'x', 'c1', store, d)).toMatch(/geen agendalink/)
    expect(d.fetch).not.toHaveBeenCalled()
  })
})

describe('keeping Google Agenda fresh', () => {
  const google = 'https://calendar.google.com/calendar/ical/me%40gmail.com/private-abc/basic.ics'

  it('fetches Google Agenda again after a quarter of an hour, school only after an hour', async () => {
    const store = new ProfilesStore(() => NOW, { ...defaultProfilesState(), calendarUrl: LINK, calendarSyncedAt: NOW - 20 * 60_000, googleUrl: google, googleSyncedAt: NOW - 20 * 60_000 })
    const fetch = vi.fn(async () => new Response(ICS.replace('Networking', 'Tandarts (verplaatst)')))
    expect(await refreshCalendars(store, undefined, NOW, { fetch, token: async () => 'token', now: () => NOW })).toEqual([])
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith('/api/calendar', expect.objectContaining({ body: JSON.stringify({ url: google }) }))
    expect(store.getSnapshot().state.googleEvents.map((e) => e.subject)).toEqual(['Tandarts (verplaatst)'])
  })

  it('remembers a failed Google fetch so the Agenda can show it, and forgets it after a good one', async () => {
    const store = new ProfilesStore(() => NOW, defaultProfilesState())
    const failing = { fetch: vi.fn(async () => Response.json({ error: 'De agenda gaf een fout (404).' }, { status: 502 })), token: async () => 'token', now: () => NOW }
    expect(await syncGoogle(google, store, failing)).toBe('De agenda gaf een fout (404).')
    expect(calendarProblems.getSnapshot().google).toBe('De agenda gaf een fout (404).')
    await syncGoogle(google, store, { ...failing, fetch: vi.fn(async () => new Response(ICS)) })
    expect(calendarProblems.getSnapshot().google).toBeUndefined()
  })
})

describe('all-day events', () => {
  const WITH_DAY = ICS.replace('END:VCALENDAR', 'BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261024\r\nDTEND;VALUE=DATE:20261026\r\nSUMMARY:Weekend weg\r\nEND:VEVENT\r\nEND:VCALENDAR')
  const google = 'https://calendar.google.com/calendar/ical/me%40gmail.com/private-abc/basic.ics'
  const deps = { fetch: vi.fn(async () => new Response(WITH_DAY)), token: async () => 'token', now: () => NOW }

  it('keeps them apart for Google Agenda and other calendars, never for school', async () => {
    const store = new ProfilesStore(() => NOW, defaultProfilesState())
    expect(await syncGoogle(google, store, deps)).toBeNull()
    expect(await syncExtra('https://club.example.be/agenda.ics', 'Voetbal', 'c1', store, deps)).toBeNull()
    expect(await syncCalendar(LINK, store, deps)).toBeNull()
    const { state } = store.getSnapshot()
    expect(state.googleAllDay).toEqual([{ date: '2026-10-24', end: '2026-10-26', subject: 'Weekend weg' }])
    expect(state.extraEvents.c1.allDay).toHaveLength(1)
    // Timed lists (busy time, notices, the time line) stay as they were.
    expect(state.googleEvents.map((e) => e.subject)).toEqual(['Networking'])
    expect(linkedEvents(state).every((e) => e.subject === 'Networking')).toBe(true)
    expect(state.calendarEvents.map((e) => e.subject)).toEqual(['Networking'])
  })

  it('shows them on each day they cover, without hidden calendars', async () => {
    const store = new ProfilesStore(() => NOW, defaultProfilesState())
    await syncGoogle(google, store, deps)
    await syncExtra('https://club.example.be/agenda.ics', 'Voetbal', 'c1', store, deps)
    const day = (d: number) => new Date(2026, 9, d).getTime()
    const { state } = store.getSnapshot()
    expect(visibleAllDay(state, day(24)).map((e) => e.source)).toEqual(['google', 'c1'])
    expect(visibleAllDay(state, day(25))).toHaveLength(2)
    expect(visibleAllDay(state, day(26))).toHaveLength(0)
    const hidden = { ...state, calendarLook: { c1: { color: 'green' as const, hidden: true } } }
    expect(visibleAllDay(hidden, day(24)).map((e) => e.source)).toEqual(['google'])
  })
})
