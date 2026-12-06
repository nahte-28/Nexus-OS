/**
 * Opvallend: what deviates from the person's own usual, worked out on the device without AI, so it
 * works offline and the same data always gives the same result. Each finding compares a recent
 * period with the person's own earlier periods, and only speaks up with enough data behind it.
 * Pure logic; the web app shows the findings in the Dagbriefing and can notify them once each.
 */
import { alive, monthLabel, monthOf, shiftMonth, type FinanceState, type Transaction } from './finance'
import { activeCourses, courseResult, formatMark, type GradesState } from './grades'
import { activeHabits, dateKey, isDone, isDue, type HabitsState } from './habits'
import { mondayOf } from './review'

const DAY = 24 * 60 * 60_000

export type NotableKind = 'grade' | 'habit' | 'focus' | 'spending'
export const NOTABLE_LABELS: Record<NotableKind, string> = { grade: 'Cijfers', habit: 'Gewoonte', focus: 'Focustijd', spending: 'Uitgaven' }

export interface Notable {
  /** Stable per finding and period, so a notification goes out once. */
  id: string
  kind: NotableKind
  title: string
  detail: string
  /** The NEXUS app to open for it. */
  app: 'grades' | 'habits' | 'study' | 'finance'
}

/** Leave a source out (undefined) when its app is switched off. */
export interface NotableInput {
  now: number
  grades?: GradesState
  habits?: HabitsState
  focus?: Array<{ at: number; minutes: number }>
  finance?: FinanceState
}

/** A course this many points under the average of the other courses is notable. */
export const GRADE_GAP = 3
/** A habit that drops this many percentage points against the three weeks before. */
export const HABIT_DROP = 40
/** Focus time below this share of the usual week. */
export const FOCUS_SHARE = 0.5
/** Spending this much above the same days of earlier months, and at least the minimum amount. */
export const SPENDING_SHARE = 1.25
export const CATEGORY_SHARE = 1.5
export const SPENDING_MIN_CENTS = 2000
const MAX_NOTABLES = 5

function startOfDay(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}
/** The local midnight [n] days after [dayStart]; +1 hour keeps it right across a time change. */
const shiftDay = (dayStart: number, n: number) => startOfDay(dayStart + n * DAY + 3_600_000)
const percent = (done: number, due: number) => Math.round((done / due) * 100)
const eur = (cents: number) => `€${Math.round(cents / 100)}`
const hours = (minutes: number) => (minutes >= 60 ? `${Math.floor(minutes / 60)} u${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`)

export function notables(input: NotableInput): Notable[] {
  return [
    ...(input.grades ? gradeNotables(input.grades) : []),
    ...(input.habits ? habitNotables(input.habits, input.now) : []),
    ...(input.focus ? focusNotables(input.focus, input.now) : []),
    ...(input.finance ? spendingNotables(input.finance, input.now) : []),
  ].slice(0, MAX_NOTABLES)
}

/**
 * Courses still running whose mark so far is well under the average of the other courses, and
 * courses whose target can no longer be reached. Finished courses are history, not news.
 */
export function gradeNotables(state: GradesState): Notable[] {
  const scored = activeCourses(state)
    .map((course) => ({ course, result: courseResult(course) }))
    .filter((c) => c.result.score !== null && c.result.status !== 'empty')
  const out: Notable[] = []
  for (const { course, result } of scored) {
    if (result.status === 'passed' || result.status === 'failed') continue
    if (result.status === 'impossible') {
      out.push({ id: `grade-target:${course.id}:${course.target}:${result.score}`, kind: 'grade', app: 'grades', title: `${course.name}: je doel is niet meer haalbaar`, detail: `Ook met 20/20 op de rest haal je ${formatMark(course.target)} niet meer. Je staat op ${formatMark(result.score!)}.` })
      continue
    }
    // Finished courses count in the average too: it is your usual level, as in Cijfers.
    const others = scored.filter((c) => c.course.id !== course.id)
    if (others.length < 2) continue
    let sum = 0
    let weight = 0
    for (const o of others) {
      const w = o.course.credits > 0 ? o.course.credits : 1
      sum += o.result.score! * w
      weight += w
    }
    const average = Math.round((sum / weight) * 10) / 10
    if (average - result.score! >= GRADE_GAP) {
      out.push({ id: `grade:${course.id}:${result.score}`, kind: 'grade', app: 'grades', title: `${course.name} staat duidelijk lager`, detail: `${formatMark(result.score!)}, tegen gemiddeld ${formatMark(average)} voor je andere vakken.` })
    }
  }
  return out
}

/** Done/due over [days] days ending yesterday; today still open does not count yet. */
function doneRate(habit: HabitsState['habits'][number], lastDay: number, days: number): { done: number; due: number } {
  let done = 0
  let due = 0
  for (let i = 0, day = lastDay; i < days; i++, day = shiftDay(day, -1)) {
    if (day < startOfDay(habit.createdAt) || !isDue(habit, day + 12 * 3_600_000)) continue
    due++
    if (isDone(habit, day + 12 * 3_600_000)) done++
  }
  return { done, due }
}

/** Habits done far less in the last 7 days (until yesterday) than in the 21 days before. */
export function habitNotables(state: HabitsState, now: number): Notable[] {
  const yesterday = shiftDay(startOfDay(now), -1)
  const week = dateKey(mondayOf(now))
  return activeHabits(state).flatMap((h): Notable[] => {
    const recent = doneRate(h, yesterday, 7)
    const before = doneRate(h, shiftDay(yesterday, -7), 21)
    if (recent.due < 3 || before.due < 3) return []
    const was = percent(before.done, before.due)
    const is = percent(recent.done, recent.due)
    if (was < 60 || was - is < HABIT_DROP) return []
    return [{ id: `habit:${h.id}:${week}`, kind: 'habit', app: 'habits', title: `${h.name} zakt weg`, detail: `De laatste 7 dagen ${recent.done} van ${recent.due} keer (${is}%), de drie weken ervoor ${was}%.` }]
  })
}

/** Much less focus time in the last 7 days (until yesterday) than the usual week of the 4 weeks before. */
export function focusNotables(log: Array<{ at: number; minutes: number }>, now: number): Notable[] {
  const end = startOfDay(now)
  const recentFrom = shiftDay(end, -7)
  const beforeFrom = shiftDay(recentFrom, -28)
  const recent = log.filter((e) => e.at >= recentFrom && e.at < end).reduce((n, e) => n + e.minutes, 0)
  const weeks = [0, 1, 2, 3].map((w) => log.filter((e) => e.at >= shiftDay(beforeFrom, 7 * w) && e.at < shiftDay(beforeFrom, 7 * (w + 1))).reduce((n, e) => n + e.minutes, 0))
  const usual = Math.round(weeks.reduce((n, m) => n + m, 0) / 4)
  if (weeks.filter((m) => m > 0).length < 2 || usual < 60 || recent >= usual * FOCUS_SHARE) return []
  return [{ id: `focus:${dateKey(mondayOf(now))}`, kind: 'focus', app: 'study', title: 'Minder focustijd dan gewoonlijk', detail: `De laatste 7 dagen ${hours(recent)} met de Studie-timer op dit toestel, normaal ${hours(usual)} per week.` }]
}

const spent = (t: Transaction) => (t.kind === 'expense' ? t.amount : t.kind === 'refund' ? -t.amount : 0)

/**
 * Spending of the current month up to today against the same days of the three months before, so
 * fixed costs early in the month weigh the same in both. Needs a week of the month and two earlier
 * months with spending. Respects the finance setting that switches its notices off.
 */
export function spendingNotables(state: FinanceState, now: number): Notable[] {
  if (!state.settings.alerts) return []
  const day = new Date(now).getDate()
  if (day < 7) return []
  const month = monthOf(now)
  const items = alive(state.transactions).filter((t) => Number(t.date.slice(8, 10)) <= day)
  const upTo = (m: string, category: string | null = null) => items.filter((t) => monthOf(t.date) === m && (category === null || t.category === category)).reduce((n, t) => n + spent(t), 0)
  const earlier = [1, 2, 3].map((i) => shiftMonth(month, -i)).filter((m) => upTo(m) > 0)
  if (earlier.length < 2) return []
  const out: Notable[] = []
  const thisMonth = upTo(month)
  const usual = Math.round(earlier.reduce((n, m) => n + upTo(m), 0) / earlier.length)
  if (thisMonth >= usual * SPENDING_SHARE && thisMonth - usual >= SPENDING_MIN_CENTS) {
    out.push({ id: `spending:${month}`, kind: 'spending', app: 'finance', title: `Je geeft ${monthLabel(month)} meer uit dan gewoonlijk`, detail: `${eur(thisMonth)} tot vandaag (dag ${day}), tegen gemiddeld ${eur(usual)} op dezelfde dag van de vorige maanden.` })
  }
  const categories = [...new Set(items.filter((t) => monthOf(t.date) === month && t.kind !== 'income').map((t) => t.category))]
  const byCategory = categories
    .map((category) => {
      const current = upTo(month, category)
      const avg = Math.round(earlier.reduce((n, m) => n + upTo(m, category), 0) / earlier.length)
      return { category, current, avg }
    })
    .filter((c) => c.current >= c.avg * CATEGORY_SHARE && c.current - c.avg >= SPENDING_MIN_CENTS)
    .sort((a, b) => b.current - b.avg - (a.current - a.avg))
    .slice(0, 2)
  for (const c of byCategory) {
    out.push({ id: `spending:${month}:${c.category}`, kind: 'spending', app: 'finance', title: `Meer aan ${c.category.toLowerCase()} dan gewoonlijk`, detail: `${eur(c.current)} tot vandaag, tegen gemiddeld ${eur(c.avg)} op dezelfde dag van de vorige maanden.` })
  }
  return out
}

/** The line for the Dagstart notification, or null without findings. */
export function notableLine(list: Notable[]): string | null {
  if (list.length === 0) return null
  const titles = list.map((n) => n.title)
  return `Opvallend: ${titles.length > 2 ? `${titles.slice(0, 2).join('; ')} en nog ${titles.length - 2}` : titles.join('; ')}`
}
