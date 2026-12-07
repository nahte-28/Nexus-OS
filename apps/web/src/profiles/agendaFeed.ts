import { agendaDay, calendarSources, type AgendaEntry, type AgendaInput } from '@nexus/core'
import type { ProfilesState } from '@nexus/core'

/** The agenda of one day without the calendars the person hid; shared by the dashboard and the notch. */
export function visibleAgendaDay(input: AgendaInput, state: ProfilesState, dayStart: number): AgendaEntry[] {
  const hidden = new Set(calendarSources(state).filter((c) => c.hidden).map((c) => c.id))
  return agendaDay(input, dayStart).filter((e) => !('source' in e && e.source && hidden.has(e.source)))
}
