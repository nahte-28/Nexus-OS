/**
 * "Vraag het aan je data": what NEXUS AI may read about the person's own grades, habits and focus
 * time, as compact JSON built on the device. Read-only; only what the module in "Wat NEXUS AI mag
 * zien" allows is ever asked for. Finance reuses financeFacts (totals only, no descriptions).
 */
import { activeCourses, courseResult, gradesOverview, type GradesState } from './grades'
import { activeHabits, completion, dateKey, isDone, isDue, streak, type HabitsState } from './habits'
import { isoWeek, mondayOf } from './review'

const DAY = 24 * 60 * 60_000
/** Weeks the AI can ask about; the focus log keeps about 60 days. */
export const AI_DATA_MAX_WEEKS = 12
const WEEKDAYS = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag']

const round1 = (n: number) => Math.round(n * 10) / 10

function startOfDay(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}
const shiftDay = (dayStart: number, n: number) => startOfDay(dayStart + n * DAY + 3_600_000)

/** Every course with its parts, mark so far, what the rest needs and the weighted average. */
export function gradesData(state: GradesState): string {
  const courses = activeCourses(state)
  if (courses.length === 0) return 'Er staan nog geen vakken in Cijfers.'
  const overview = gradesOverview(state)
  return JSON.stringify({
    gemiddelde: overview.average,
    studiepuntenBehaald: overview.earned,
    studiepuntenTotaal: overview.credits,
    slaagcijfer: '10/20',
    vakken: courses.map((c) => {
      const r = courseResult(c)
      return {
        vak: c.name,
        studiepunten: c.credits,
        doel: c.target,
        cijferTotNu: r.score,
        procentGekend: r.graded,
        nodigOpRest: r.needed,
        status: r.status,
        onderdelen: c.parts.map((p) => ({ naam: p.name, gewicht: p.weight, cijfer: p.score === null ? null : `${p.score}/${p.max}` })),
      }
    }),
  })
}

/** Per habit: due days, current streak, and done/due per week for the last [weeks] weeks. */
export function habitsData(state: HabitsState, now: number, weeks = 4): string {
  const habits = activeHabits(state)
  if (habits.length === 0) return 'Er staan nog geen gewoontes in Gewoontes.'
  const count = clampWeeks(weeks)
  const thisMonday = mondayOf(now)
  const today = startOfDay(now)
  return JSON.stringify({
    vandaag: dateKey(now),
    gewoontes: habits.map((h) => {
      const perWeek = []
      for (let w = count - 1; w >= 0; w--) {
        const monday = shiftDay(thisMonday, -7 * w)
        let done = 0
        let due = 0
        for (let d = 0, day = monday; d < 7 && day <= today; d++, day = shiftDay(day, 1)) {
          if (day < startOfDay(h.createdAt) || !isDue(h, day)) continue
          due++
          if (isDone(h, day)) done++
        }
        perWeek.push({ week: isoWeek(monday), vanaf: dateKey(monday), gedaan: done, gepland: due })
      }
      const last7 = completion(h, now, 7)
      return {
        naam: h.name,
        dagen: h.days.map((d) => WEEKDAYS[d - 1]),
        reeks: streak(h, now),
        laatste7Dagen: `${last7.done} van ${last7.due}`,
        vandaagGedaan: isDue(h, now) ? isDone(h, now) : null,
        perWeek,
      }
    }),
  })
}

/** Focus time of the Studie timer: per week, per weekday and per task, over the last [weeks] weeks. */
export function focusData(log: Array<{ at: number; minutes: number; task?: string }>, now: number, weeks = 4): string {
  const count = clampWeeks(weeks)
  const from = shiftDay(mondayOf(now), -7 * (count - 1))
  const entries = log.filter((e) => e.at >= from && e.at <= now)
  if (entries.length === 0) return `Geen focusblokken met de Studie-timer in de laatste ${count} weken.`
  const perWeek = new Map<number, number>()
  for (let w = 0; w < count; w++) perWeek.set(shiftDay(from, 7 * w), 0)
  const perWeekday = new Array<number>(7).fill(0)
  const perTask = new Map<string, number>()
  for (const e of entries) {
    const monday = mondayOf(e.at)
    perWeek.set(monday, (perWeek.get(monday) ?? 0) + e.minutes)
    perWeekday[(new Date(e.at).getDay() + 6) % 7] += e.minutes
    const task = e.task?.trim() || '(zonder taak)'
    perTask.set(task, (perTask.get(task) ?? 0) + e.minutes)
  }
  const total = entries.reduce((n, e) => n + e.minutes, 0)
  return JSON.stringify({
    totaalMinuten: total,
    blokken: entries.length,
    gemiddeldPerWeek: round1(total / count),
    perWeek: [...perWeek].map(([monday, minutes]) => ({ week: isoWeek(monday), vanaf: dateKey(monday), minuten: minutes })),
    perWeekdag: WEEKDAYS.map((dag, i) => ({ dag, minuten: perWeekday[i] })),
    perTaak: [...perTask]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([taak, minuten]) => ({ taak, minuten })),
  })
}

function clampWeeks(weeks: number): number {
  return Number.isFinite(weeks) ? Math.min(AI_DATA_MAX_WEEKS, Math.max(1, Math.round(weeks))) : 4
}

/** Input check for the weeks of read_habits and read_focus; an error text or null. */
export function weeksProblem(value: unknown): string | null {
  return value === undefined || (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= AI_DATA_MAX_WEEKS)
    ? null
    : `weeks moet een geheel getal tussen 1 en ${AI_DATA_MAX_WEEKS} zijn.`
}
