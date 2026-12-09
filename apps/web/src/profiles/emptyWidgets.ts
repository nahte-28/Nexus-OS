import { useSyncExternalStore } from 'react'
import { activeHabits, agendaDay, appointmentsOf, calendarSources, isDue, linkedEvents, nextCalendarEvent, nextLesson, nextOccurrence, openDeadlines, type WidgetId } from '@nexus/core'
import { useConnect } from '../connect/ConnectContext'
import { habitsStore } from '../habits/store'
import { lifeStore } from '../life/store'
import { remindersStore } from '../reminders/store'
import { useNotes } from '../state/useNotes'
import { visibleAllDay } from './agendaFeed'
import { useProfiles } from './store'

const DAY_MS = 86_400_000
const startOfDay = (t: number) => {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/**
 * The dashboard widgets that have nothing to show right now: the same checks the widgets use for
 * their empty state ("Niets gepland.", "Nog geen notities."). The grid makes those one row low.
 */
export function useEmptyWidgets(now: number): ReadonlySet<WidgetId> {
  const { state } = useProfiles()
  const life = useSyncExternalStore(lifeStore.subscribe, lifeStore.getSnapshot)
  const reminders = useSyncExternalStore(remindersStore.subscribe, remindersStore.getSnapshot)
  const habits = useSyncExternalStore(habitsStore.subscribe, habitsStore.getSnapshot)
  const { notes } = useNotes()
  const { state: connect } = useConnect()

  const input = { calendarEvents: state.calendarEvents, googleEvents: linkedEvents(state), timetable: state.lessons, items: life, reminders }
  const hidden = new Set(calendarSources(state).filter((c) => c.hidden).map((c) => c.id))
  // A day with only an all-day event (a birthday, a holiday) is not empty either.
  const dayEmpty = (day: number) => agendaDay(input, day).every((e) => 'source' in e && e.source && hidden.has(e.source)) && visibleAllDay(state, day).length === 0
  const today = startOfDay(now)

  const empty = new Set<WidgetId>()
  if (dayEmpty(today)) empty.add('today')
  // +1 hour per step keeps each start on the right day across a time change, like the widget.
  if (Array.from({ length: 7 }, (_, i) => startOfDay(today + i * DAY_MS + 3_600_000)).every(dayEmpty)) empty.add('agenda_week')
  const upcoming = openDeadlines(life).length + appointmentsOf(life).filter((a) => nextOccurrence(a, now)).length + reminders.length
  if (upcoming === 0) empty.add('deadlines')
  if (!nextCalendarEvent(state.calendarEvents, now) && !nextLesson(state.lessons, now, state.schedule.timeZone)) empty.add('next_class')
  if (notes.length === 0) empty.add('notes')
  if (connect.unread === 0 && connect.inbox.length === 0) empty.add('notifications')
  if (activeHabits(habits).filter((h) => isDue(h, now)).length === 0) empty.add('habits')
  return empty
}
