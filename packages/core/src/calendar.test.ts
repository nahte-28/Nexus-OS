import { describe, expect, it } from 'vitest'
import { allDayLine, allDayOn, calendarUrl, icsUrl, googleCalendarUrl, isAllDayEvent, nextCalendarEvent, parseIcs, parseIcsAllDay } from './calendar'

const ics = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Brussels:20261020T083000',
  'DTEND;TZID=Europe/Brussels:20261020T101500',
  'SUMMARY:Networking',
  'LOCATION:B204\\, Ellermanstraat',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART:20261103T090000',
  'DTEND:20261103T110000',
  'SUMMARY:Wiskunde (winter',
  ' tijd)', // a folded line: the leading space is dropped
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART:20261021T120000Z',
  'DTEND:20261021T130000Z',
  'SUMMARY:Engels',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20261022',
  'SUMMARY:Vrije dag',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')

const from = Date.parse('2026-10-19T00:00:00Z')
const to = Date.parse('2026-11-30T00:00:00Z')

describe('school calendar', () => {
  it('reads timed lessons in school time, across summer and winter time', () => {
    const events = parseIcs(ics, from, to)
    expect(events.map((e) => e.subject)).toEqual(['Networking', 'Engels', 'Wiskunde (wintertijd)'])
    expect(events[0]).toMatchObject({ start: Date.parse('2026-10-20T08:30:00+02:00'), room: 'B204, Ellermanstraat' })
    expect(events[2].start).toBe(Date.parse('2026-11-03T09:00:00+01:00'))
    expect(events[1].end).toBe(Date.parse('2026-10-21T13:00:00Z'))
  })

  it('keeps only the requested period', () => {
    expect(parseIcs(ics, Date.parse('2026-10-21T00:00:00Z'), Date.parse('2026-10-22T00:00:00Z')).map((e) => e.subject)).toEqual(['Engels'])
  })

  it('finds the running or next lesson', () => {
    const events = parseIcs(ics, from, to)
    expect(nextCalendarEvent(events, Date.parse('2026-10-20T09:00:00+02:00'))?.subject).toBe('Networking')
    expect(nextCalendarEvent(events, Date.parse('2026-10-20T11:00:00+02:00'))?.subject).toBe('Engels')
    expect(nextCalendarEvent(events, Date.parse('2026-12-01T00:00:00Z'))).toBeNull()
  })

  it('only accepts https links on the school host', () => {
    expect(calendarUrl(' https://apih.ap.be/ical/abc.ics ')).toBe('https://apih.ap.be/ical/abc.ics')
    expect(calendarUrl('webcal://apih.ap.be/ical/abc.ics')).toBe('https://apih.ap.be/ical/abc.ics')
    expect(calendarUrl('http://apih.ap.be/x')).toBeNull()
    expect(calendarUrl('https://example.com/x.ics')).toBeNull()
    expect(calendarUrl('https://user:pw@apih.ap.be/x')).toBeNull()
    expect(calendarUrl('geen link')).toBeNull()
  })

  it('accepts only the iCal address of Google Agenda', () => {
    const link = 'https://calendar.google.com/calendar/ical/me%40gmail.com/private-abc/basic.ics'
    expect(googleCalendarUrl(` ${link} `)).toBe(link)
    expect(googleCalendarUrl('https://calendar.google.com/calendar/embed?src=me')).toBeNull()
    expect(googleCalendarUrl('https://apih.ap.be/ical/x.ics')).toBeNull()
  })
})

const vevent = (...lines: string[]) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT']
const cal = (...events: string[][]) => ['BEGIN:VCALENDAR', ...events.flat(), 'END:VCALENDAR'].join('\r\n')

describe('repeating events', () => {
  it('repeats weekly on several days, in local time across the change to winter time', () => {
    const ics = cal(vevent('UID:sport', 'BEGIN:VALARM', 'SUMMARY:Herinnering', 'END:VALARM', 'DTSTART;TZID=Europe/Brussels:20261020T190000', 'DTEND;TZID=Europe/Brussels:20261020T200000', 'RRULE:FREQ=WEEKLY;BYDAY=TU,TH;COUNT=4', 'SUMMARY:Sport'))
    const starts = parseIcs(ics, from, to).map((e) => e.start)
    expect(parseIcs(ics, from, to)[0].subject).toBe('Sport')
    expect(starts).toEqual(['2026-10-20T19:00:00+02:00', '2026-10-22T19:00:00+02:00', '2026-10-27T19:00:00+01:00', '2026-10-29T19:00:00+01:00'].map(Date.parse))
  })

  it('skips EXDATE, moves a RECURRENCE-ID, drops cancelled times and stops at UNTIL', () => {
    const ics = cal(
      vevent('UID:a', 'DTSTART:20261019T080000Z', 'DTEND:20261019T090000Z', 'RRULE:FREQ=DAILY;UNTIL=20261023T235959Z', 'EXDATE:20261020T080000Z', 'SUMMARY:Lopen'),
      vevent('UID:a', 'RECURRENCE-ID:20261021T080000Z', 'DTSTART:20261021T100000Z', 'DTEND:20261021T110000Z', 'SUMMARY:Lopen (later)'),
      vevent('UID:a', 'RECURRENCE-ID:20261022T080000Z', 'DTSTART:20261022T080000Z', 'DTEND:20261022T090000Z', 'STATUS:CANCELLED', 'SUMMARY:Lopen'),
    )
    expect(parseIcs(ics, from, to).map((e) => [e.subject, new Date(e.start).toISOString()])).toEqual([
      ['Lopen', '2026-10-19T08:00:00.000Z'],
      ['Lopen (later)', '2026-10-21T10:00:00.000Z'],
      ['Lopen', '2026-10-23T08:00:00.000Z'],
    ])
  })

  it('repeats monthly on the same date and keeps only the requested period', () => {
    const ics = cal(vevent('UID:m', 'DTSTART:20260131T120000Z', 'DTEND:20260131T130000Z', 'RRULE:FREQ=MONTHLY;INTERVAL=1', 'SUMMARY:Huur'))
    // February, April, June and September have no 31st.
    expect(parseIcs(ics, Date.parse('2026-01-01T00:00:00Z'), Date.parse('2026-09-01T00:00:00Z')).map((e) => new Date(e.start).toISOString().slice(5, 10))).toEqual([
      '01-31',
      '03-31',
      '05-31',
      '07-31',
      '08-31',
    ])
  })
})

describe('Google repeat rules', () => {
  const months = (ics: string) => parseIcs(ics, Date.parse('2026-11-01T00:00:00Z'), Date.parse('2027-03-01T00:00:00Z')).map((e) => new Date(e.start).toISOString().slice(0, 10))

  it('reads "monthly on day 24" (BYMONTHDAY) and "yearly" (BYMONTH) like plain rules', () => {
    expect(months(cal(vevent('UID:h', 'DTSTART:20261124T120000Z', 'DTEND:20261124T130000Z', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=24', 'SUMMARY:Huur')))).toEqual(['2026-11-24', '2026-12-24', '2027-01-24', '2027-02-24'])
    expect(months(cal(vevent('UID:y', 'DTSTART:20251201T120000Z', 'DTEND:20251201T130000Z', 'RRULE:FREQ=YEARLY;BYMONTH=12;BYMONTHDAY=1', 'SUMMARY:Feest')))).toEqual(['2026-12-01'])
  })

  it('reads "monthly on the second Tuesday" and "on the last Friday"', () => {
    expect(months(cal(vevent('UID:t', 'DTSTART;TZID=Europe/Brussels:20261110T190000', 'DTEND;TZID=Europe/Brussels:20261110T200000', 'RRULE:FREQ=MONTHLY;BYDAY=2TU', 'SUMMARY:Club')))).toEqual(['2026-11-10', '2026-12-08', '2027-01-12', '2027-02-09'])
    expect(months(cal(vevent('UID:f', 'DTSTART:20261127T120000Z', 'DTEND:20261127T130000Z', 'RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=3', 'SUMMARY:Borrel')))).toEqual(['2026-11-27', '2026-12-25', '2027-01-29'])
  })

  it('moves one occurrence of a monthly series to another day', () => {
    const ics = cal(
      vevent('UID:t', 'DTSTART;TZID=Europe/Brussels:20261110T190000', 'DTEND;TZID=Europe/Brussels:20261110T200000', 'RRULE:FREQ=MONTHLY;BYDAY=2TU', 'SUMMARY:Club'),
      vevent('UID:t', 'RECURRENCE-ID;TZID=Europe/Brussels:20261208T190000', 'DTSTART;TZID=Europe/Brussels:20261210T190000', 'DTEND;TZID=Europe/Brussels:20261210T200000', 'SUMMARY:Club'),
    )
    expect(months(ics)).toEqual(['2026-11-10', '2026-12-10', '2027-01-12', '2027-02-09'])
  })
})

describe('icsUrl', () => {
  it('takes public https and webcal links, not local ones', () => {
    expect(icsUrl(' webcal://club.example.be/a.ics ')).toBe('https://club.example.be/a.ics')
    for (const bad of ['http://club.example.be/a.ics', 'https://10.0.0.1/a.ics', 'https://[::1]/a.ics', 'https://nas.local/a.ics', 'https://intranet/a.ics', 'ftp://x.example/a.ics'])
      expect(icsUrl(bad)).toBeNull()
  })
})

describe('all-day events', () => {
  const ics = (...events: string[]) => ['BEGIN:VCALENDAR', ...events.flatMap((e) => ['BEGIN:VEVENT', e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n')

  it('reads a one-day and a multi-day event as dates', () => {
    const text = ics('DTSTART;VALUE=DATE:20261224\r\nDTEND;VALUE=DATE:20261225\r\nSUMMARY:Kerstavond', 'DTSTART;VALUE=DATE:20261228\r\nDTEND;VALUE=DATE:20261231\r\nSUMMARY:Skireis\r\nLOCATION:Oostenrijk')
    expect(parseIcsAllDay(text, '2026-12-20', '2027-01-10')).toEqual([
      { date: '2026-12-24', end: '2026-12-25', subject: 'Kerstavond' },
      { date: '2026-12-28', end: '2026-12-31', subject: 'Skireis', room: 'Oostenrijk' },
    ])
  })

  it('gives one day when DTEND is missing', () => {
    expect(parseIcsAllDay(ics('DTSTART;VALUE=DATE:20261224\r\nSUMMARY:X'), '2026-12-01', '2027-01-01')).toEqual([{ date: '2026-12-24', end: '2026-12-25', subject: 'X' }])
  })

  it('leaves timed events to parseIcs, and parseIcs leaves all-day events out', () => {
    const text = ics('DTSTART;VALUE=DATE:20261224\r\nSUMMARY:Hele dag', 'DTSTART:20261224T090000Z\r\nDTEND:20261224T100000Z\r\nSUMMARY:Les')
    expect(parseIcsAllDay(text, '2026-12-01', '2027-01-01').map((e) => e.subject)).toEqual(['Hele dag'])
    expect(parseIcs(text, Date.UTC(2026, 11, 1), Date.UTC(2027, 0, 1)).map((e) => e.subject)).toEqual(['Les'])
  })

  it('expands a yearly birthday, with an EXDATE and a moved year', () => {
    const text = ics(
      'UID:b1\r\nDTSTART;VALUE=DATE:20200310\r\nDTEND;VALUE=DATE:20200311\r\nRRULE:FREQ=YEARLY\r\nEXDATE;VALUE=DATE:20270310\r\nSUMMARY:Verjaardag Jan',
      'UID:b1\r\nRECURRENCE-ID;VALUE=DATE:20280310\r\nDTSTART;VALUE=DATE:20280311\r\nDTEND;VALUE=DATE:20280312\r\nSUMMARY:Verjaardag Jan (feest)',
    )
    expect(parseIcsAllDay(text, '2026-01-01', '2029-01-01')).toEqual([
      { date: '2026-03-10', end: '2026-03-11', subject: 'Verjaardag Jan' },
      { date: '2028-03-11', end: '2028-03-12', subject: 'Verjaardag Jan (feest)' },
    ])
  })

  it('keeps an event that started before the range but still runs, and skips cancelled ones', () => {
    const text = ics('DTSTART;VALUE=DATE:20261228\r\nDTEND;VALUE=DATE:20270105\r\nSUMMARY:Kerstvakantie', 'DTSTART;VALUE=DATE:20270102\r\nSTATUS:CANCELLED\r\nSUMMARY:Weg')
    expect(parseIcsAllDay(text, '2027-01-01', '2027-02-01')).toEqual([{ date: '2026-12-28', end: '2027-01-05', subject: 'Kerstvakantie' }])
  })

  it('finds the events on a day, the end day excluded', () => {
    const events = [{ date: '2026-12-28', end: '2026-12-31', subject: 'Skireis' }]
    expect(allDayOn(events, '2026-12-28')).toHaveLength(1)
    expect(allDayOn(events, '2026-12-30')).toHaveLength(1)
    expect(allDayOn(events, '2026-12-31')).toHaveLength(0)
  })

  it('checks stored all-day events', () => {
    expect(isAllDayEvent({ date: '2026-12-24', end: '2026-12-25', subject: 'X' })).toBe(true)
    expect(isAllDayEvent({ date: '2026-12-24', end: '2026-12-24', subject: 'X' })).toBe(false)
    expect(isAllDayEvent({ date: '24/12', end: '2026-12-25', subject: 'X' })).toBe(false)
    expect(isAllDayEvent({ start: 1, end: 2, subject: 'X' })).toBe(false)
  })

  it('writes one line for the Dagstart', () => {
    const ev = (subject: string) => ({ date: '2026-12-24', end: '2026-12-25', subject })
    expect(allDayLine([ev('Kerstavond'), ev('Kerstavond')], '2026-12-24')).toBe('Hele dag: Kerstavond')
    expect(allDayLine([ev('A'), ev('B'), ev('C'), ev('D')], '2026-12-24')).toBe('Hele dag: A, B, en nog 2')
    expect(allDayLine([ev('A')], '2026-12-25')).toBeNull()
  })
})
