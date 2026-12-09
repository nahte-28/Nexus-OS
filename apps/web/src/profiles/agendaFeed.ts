import { agendaDay, allDayOn, calendarSources, linkedAllDay, localDate, type AgendaEntry, type AgendaInput, type AllDayEvent } from '@nexus/core'
import type { ProfilesState } from '@nexus/core'

const hiddenSources = (state: ProfilesState) => new Set(calendarSources(state).filter((c) => c.hidden).map((c) => c.id))

/** The agenda of one day without the calendars the person hid; shared by the dashboard and the notch. */
export function visibleAgendaDay(input: AgendaInput, state: ProfilesState, dayStart: number): AgendaEntry[] {
  const hidden = hiddenSources(state)
  return agendaDay(input, dayStart).filter((e) => !('source' in e && e.source && hidden.has(e.source)))
}

/** The all-day events (birthdays, holidays) of linked calendars on the local day of [dayStart], hidden calendars left out. */
export function visibleAllDay(state: ProfilesState, dayStart: number): AllDayEvent[] {
  const hidden = hiddenSources(state)
  return allDayOn(linkedAllDay(state), localDate(dayStart)).filter((e) => !hidden.has(e.source ?? 'google'))
}
