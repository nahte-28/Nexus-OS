/**
 * NEXUS Profiles: a profile changes the theme, the visible apps, the dashboard widgets and how
 * loud notifications are, never open work. Pure logic, no storage or clocks of its own.
 */
import { parseLayout, WIDGET_IDS, type WidgetLayout } from './dashboardLayout'
import { CALENDAR_HOSTS, icsUrl, isAllDayEvent, isCalendarEvent, MAX_ALL_DAY, MAX_EXTRA_CALENDARS, SCHOOL_TIME_ZONE, type AllDayEvent, type CalendarEvent } from './calendar'
import type { ThemeId } from './theme'
import type { AppId } from './windows'
import { parseAppSwitches, type AppSwitches } from './appSwitches'
import { DEFAULT_AUTO_BACKUP, parseAutoBackup, type AutoBackupSettings } from './autoBackup'
import { parseSwitches, type FeatureSwitches } from './features'
import { emptyBrowser, mergeBookmarks, parseBrowser, type BrowserSettings } from './browser'

export type ProfileId = 'school' | 'personal' | 'gaming' | 'developer' | 'work'
/** Accent colours a profile can use instead of its theme's own; null keeps the theme's. */
export type AccentId = 'blue' | 'cyan' | 'violet' | 'green' | 'orange' | 'pink'
export const ACCENT_IDS: AccentId[] = ['blue', 'cyan', 'violet', 'green', 'orange', 'pink']

export type WidgetId = 'next_class' | 'deadlines' | 'notes' | 'ai_study' | 'klashub' | 'devices' | 'notifications' | 'finance' | 'gaming' | 'profile' | 'habits' | 'quick_note' | 'clock' | 'shortcuts' | 'agenda_week' | 'today' | 'weather' | 'goals' | 'grades' | 'focus_meter'

export interface Profile {
  id: ProfileId
  name: string
  description: string
  theme: ThemeId
  /** Apps shown in the sidebar, menus and app grid, in this order. Settings and Profiles always show. */
  apps: AppId[]
  /**
   * Apps per profiel: modules (apps with a switch under Extra functies) this profile hides. A module
   * that is on shows in every profile unless it is listed here.
   */
  hidden?: AppId[]
  widgets: WidgetId[]
  /** Workspace Studio 2.0: width and height of each dashboard widget; missing means 1 by 1. */
  layout?: WidgetLayout
  /**
   * Widgets this profile hides on one kind of device only, e.g. no clock on the phone. The order
   * and sizes stay shared; [widgets] is everything the profile has on at least one device.
   */
  hiddenOn?: Partial<Record<DashboardDevice, WidgetId[]>>
  /** Only important NEXUS notifications pop up; the rest still lands in Meldingen. */
  quietNonEssential: boolean
  /** Phone apps whose notifications still pop up while quiet, e.g. "Smartschool". */
  allowApps: string[]
  accent: AccentId | null
}

/** One lesson in the timetable, for the "next class" widget. Day: 1 = Monday ... 7 = Sunday. */
export interface Lesson {
  id: string
  day: number
  start: string
  end: string
  subject: string
  room?: string
}

/** When School Mode switches on by itself. Days: 1 = Monday ... 7 = Sunday; times HH:MM local. */
export interface ProfileSchedule {
  enabled: boolean
  profile: ProfileId
  days: number[]
  start: string
  end: string
  /** IANA zone, e.g. Europe/Brussels; the device's zone when empty. */
  timeZone: string
}

/**
 * A manual choice. 'until-change' holds until the schedule window next opens or closes;
 * 'until-time' holds until [until]; 'until-manual' holds until the user switches again.
 */
export interface ProfileOverride {
  profile: ProfileId
  mode: 'until-change' | 'until-time' | 'until-manual'
  /** End of an 'until-time' choice, ms since epoch. */
  until?: number
  /** Whether the schedule window was open when the choice was made. */
  windowOpenAtStart: boolean
  setAt: number
  /** Profiles 2.0: who chose it when not you in Profielen, e.g. "Flow Ochtend" or "Space Studeren". */
  by?: string
}

/**
 * Profiles 2.0: a profile while a lesson from the timetable or the school calendar runs, from
 * [leadMinutes] before it starts, and through breaks between lessons up to [bridgeMinutes].
 */
export interface AgendaRule {
  enabled: boolean
  profile: ProfileId
  leadMinutes: number
  bridgeMinutes: number
}

/**
 * A profile while a work shift runs: an event in a linked calendar (Google Agenda, ...) whose title
 * contains [match], from [leadMinutes] before it starts until it ends.
 */
export interface WorkRule {
  enabled: boolean
  profile: ProfileId
  /** Part of the event title that marks a shift, matched without regard to case. */
  match: string
  leadMinutes: number
}

export const DEFAULT_WORK: WorkRule = { enabled: false, profile: 'work', match: 'Werken', leadMinutes: 0 }
export const MAX_WORK_MATCH = 40
/** A shift is shorter than this; longer events (whole days, trips) are not shifts. */
const MAX_SHIFT_MS = 20 * 3_600_000

export function parseWorkRule(raw: unknown): WorkRule {
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_WORK }
  const r = raw as Partial<WorkRule>
  const match = typeof r.match === 'string' ? r.match.trim().slice(0, MAX_WORK_MATCH) : ''
  return {
    enabled: r.enabled === true,
    profile: PROFILE_IDS.includes(r.profile as ProfileId) ? (r.profile as ProfileId) : DEFAULT_WORK.profile,
    match: match || DEFAULT_WORK.match,
    leadMinutes: AGENDA_LEAD_CHOICES.includes(r.leadMinutes as number) ? (r.leadMinutes as number) : DEFAULT_WORK.leadMinutes,
  }
}

/** A class as NEXUS stores it, e.g. " 1it-3 " becomes 1IT3: 2 to 8 capitals and digits; null otherwise. */
export function normalizeKlas(raw: string): string | null {
  const k = raw.replace(/[^0-9A-Za-z]/g, '').toUpperCase()
  return /^[0-9A-Z]{2,8}$/.test(k) ? k : null
}

export const DEFAULT_AGENDA: AgendaRule = { enabled: false, profile: 'school', leadMinutes: 10, bridgeMinutes: 60 }
export const AGENDA_LEAD_CHOICES = [0, 5, 10, 15, 30]
export const AGENDA_BRIDGE_CHOICES = [0, 15, 30, 60, 120]

export function parseAgendaRule(raw: unknown): AgendaRule {
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_AGENDA }
  const r = raw as Partial<AgendaRule>
  return {
    enabled: r.enabled === true,
    profile: PROFILE_IDS.includes(r.profile as ProfileId) ? (r.profile as ProfileId) : DEFAULT_AGENDA.profile,
    leadMinutes: AGENDA_LEAD_CHOICES.includes(r.leadMinutes as number) ? (r.leadMinutes as number) : DEFAULT_AGENDA.leadMinutes,
    bridgeMinutes: AGENDA_BRIDGE_CHOICES.includes(r.bridgeMinutes as number) ? (r.bridgeMinutes as number) : DEFAULT_AGENDA.bridgeMinutes,
  }
}

/** Dagstart: a morning overview of the day on the phone, watch or this pc. Days: 1 = Monday ... 7 = Sunday. */
export interface DagstartSettings {
  enabled: boolean
  /** HH:MM, local time. */
  time: string
  days: number[]
  /** 'phone' also reaches the watch; 'this_device' only shows it on the device running NEXUS. */
  target: 'phone' | 'this_device'
  /** No notification on a day with nothing planned and no deadline coming up. */
  skipEmpty: boolean
}

export const DEFAULT_DAGSTART: DagstartSettings = { enabled: true, time: '07:30', days: [1, 2, 3, 4, 5, 6, 7], target: 'phone', skipEmpty: true }

export function parseDagstart(raw: unknown): DagstartSettings {
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_DAGSTART, days: [...DEFAULT_DAGSTART.days] }
  const r = raw as Partial<DagstartSettings>
  const days = Array.isArray(r.days) ? [...new Set(r.days.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort() : DEFAULT_DAGSTART.days
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : DEFAULT_DAGSTART.enabled,
    time: isTime(r.time) ? r.time : DEFAULT_DAGSTART.time,
    days: [...days],
    target: r.target === 'this_device' ? 'this_device' : 'phone',
    skipEmpty: typeof r.skipEmpty === 'boolean' ? r.skipEmpty : DEFAULT_DAGSTART.skipEmpty,
  }
}

export interface ProfilesState {
  profiles: Record<ProfileId, Profile>
  /** The profile outside the schedule window. */
  defaultProfile: ProfileId
  /**
   * The profile last picked by hand outside the schedule window; NEXUS returns to it when the
   * window closes, instead of the default. Cleared when the default is changed.
   */
  returnProfile: ProfileId | null
  schedule: ProfileSchedule
  override: ProfileOverride | null
  lessons: Lesson[]
  /** Where the KlasHub app opens. */
  klashubUrl: string
  /** The school calendar link ("Koppel agenda" on the intranet); empty when not linked. */
  calendarUrl: string
  /** Lessons from that link for the coming weeks, refreshed now and then. */
  calendarEvents: CalendarEvent[]
  calendarSyncedAt: number | null
  /** A Google Agenda iCal address; its events show in the Agenda and count as busy. Empty when not linked. */
  googleUrl: string
  googleEvents: CalendarEvent[]
  /** Its all-day events (birthdays, holidays), kept apart: they show above a day and never count as busy. */
  googleAllDay: AllDayEvent[]
  googleSyncedAt: number | null
  /** Other calendar links (Outlook, iCloud, a club, ...): their events show in the Agenda like Google ones. */
  extraCalendars: ExtraCalendar[]
  /** What each of those links gave last time, by calendar id; fetched anew on every device. */
  extraEvents: Record<string, { events: CalendarEvent[]; allDay?: AllDayEvent[]; syncedAt: number }>
  /** Colour and on/off per calendar in the Agenda: 'school', 'google' or an id from extraCalendars. */
  calendarLook: Record<string, CalendarLook>
  /** Minutes before an event that its notice comes. */
  calendarLead: number
  dagstart: DagstartSettings
  /** Profiles 2.0: the profile while lessons run. */
  agenda: AgendaRule
  /** The profile while a work shift from a linked calendar runs. */
  work: WorkRule
  /** Your class, e.g. 1IT3; Teams shows the teams open to it. Empty when not set. */
  klas: string
  /** Instellingen › Apps aan/uit: your switches, the same on every device. */
  features: FeatureSwitches
  /** Instellingen › Apps aan/uit: the apps you switched off (false) or back on, the same on every device. */
  appSwitches: AppSwitches
  /** Klasagenda: your choice per team (on or off); a team without a choice follows its class. */
  classAgenda: Record<string, boolean>
  /** Account › Over jou: who uses NEXUS; the role decides whether the first profile is School or Werk. */
  about: AboutMe
  /** Browser: your bookmarks and search engine, the same on every device. */
  browser: BrowserSettings
  /** Instellingen › Back-up: the automatic back-up in Bestanden, the same on every device. */
  autoBackup: AutoBackupSettings
  /** Version of the stored shape, so older copies can be upgraded. */
  schema: number
  /** Bumped on every change, so another device's older copy never wins. */
  revision: number
}

export const DEFAULT_KLASHUB_URL = 'https://klashub.vercel.app'

/** The address if it can open as the KlasHub app: https, and not a calendar link pasted in the wrong field. */
export function klashubLink(text: string): string | null {
  let url: URL
  try {
    url = new URL(text.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null
  if (CALENDAR_HOSTS.includes(url.hostname.toLowerCase()) || /\.ics$/i.test(url.pathname)) return null
  return url.href
}
export const PROFILES_SCHEMA = 20

export const PROFILE_IDS: ProfileId[] = ['school', 'personal', 'gaming', 'developer', 'work']

/** Always visible, so you can never lock yourself out of switching back, and help is always at hand. */
export const ALWAYS_VISIBLE_APPS: AppId[] = ['profiles', 'settings', 'help']

export const DEFAULT_PROFILES: Record<ProfileId, Profile> = {
  school: {
    id: 'school',
    name: 'School',
    description: 'Lessen, deadlines en studeren, met minder afleiding.',
    theme: 'focus',
    apps: ['klashub', 'agenda', 'study', 'grades', 'habits', 'flashcards', 'insights', 'files', 'notes', 'reminders', 'assistant', 'notifications', 'devices', 'account', 'about'],
    widgets: ['today', 'agenda_week', 'deadlines', 'next_class', 'notes', 'ai_study', 'klashub', 'quick_note', 'profile', 'focus_meter', 'goals', 'grades', 'weather', 'clock', 'shortcuts'],
    quietNonEssential: true,
    allowApps: [],
    accent: null,
  },
  personal: {
    id: 'personal',
    name: 'Persoonlijk',
    description: 'Alles van NEXUS, zoals je het gewend bent.',
    theme: 'focus',
    apps: ['agenda', 'notes', 'files', 'study', 'grades', 'habits', 'journal', 'flashcards', 'insights', 'finance', 'notifications', 'assistant', 'reminders', 'klashub', 'devices', 'account', 'about'],
    widgets: ['today', 'agenda_week', 'deadlines', 'notes', 'habits', 'finance', 'notifications', 'quick_note', 'profile', 'devices', 'focus_meter', 'goals', 'grades', 'weather', 'clock', 'shortcuts'],
    quietNonEssential: false,
    allowApps: [],
    accent: null,
  },
  gaming: {
    id: 'gaming',
    name: 'Gaming',
    description: 'Donker en rustig: alleen belangrijke meldingen komen erdoor.',
    theme: 'pulse',
    apps: ['notifications', 'assistant', 'devices', 'notes', 'account', 'about'],
    widgets: ['gaming', 'notifications', 'profile', 'devices', 'clock', 'shortcuts'],
    quietNonEssential: true,
    allowApps: [],
    accent: null,
  },
  developer: {
    id: 'developer',
    name: 'Developer',
    description: 'Met de ontwikkelaarstools en het logboek erbij.',
    theme: 'pulse',
    apps: ['developer', 'assistant', 'agenda', 'files', 'notes', 'notifications', 'reminders', 'devices', 'account', 'about'],
    widgets: ['today', 'agenda_week', 'deadlines', 'notes', 'quick_note', 'devices', 'profile', 'weather', 'clock', 'shortcuts'],
    quietNonEssential: false,
    allowApps: [],
    accent: null,
  },
  work: {
    id: 'work',
    name: 'Werkshift',
    description: 'Tijdens je shift: afspraken, taken en notities, met minder afleiding.',
    theme: 'focus',
    apps: ['agenda', 'notes', 'files', 'reminders', 'habits', 'insights', 'assistant', 'notifications', 'devices', 'account', 'about'],
    widgets: ['today', 'agenda_week', 'deadlines', 'notes', 'notifications', 'habits', 'quick_note', 'profile', 'clock', 'shortcuts'],
    quietNonEssential: true,
    allowApps: [],
    accent: null,
  },
}

export const DEFAULT_SCHEDULE: ProfileSchedule = {
  enabled: true,
  profile: 'school',
  days: [1, 2, 3, 4, 5],
  start: '08:30',
  end: '18:00',
  timeZone: '',
}

export function defaultProfilesState(): ProfilesState {
  return {
    profiles: structuredClone(DEFAULT_PROFILES),
    defaultProfile: 'personal',
    returnProfile: null,
    schedule: { ...DEFAULT_SCHEDULE },
    override: null,
    lessons: [],
    klashubUrl: DEFAULT_KLASHUB_URL,
    calendarUrl: '',
    calendarEvents: [],
    calendarSyncedAt: null,
    googleUrl: '',
    googleEvents: [],
    googleAllDay: [],
    googleSyncedAt: null,
    extraCalendars: [],
    extraEvents: {},
    calendarLook: {},
    calendarLead: 30,
    dagstart: parseDagstart(null),
    agenda: { ...DEFAULT_AGENDA },
    work: { ...DEFAULT_WORK },
    klas: '',
    features: {},
    appSwitches: {},
    classAgenda: {},
    about: { ...EMPTY_ABOUT },
    browser: emptyBrowser(),
    autoBackup: { ...DEFAULT_AUTO_BACKUP },
    schema: PROFILES_SCHEMA,
    revision: 0,
  }
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

export function isTime(value: unknown): value is string {
  return typeof value === 'string' && TIME.test(value)
}

function minutes(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
}

const WEEKDAYS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }

/** Weekday (1 = Monday) and minutes since midnight of [at] on the wall clock of [timeZone]. */
export function localClock(at: number, timeZone?: string): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timeZone || undefined,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(at))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return { day: WEEKDAYS[get('weekday')] ?? 1, minutes: Number(get('hour')) * 60 + Number(get('minute')) }
}

/**
 * Whether the schedule window is open at [at]. An end before the start runs past midnight,
 * e.g. 22:00-06:00 on Friday covers Friday night into Saturday morning.
 */
export function isWindowOpen(schedule: ProfileSchedule, at: number): boolean {
  if (!schedule.enabled || !isTime(schedule.start) || !isTime(schedule.end)) return false
  const { day, minutes: now } = localClock(at, schedule.timeZone)
  const start = minutes(schedule.start)
  const end = minutes(schedule.end)
  if (start === end) return false
  if (start < end) return schedule.days.includes(day) && now >= start && now < end
  const yesterday = day === 1 ? 7 : day - 1
  return (schedule.days.includes(day) && now >= start) || (schedule.days.includes(yesterday) && now < end)
}

export type ActiveReason = 'override' | 'schedule' | 'agenda' | 'work' | 'return' | 'default'

/** One lesson as a span of time, from the school calendar or the weekly timetable. */
export interface LessonBlock {
  start: number
  end: number
  subject: string
  room?: string
}

/**
 * The lessons around [at] (yesterday to tomorrow), sorted: the school calendar's lessons, and
 * the weekly timetable placed on those days.
 */
export function lessonBlocks(state: Pick<ProfilesState, 'calendarEvents' | 'lessons' | 'schedule'>, at: number): LessonBlock[] {
  const from = at - 86_400_000
  const to = at + 86_400_000
  const out: LessonBlock[] = state.calendarEvents.filter((e) => e.end > from && e.start < to).map((e) => ({ start: e.start, end: e.end, subject: e.subject, ...(e.room ? { room: e.room } : {}) }))
  const { day, minutes: now } = localClock(at, state.schedule.timeZone)
  for (const offset of [-1, 0, 1]) {
    const d = ((day - 1 + offset + 7) % 7) + 1
    for (const l of state.lessons) {
      if (l.day !== d) continue
      // Minutes from now, so the device's zone or the schedule's zone gives the same moment.
      const start = at + (offset * 1440 + minutes(l.start) - now) * 60_000
      const end = at + (offset * 1440 + minutes(l.end) - now) * 60_000
      if (end <= start) continue
      // A lesson the school calendar already has is not counted twice.
      if (out.some((e) => Math.abs(e.start - start) < 60_000 && e.subject.toLowerCase() === l.subject.toLowerCase())) continue
      out.push({ start, end, subject: l.subject, ...(l.room ? { room: l.room } : {}) })
    }
  }
  return out.sort((a, b) => a.start - b.start)
}

export type AgendaPhase = { kind: 'before' | 'during'; lesson: LessonBlock } | { kind: 'between'; previous: LessonBlock; next: LessonBlock }

/** Whether the agenda rule holds at [at], and why: before a lesson, during one, or in a break. */
export function agendaPhase(state: Pick<ProfilesState, 'calendarEvents' | 'lessons' | 'schedule' | 'agenda'>, at: number): AgendaPhase | null {
  const rule = state.agenda
  if (!rule?.enabled) return null
  const blocks = lessonBlocks(state, at)
  const during = blocks.find((b) => b.start <= at && at < b.end)
  if (during) return { kind: 'during', lesson: during }
  const soon = blocks.find((b) => b.start > at && b.start - rule.leadMinutes * 60_000 <= at)
  if (soon) return { kind: 'before', lesson: soon }
  if (rule.bridgeMinutes > 0) {
    const previous = [...blocks].reverse().find((b) => b.end <= at)
    const next = blocks.find((b) => b.start > at)
    if (previous && next && next.start - previous.end <= rule.bridgeMinutes * 60_000) return { kind: 'between', previous, next }
  }
  return null
}

export type WorkPhase = { kind: 'before' | 'during'; shift: CalendarEvent }

/**
 * Whether the work rule holds at [at]: a shift of a linked calendar is running, or starts within
 * the lead time. Events of a whole day are no shifts; the one that started last wins in an overlap.
 */
export function workPhase(state: Pick<ProfilesState, 'work' | 'googleEvents' | 'extraCalendars' | 'extraEvents'>, at: number): WorkPhase | null {
  const rule = state.work
  if (!rule?.enabled) return null
  const needle = rule.match.trim().toLowerCase()
  if (!needle) return null
  const shifts = linkedEvents(state)
    .filter((e) => e.end > e.start && e.end - e.start < MAX_SHIFT_MS && e.subject.toLowerCase().includes(needle))
    .sort((a, b) => a.start - b.start)
  const during = [...shifts].reverse().find((e) => e.start <= at && at < e.end)
  if (during) return { kind: 'during', shift: during }
  const soon = shifts.find((e) => e.start > at && e.start - rule.leadMinutes * 60_000 <= at)
  return soon ? { kind: 'before', shift: soon } : null
}

/** Either automatic window: the hours of School Mode, the agenda rule or the work rule. */
function autoOpen(state: ProfilesState, at: number): boolean {
  return isWindowOpen(state.schedule, at) || agendaPhase(state, at) !== null || workPhase(state, at) !== null
}

/** The profile that applies at [at]; evaluated fresh every time, so reopening NEXUS is always right. */
export function activeProfile(state: ProfilesState, at: number): { id: ProfileId; reason: ActiveReason } {
  const hours = isWindowOpen(state.schedule, at)
  const agenda = !hours && agendaPhase(state, at) !== null
  const work = !hours && !agenda && workPhase(state, at) !== null
  const o = state.override
  if (o && overrideHolds(o, hours || agenda || work, at)) return { id: o.profile, reason: 'override' }
  if (hours) return { id: state.schedule.profile, reason: 'schedule' }
  if (agenda) return { id: state.agenda.profile, reason: 'agenda' }
  if (work) return { id: state.work.profile, reason: 'work' }
  if (state.returnProfile) return { id: state.returnProfile, reason: 'return' }
  return { id: state.defaultProfile, reason: 'default' }
}

const DAY_SHORT = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo']

/** "ma–vr" for consecutive days, else "ma, wo, vr". */
export function daysLabel(days: number[]): string {
  const sorted = [...new Set(days)].filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b)
  if (sorted.length === 0) return 'geen dagen'
  if (sorted.length === 7) return 'elke dag'
  const consecutive = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1)
  if (consecutive && sorted.length > 2) return `${DAY_SHORT[sorted[0] - 1]}–${DAY_SHORT[sorted[sorted.length - 1] - 1]}`
  return sorted.map((d) => DAY_SHORT[d - 1]).join(', ')
}

/** HH:MM of a moment in the schedule's zone. */
function clockText(at: number, timeZone?: string): string {
  const m = localClock(at, timeZone).minutes
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** Profiles 2.0: why the active profile is active, in one sentence. */
export function explainActive(state: ProfilesState, at: number, reason: ActiveReason = activeProfile(state, at).reason): string {
  const s = state.schedule
  if (reason === 'schedule') return `Automatisch actief, ${daysLabel(s.days)} ${s.start}–${s.end}`
  if (reason === 'agenda') {
    const phase = agendaPhase(state, at)
    const t = (x: number) => clockText(x, s.timeZone)
    if (phase?.kind === 'during') return `Les ${phase.lesson.subject}, ${t(phase.lesson.start)}–${t(phase.lesson.end)}${phase.lesson.room ? ` in ${phase.lesson.room}` : ''}`
    if (phase?.kind === 'before') return `Les ${phase.lesson.subject} begint om ${t(phase.lesson.start)}`
    if (phase?.kind === 'between') return `Pauze tussen ${phase.previous.subject} en ${phase.next.subject} (${t(phase.next.start)})`
    return 'Volgens je lesrooster'
  }
  if (reason === 'work') {
    const phase = workPhase(state, at)
    const t = (x: number) => clockText(x, s.timeZone)
    if (phase?.kind === 'during') return `Shift ${phase.shift.subject}, ${t(phase.shift.start)}–${t(phase.shift.end)}`
    if (phase?.kind === 'before') return `Shift ${phase.shift.subject} begint om ${t(phase.shift.start)}`
    return 'Volgens je werkrooster'
  }
  if (reason === 'override') {
    const o = state.override
    const who = o?.by ? `Gekozen door ${o.by}` : 'Met de hand gekozen'
    if (o?.mode === 'until-manual') return `${who}, tot je terugschakelt`
    if (o?.mode === 'until-time' && o.until) return `${who}, tot ${clockText(o.until, s.timeZone)}`
    return `${who}, tot het schema wisselt`
  }
  if (reason === 'return') return 'Je laatst gekozen profiel buiten het schema'
  return 'Je standaardprofiel'
}

/** Profiles 2.0: one switch of the active profile, and why. Kept on the device. */
export interface ProfileChange {
  at: number
  profile: ProfileId
  /** The profile before, null for the first entry. */
  from: ProfileId | null
  reason: ActiveReason
  why: string
}

export const MAX_PROFILE_HISTORY = 100

/** Adds a change when the profile or its reason differs from the newest entry. */
export function addProfileChange(list: ProfileChange[], change: ProfileChange): ProfileChange[] {
  const last = list[0]
  if (last && last.profile === change.profile && last.reason === change.reason && last.why === change.why) return list
  return [change, ...list].slice(0, MAX_PROFILE_HISTORY)
}

export function parseProfileHistory(raw: unknown): ProfileChange[] {
  if (!Array.isArray(raw)) return []
  const reasons: ActiveReason[] = ['override', 'schedule', 'agenda', 'work', 'return', 'default']
  return raw
    .filter(
      (c): c is ProfileChange =>
        typeof c === 'object' &&
        c !== null &&
        typeof c.at === 'number' &&
        PROFILE_IDS.includes(c.profile) &&
        (c.from === null || PROFILE_IDS.includes(c.from)) &&
        reasons.includes(c.reason) &&
        typeof c.why === 'string',
    )
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_PROFILE_HISTORY)
}

function overrideHolds(o: ProfileOverride, open: boolean, at: number): boolean {
  if (o.mode === 'until-manual') return true
  if (o.mode === 'until-time') return typeof o.until === 'number' && at < o.until
  return o.windowOpenAtStart === open
}

/** The profile outside the schedule window: the last one picked by hand, else the default. */
export function profileOutsideSchedule(state: ProfilesState): ProfileId {
  return state.returnProfile ?? state.defaultProfile
}

/** The state after the user picks a profile by hand. */
export function chooseProfile(
  state: ProfilesState,
  profile: ProfileId,
  at: number,
  mode: ProfileOverride['mode'] = 'until-change',
  until?: number,
  by?: string,
): ProfilesState {
  const open = autoOpen(state, at)
  // Outside the window the choice is remembered, so NEXUS comes back to it after school.
  const returnProfile = open || mode !== 'until-change' ? state.returnProfile : profile === state.defaultProfile ? null : profile
  const scheduled = open ? activeProfile({ ...state, override: null }, at).id : (returnProfile ?? state.defaultProfile)
  // Choosing what the schedule would pick anyway clears the override instead of pinning it.
  const override: ProfileOverride | null =
    mode === 'until-change' && profile === scheduled
      ? null
      : { profile, mode, windowOpenAtStart: open, setAt: at, ...(mode === 'until-time' && until !== undefined ? { until } : {}), ...(by ? { by: by.slice(0, 60) } : {}) }
  return { ...state, override, returnProfile, revision: state.revision + 1 }
}

/**
 * The first time a device syncs, its own copy meets the one from the account. The newer one wins,
 * but a timetable or calendar link set up on only one of them is kept, so nothing typed in is lost.
 */
export function mergeFirstSync(local: ProfilesState, remote: ProfilesState): ProfilesState {
  const [base, other] = remote.revision >= local.revision ? [remote, local] : [local, remote]
  let merged = base
  if (!base.calendarUrl && other.calendarUrl) {
    merged = { ...merged, calendarUrl: other.calendarUrl, calendarEvents: other.calendarEvents, calendarSyncedAt: other.calendarSyncedAt }
  }
  if (!base.googleUrl && other.googleUrl) {
    merged = { ...merged, googleUrl: other.googleUrl, googleEvents: other.googleEvents, googleAllDay: other.googleAllDay, googleSyncedAt: other.googleSyncedAt }
  }
  if (base.lessons.length === 0 && other.lessons.length > 0) merged = { ...merged, lessons: other.lessons }
  if (base.about.role === null && !base.about.name && (other.about.role !== null || other.about.name)) merged = { ...merged, about: other.about }
  // A calendar link added on only one of the two devices so far is kept.
  const extra = other.extraCalendars.filter((c) => !base.extraCalendars.some((b) => b.id === c.id || b.url === c.url))
  if (extra.length > 0) merged = { ...merged, extraCalendars: [...base.extraCalendars, ...extra].slice(0, MAX_EXTRA_CALENDARS) }
  // Switches set on only one of the two devices so far are kept; where both chose, the newer copy wins.
  const features = { ...other.features, ...base.features }
  if (Object.keys(features).length !== Object.keys(base.features).length) merged = { ...merged, features }
  const appSwitches = { ...other.appSwitches, ...base.appSwitches }
  if (Object.keys(appSwitches).length !== Object.keys(base.appSwitches).length) merged = { ...merged, appSwitches }
  const classAgenda = { ...other.classAgenda, ...base.classAgenda }
  if (Object.keys(classAgenda).length !== Object.keys(base.classAgenda).length) merged = { ...merged, classAgenda }
  // Bookmarks saved on only one of the two devices so far are kept.
  const bookmarks = mergeBookmarks(merged.browser.bookmarks, other.browser.bookmarks)
  if (bookmarks !== merged.browser.bookmarks) merged = { ...merged, browser: { ...merged.browser, bookmarks } }
  if (merged === remote) return remote
  return { ...merged, revision: Math.max(local.revision, remote.revision) + 1 }
}

/** Another calendar link with its own name. */
export interface ExtraCalendar {
  id: string
  name: string
  url: string
}

function parseExtraCalendars(raw: unknown): ExtraCalendar[] {
  if (!Array.isArray(raw)) return []
  const out: ExtraCalendar[] = []
  for (const c of raw as Array<Partial<ExtraCalendar> | null>) {
    if (!c || typeof c.id !== 'string' || c.id.length > 64 || typeof c.name !== 'string' || typeof c.url !== 'string') continue
    const url = icsUrl(c.url)
    if (url && !out.some((o) => o.id === c.id)) out.push({ id: c.id, name: c.name.trim().slice(0, 40) || 'Agenda', url })
  }
  return out.slice(0, MAX_EXTRA_CALENDARS)
}

function parseExtraEvents(raw: unknown): ProfilesState['extraEvents'] {
  const out: ProfilesState['extraEvents'] = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, MAX_EXTRA_CALENDARS)) {
    const e = v as { events?: unknown; allDay?: unknown; syncedAt?: unknown } | null
    if (!e || !Array.isArray(e.events) || typeof e.syncedAt !== 'number') continue
    const allDay = Array.isArray(e.allDay) ? e.allDay.filter(isAllDayEvent).slice(0, MAX_ALL_DAY) : []
    out[k] = { events: e.events.filter(isCalendarEvent), ...(allDay.length > 0 ? { allDay } : {}), syncedAt: e.syncedAt }
  }
  return out
}

export const CALENDAR_COLORS = ['blue', 'green', 'amber', 'red', 'purple', 'teal', 'pink', 'gray'] as const
export type CalendarColor = (typeof CALENDAR_COLORS)[number]
export const CALENDAR_COLOR_LABELS: Record<CalendarColor, string> = { blue: 'Blauw', green: 'Groen', amber: 'Oranje', red: 'Rood', purple: 'Paars', teal: 'Blauwgroen', pink: 'Roze', gray: 'Grijs' }

export interface CalendarLook {
  color: CalendarColor
  /** Left out of the Agenda overview; it still counts for the Studieplanner and the Dagstart. */
  hidden: boolean
  /** A notice on your phone and watch before each event; on by default except for lessons. */
  notify?: boolean
}

function parseCalendarLook(raw: unknown): Record<string, CalendarLook> {
  const out: Record<string, CalendarLook> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, MAX_EXTRA_CALENDARS + 2)) {
    const l = v as Partial<CalendarLook> | null
    if (k.length <= 64 && l && CALENDAR_COLORS.includes(l.color as CalendarColor)) out[k] = { color: l.color as CalendarColor, hidden: l.hidden === true, ...(typeof l.notify === 'boolean' ? { notify: l.notify } : {}) }
  }
  return out
}

export interface CalendarSource extends CalendarLook {
  id: string
  name: string
  notify: boolean
}

/** The calendars in the Agenda (lessons, Google Agenda, the other links) with their colour and switch. */
export function calendarSources(state: Pick<ProfilesState, 'googleUrl' | 'extraCalendars' | 'calendarLook'>): CalendarSource[] {
  const list = [
    { id: 'school', name: 'Lessen' },
    ...(state.googleUrl ? [{ id: 'google', name: 'Google Agenda' }] : []),
    ...state.extraCalendars.map((c) => ({ id: c.id, name: c.name })),
  ]
  return list.map((s, i) => {
    const look: CalendarLook | undefined = state.calendarLook[s.id]
    return { ...s, color: look?.color ?? CALENDAR_COLORS[i % CALENDAR_COLORS.length], hidden: look?.hidden ?? false, notify: look?.notify ?? s.id !== 'school' }
  })
}

export const CALENDAR_LEADS = [10, 15, 30, 60, 120]
/** At most this many calendar notices in the phone and watch plan, so deadlines keep their place. */
export const MAX_CALENDAR_NOTICES = 15

function shortHash(text: string): string {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

/**
 * Notices before the events of your calendars (lessons only when you switch that on), for the
 * phone and watch plan: the watch tile shows them, and the phone notifies [calendarLead] minutes
 * ahead. The ref is calendar:<calendar>:<start>:<title hash>, the same on every device.
 */
export function plannedCalendarNotices(
  state: Pick<ProfilesState, 'calendarEvents' | 'googleUrl' | 'googleEvents' | 'extraCalendars' | 'extraEvents' | 'calendarLook' | 'calendarLead'>,
  now: number,
  horizon = 3 * 24 * 60 * 60_000,
): Array<{ ref: string; at: number; title: string; text?: string }> {
  const notify = new Set(calendarSources(state).filter((s) => s.notify).map((s) => s.id))
  const lead = state.calendarLead * 60_000
  const clock = new Intl.DateTimeFormat('nl-BE', { hour: '2-digit', minute: '2-digit', timeZone: SCHOOL_TIME_ZONE })
  const events = [...(notify.has('school') ? state.calendarEvents.map((e) => ({ ...e, source: 'school' })) : []), ...linkedEvents(state).map((e) => ({ ...e, source: e.source ?? 'google' }))]
  return events
    .filter((e) => notify.has(e.source) && e.start - lead > now && e.start - lead <= now + horizon)
    .sort((a, b) => a.start - b.start)
    .slice(0, MAX_CALENDAR_NOTICES)
    .map((e) => ({
      ref: `calendar:${e.source}:${e.start}:${shortHash(e.subject)}`,
      at: e.start - lead,
      title: `${clock.format(e.start)} ${e.subject}`.slice(0, 120),
      text: `Over ${state.calendarLead} min${e.room ? ` · ${e.room}` : ''}`,
    }))
}

/**
 * Every event from a linked calendar besides the lessons: Google Agenda and the other links. An
 * event without a place shows the name of its calendar instead.
 */
export function linkedEvents(state: Pick<ProfilesState, 'googleEvents' | 'extraCalendars' | 'extraEvents'>): CalendarEvent[] {
  if (state.extraCalendars.length === 0) return state.googleEvents
  const out = [...state.googleEvents]
  for (const c of state.extraCalendars) for (const e of state.extraEvents[c.id]?.events ?? []) out.push({ ...e, room: e.room || c.name, source: c.id })
  return out
}

/**
 * Every all-day event from a linked calendar (Google Agenda and the other links), with the calendar it
 * came from; an event without a place shows the name of its calendar instead, as in linkedEvents.
 */
export function linkedAllDay(state: Pick<ProfilesState, 'googleAllDay' | 'extraCalendars' | 'extraEvents'>): AllDayEvent[] {
  const out: AllDayEvent[] = state.googleAllDay.map((e) => ({ ...e, source: 'google' }))
  for (const c of state.extraCalendars) for (const e of state.extraEvents[c.id]?.allDay ?? []) out.push({ ...e, room: e.room || c.name, source: c.id })
  return out
}

/** On/off choices keyed by id (team ids), at most 200. */
function parseChoices(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 200)) if (typeof v === 'boolean' && k.length <= 64) out[k] = v
  return out
}

/** Keeps the newer of two copies (from this device and another one) without ping-pong. */
export function newerState(a: ProfilesState, b: ProfilesState): ProfilesState {
  return b.revision > a.revision ? b : a
}

/** Repairs a stored copy: unknown fields fall back to the defaults, so old versions keep working. */
export function parseProfilesState(raw: unknown): ProfilesState {
  const base = defaultProfilesState()
  if (typeof raw !== 'object' || raw === null) return base
  const r = raw as Partial<ProfilesState>
  const profiles = { ...base.profiles }
  for (const id of PROFILE_IDS) {
    const p = r.profiles?.[id]
    if (p && typeof p === 'object') {
      const merged = { ...base.profiles[id], ...p, id }
      profiles[id] = {
        ...merged,
        allowApps: Array.isArray(merged.allowApps) ? merged.allowApps.filter((a) => typeof a === 'string').slice(0, 50) : [],
        accent: ACCENT_IDS.includes(merged.accent as AccentId) ? merged.accent : null,
        layout: parseLayout(merged.layout),
        hiddenOn: parseHiddenOn(merged.hiddenOn),
        hidden: Array.isArray(merged.hidden) ? [...new Set(merged.hidden.filter((a): a is AppId => typeof a === 'string'))].slice(0, 100) : [],
      }
    }
  }
  // Copies from before KlasHub existed get it in the profiles that have it by default.
  if (typeof r.schema !== 'number' || r.schema < 2) {
    for (const id of PROFILE_IDS) {
      const apps = profiles[id].apps
      if (base.profiles[id].apps.includes('klashub') && Array.isArray(apps) && !apps.includes('klashub')) {
        profiles[id] = { ...profiles[id], apps: id === 'school' ? ['klashub', ...apps] : [...apps, 'klashub'] }
      }
    }
  }
  // Copies from before NEXUS Life get the Agenda app in the profiles that have it by default.
  if (typeof r.schema !== 'number' || r.schema < 3) {
    for (const id of PROFILE_IDS) {
      const apps = profiles[id].apps
      if (base.profiles[id].apps.includes('agenda') && Array.isArray(apps) && !apps.includes('agenda')) {
        const after = apps.indexOf('klashub')
        profiles[id] = { ...profiles[id], apps: id === 'school' && after >= 0 ? [...apps.slice(0, after + 1), 'agenda', ...apps.slice(after + 1)] : ['agenda', ...apps] }
      }
    }
  }
  // Copies from before Bestanden get it right after the Agenda (or first) where it is a default.
  if (typeof r.schema !== 'number' || r.schema < 4) {
    for (const id of PROFILE_IDS) {
      const apps = profiles[id].apps
      if (base.profiles[id].apps.includes('files') && Array.isArray(apps) && !apps.includes('files')) {
        const after = apps.indexOf('agenda')
        profiles[id] = { ...profiles[id], apps: [...apps.slice(0, after + 1), 'files', ...apps.slice(after + 1)] }
      }
    }
  }
  // Copies from before the Studieplanner get Studie right after the Agenda where it is a default.
  if (typeof r.schema !== 'number' || r.schema < 5) {
    for (const id of PROFILE_IDS) {
      const apps = profiles[id].apps
      if (base.profiles[id].apps.includes('study') && Array.isArray(apps) && !apps.includes('study')) {
        const after = apps.indexOf('agenda')
        profiles[id] = { ...profiles[id], apps: [...apps.slice(0, after + 1), 'study', ...apps.slice(after + 1)] }
      }
    }
  }
  // Copies from before Cijfers get it right after Studie where it is a default.
  if (typeof r.schema !== 'number' || r.schema < 6) {
    for (const id of PROFILE_IDS) {
      const apps = profiles[id].apps
      if (base.profiles[id].apps.includes('grades') && Array.isArray(apps) && !apps.includes('grades')) {
        const after = apps.indexOf('study')
        profiles[id] = { ...profiles[id], apps: [...apps.slice(0, after + 1), 'grades', ...apps.slice(after + 1)] }
      }
    }
  }
  // Copies from before Gewoontes get it right after Cijfers (or Studie) where it is a default.
  if (typeof r.schema !== 'number' || r.schema < 7) {
    for (const id of PROFILE_IDS) {
      const apps = profiles[id].apps
      if (base.profiles[id].apps.includes('habits') && Array.isArray(apps) && !apps.includes('habits')) {
        const after = apps.includes('grades') ? apps.indexOf('grades') : apps.indexOf('study')
        profiles[id] = { ...profiles[id], apps: [...apps.slice(0, after + 1), 'habits', ...apps.slice(after + 1)] }
      }
    }
  }
  // Copies from before Leerkaarten get it right after Gewoontes (or Studie) where it is a default.
  if (typeof r.schema !== 'number' || r.schema < 8) {
    for (const id of PROFILE_IDS) {
      const apps = profiles[id].apps
      if (base.profiles[id].apps.includes('flashcards') && Array.isArray(apps) && !apps.includes('flashcards')) {
        const after = apps.includes('habits') ? apps.indexOf('habits') : apps.indexOf('study')
        profiles[id] = { ...profiles[id], apps: [...apps.slice(0, after + 1), 'flashcards', ...apps.slice(after + 1)] }
      }
    }
  }
  // Copies from before Inzichten get it right after Leerkaarten (or Studie) where it is a default.
  if (typeof r.schema !== 'number' || r.schema < 9) {
    for (const id of PROFILE_IDS) {
      const apps = profiles[id].apps
      if (base.profiles[id].apps.includes('insights') && Array.isArray(apps) && !apps.includes('insights')) {
        const after = apps.includes('flashcards') ? apps.indexOf('flashcards') : apps.indexOf('study')
        profiles[id] = { ...profiles[id], apps: [...apps.slice(0, after + 1), 'insights', ...apps.slice(after + 1)] }
      }
    }
  }
  // Copies from before Financiën get it where Budget was, or right after Inzichten, and its card after
  // Notities, where they are a default (Persoonlijk). Budget (schema 10) became Financiën.
  if (typeof r.schema !== 'number' || r.schema < 11) {
    for (const id of PROFILE_IDS) {
      const { apps, widgets } = profiles[id]
      const list = Array.isArray(apps) ? (apps as string[]) : null
      if (list?.includes('budget')) {
        profiles[id] = { ...profiles[id], apps: (list.includes('finance') ? list.filter((a) => a !== 'budget') : list.map((a) => (a === 'budget' ? 'finance' : a))) as AppId[] }
      } else if (base.profiles[id].apps.includes('finance') && list && !list.includes('finance')) {
        const after = list.includes('insights') ? list.indexOf('insights') : list.length - 1
        profiles[id] = { ...profiles[id], apps: [...list.slice(0, after + 1), 'finance', ...list.slice(after + 1)] as AppId[] }
      }
      if (base.profiles[id].widgets.includes('finance') && Array.isArray(widgets) && !widgets.includes('finance')) {
        const after = widgets.includes('notes') ? widgets.indexOf('notes') : widgets.length - 1
        profiles[id] = { ...profiles[id], widgets: [...widgets.slice(0, after + 1), 'finance', ...widgets.slice(after + 1)] }
      }
    }
  }
  // Copies from before the Dagboek get it right after Gewoontes where it is a default (Persoonlijk).
  if (typeof r.schema !== 'number' || r.schema < 12) {
    for (const id of PROFILE_IDS) {
      const apps = profiles[id].apps
      if (base.profiles[id].apps.includes('journal') && Array.isArray(apps) && !apps.includes('journal')) {
        const after = apps.includes('habits') ? apps.indexOf('habits') : apps.length - 1
        profiles[id] = { ...profiles[id], apps: [...apps.slice(0, after + 1), 'journal', ...apps.slice(after + 1)] }
      }
    }
  }
  // Copies from before the Gaming widget get it first on the Gaming dashboard.
  if (typeof r.schema !== 'number' || r.schema < 13) {
    const widgets = profiles.gaming.widgets
    if (Array.isArray(widgets) && !widgets.includes('gaming')) profiles.gaming = { ...profiles.gaming, widgets: ['gaming', ...widgets] }
  }
  // Copies from before the movable dashboard get the profile card as a widget (first) and the new
  // widgets that are a default in that profile, at the end.
  if (typeof r.schema !== 'number' || r.schema < 15) {
    for (const id of PROFILE_IDS) {
      const widgets = profiles[id].widgets
      if (!Array.isArray(widgets)) continue
      const extra = base.profiles[id].widgets.filter((w) => (w === 'habits' || w === 'quick_note' || w === 'clock' || w === 'shortcuts') && !widgets.includes(w))
      profiles[id] = { ...profiles[id], widgets: [...(widgets.includes('profile') ? [] : (['profile'] as WidgetId[])), ...widgets, ...extra] }
    }
  }
  // Copies from before the agenda widget get the week of the Agenda right after the profile card
  // (and Volgende les), where it is a default.
  if (typeof r.schema !== 'number' || r.schema < 16) {
    for (const id of PROFILE_IDS) {
      const widgets = profiles[id].widgets
      if (!Array.isArray(widgets) || widgets.includes('agenda_week') || !base.profiles[id].widgets.includes('agenda_week')) continue
      const after = Math.max(widgets.indexOf('profile'), widgets.indexOf('next_class'))
      profiles[id] = { ...profiles[id], widgets: [...widgets.slice(0, after + 1), 'agenda_week', ...widgets.slice(after + 1)] }
    }
  }
  // Copies from before Mijn dag get the day as a time line on top, where it is a default.
  if (typeof r.schema !== 'number' || r.schema < 17) {
    for (const id of PROFILE_IDS) {
      const widgets = profiles[id].widgets
      if (!Array.isArray(widgets) || widgets.includes('today') || !base.profiles[id].widgets.includes('today')) continue
      profiles[id] = { ...profiles[id], widgets: ['today', ...widgets] }
    }
  }
  // Copies from before the Weer widget get it right before the clock, where it is a default.
  if (typeof r.schema !== 'number' || r.schema < 18) {
    for (const id of PROFILE_IDS) {
      const widgets = profiles[id].widgets
      if (!Array.isArray(widgets) || widgets.includes('weather') || !base.profiles[id].widgets.includes('weather')) continue
      const at = widgets.includes('clock') ? widgets.indexOf('clock') : widgets.length
      profiles[id] = { ...profiles[id], widgets: [...widgets.slice(0, at), 'weather', ...widgets.slice(at)] }
    }
  }
  // Copies from before the Doelen, Cijfers and Focus widgets get them right before the weather (or the clock), where they are a default.
  if (typeof r.schema !== 'number' || r.schema < 20) {
    for (const id of PROFILE_IDS) {
      let widgets = profiles[id].widgets
      if (!Array.isArray(widgets)) continue
      for (const w of ['focus_meter', 'goals', 'grades'] as const) {
        if (widgets.includes(w) || !base.profiles[id].widgets.includes(w)) continue
        const anchor = widgets.includes('weather') ? 'weather' : 'clock'
        const at = widgets.includes(anchor) ? widgets.indexOf(anchor) : widgets.length
        widgets = [...widgets.slice(0, at), w, ...widgets.slice(at)]
      }
      profiles[id] = { ...profiles[id], widgets }
    }
  }
  const merged = { ...base.schedule, ...(typeof r.schedule === 'object' ? r.schedule : {}) }
  const schedule =
    isTime(merged.start) && isTime(merged.end) && Array.isArray(merged.days) && PROFILE_IDS.includes(merged.profile)
      ? merged
      : base.schedule
  return {
    profiles,
    defaultProfile: PROFILE_IDS.includes(r.defaultProfile as ProfileId) ? (r.defaultProfile as ProfileId) : base.defaultProfile,
    returnProfile: PROFILE_IDS.includes(r.returnProfile as ProfileId) ? (r.returnProfile as ProfileId) : null,
    schedule,
    override:
      r.override &&
      PROFILE_IDS.includes(r.override.profile) &&
      (r.override.mode === 'until-change' ||
        r.override.mode === 'until-manual' ||
        (r.override.mode === 'until-time' && typeof r.override.until === 'number'))
        ? r.override
        : null,
    lessons: Array.isArray(r.lessons) ? r.lessons.filter((l) => l && isTime(l.start) && isTime(l.end) && typeof l.subject === 'string') : [],
    klashubUrl: (typeof r.klashubUrl === 'string' && klashubLink(r.klashubUrl)) || DEFAULT_KLASHUB_URL,
    calendarUrl: typeof r.calendarUrl === 'string' ? r.calendarUrl : '',
    calendarEvents: Array.isArray(r.calendarEvents) ? r.calendarEvents.filter(isCalendarEvent) : [],
    calendarSyncedAt: typeof r.calendarSyncedAt === 'number' ? r.calendarSyncedAt : null,
    googleUrl: typeof r.googleUrl === 'string' ? r.googleUrl : '',
    googleEvents: Array.isArray(r.googleEvents) ? r.googleEvents.filter(isCalendarEvent) : [],
    googleAllDay: Array.isArray(r.googleAllDay) ? r.googleAllDay.filter(isAllDayEvent).slice(0, MAX_ALL_DAY) : [],
    googleSyncedAt: typeof r.googleSyncedAt === 'number' ? r.googleSyncedAt : null,
    extraCalendars: parseExtraCalendars(r.extraCalendars),
    extraEvents: parseExtraEvents(r.extraEvents),
    calendarLook: parseCalendarLook(r.calendarLook),
    calendarLead: CALENDAR_LEADS.includes(r.calendarLead as number) ? (r.calendarLead as number) : 30,
    dagstart: parseDagstart(r.dagstart),
    agenda: parseAgendaRule(r.agenda),
    work: parseWorkRule(r.work),
    klas: typeof r.klas === 'string' ? (normalizeKlas(r.klas) ?? '') : '',
    features: parseSwitches(r.features),
    appSwitches: parseAppSwitches(r.appSwitches),
    classAgenda: parseChoices(r.classAgenda),
    about: parseAbout(r.about),
    browser: parseBrowser(r.browser),
    autoBackup: parseAutoBackup(r.autoBackup),
    schema: PROFILES_SCHEMA,
    revision: typeof r.revision === 'number' ? r.revision : 0,
  }
}

/** The next lesson from [at] on (today later, or the coming days), with when it starts. */
export function nextLesson(lessons: Lesson[], at: number, timeZone?: string): { lesson: Lesson; inDays: number } | null {
  if (lessons.length === 0) return null
  const { day, minutes: now } = localClock(at, timeZone)
  let best: { lesson: Lesson; inDays: number; key: number } | null = null
  for (const lesson of lessons) {
    let inDays = (lesson.day - day + 7) % 7
    // Today's lesson that already ended comes back next week.
    if (inDays === 0 && minutes(lesson.end) <= now) inDays = 7
    const key = inDays * 1440 + minutes(lesson.start)
    if (!best || key < best.key) best = { lesson, inDays, key }
  }
  return best && { lesson: best.lesson, inDays: best.inDays }
}

/** Whether a phone notification from [appName] may pop up in [profile]. */
export function notificationPopsUp(profile: Profile, appName: string): boolean {
  if (!profile.quietNonEssential) return true
  const name = appName.trim().toLowerCase()
  return profile.allowApps.some((a) => a.trim().toLowerCase() === name)
}

/** Moves [item] one place up (-1) or down (+1) in [list]. */
export function moveItem<T>(list: T[], item: T, by: -1 | 1): T[] {
  const i = list.indexOf(item)
  const j = i + by
  if (i < 0 || j < 0 || j >= list.length) return list
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

/** The apps a profile shows, always including the ones you need to switch back. */
export function profileApps(profile: Profile): AppId[] {
  return [...profile.apps.filter((a) => !ALWAYS_VISIBLE_APPS.includes(a)), ...ALWAYS_VISIBLE_APPS]
}

/**
 * Apps per profiel: the apps this profile shows, in order, with the [modules] that are on and not
 * hidden here after its own apps (a module the profile put in its list keeps that place).
 */
export function profileAppsWithModules(profile: Profile, modules: AppId[]): AppId[] {
  const hidden = profile.hidden ?? []
  const own = profile.apps.filter((a) => !ALWAYS_VISIBLE_APPS.includes(a))
  return [...own, ...modules.filter((m) => !own.includes(m) && !hidden.includes(m) && !ALWAYS_VISIBLE_APPS.includes(m))]
}

/**
 * After you change the list in Profielen: [next] becomes the order, every module that is on but
 * not in it is hidden here, and modules that are off now stay hidden as they were.
 */
export function chooseProfileApps(profile: Profile, next: AppId[], modules: AppId[]): Pick<Profile, 'apps' | 'hidden'> {
  const apps = [...new Set(next)].filter((a) => !ALWAYS_VISIBLE_APPS.includes(a))
  const hidden = [...new Set([...(profile.hidden ?? []).filter((h) => !modules.includes(h) && !apps.includes(h)), ...modules.filter((m) => !apps.includes(m))])]
  return { apps, hidden }
}

// About you ------------------------------------------------------------------------------------------

/** What you do: it decides whether the first profile is School (with lessons and KlasHub) or Werk. */
export type LifeRole = 'student' | 'work' | 'other'
export const LIFE_ROLES: LifeRole[] = ['student', 'work', 'other']
export const LIFE_ROLE_LABELS: Record<LifeRole, string> = { student: 'Ik studeer', work: 'Ik werk', other: 'Iets anders' }

export interface AboutMe {
  /** How NEXUS greets you; empty when not filled in. */
  name: string
  role: LifeRole | null
  /** Your school or work, e.g. AP Hogeschool. */
  place: string
  /** YYYY-MM-DD, or empty. */
  birthday: string
  /** Whether friends see the day and month (never the year); on unless you turn it off. */
  shareBirthday: boolean
}

export const EMPTY_ABOUT: AboutMe = { name: '', role: null, place: '', birthday: '', shareBirthday: true }
const MAX_ABOUT = 60

function parseAbout(raw: unknown): AboutMe {
  if (typeof raw !== 'object' || raw === null) return { ...EMPTY_ABOUT }
  const a = raw as Record<string, unknown>
  const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, MAX_ABOUT) : '')
  return {
    name: text(a.name),
    role: LIFE_ROLES.includes(a.role as LifeRole) ? (a.role as LifeRole) : null,
    place: text(a.place),
    birthday: typeof a.birthday === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.birthday) ? a.birthday : '',
    shareBirthday: a.shareBirthday !== false,
  }
}

/** Apps that only make sense while you study. */
export const SCHOOL_ONLY_APPS: AppId[] = ['klashub', 'study', 'grades', 'flashcards']

/** The first profile when you work (or do something else): your day without lessons or KlasHub. */
export const WORK_PROFILE: Pick<Profile, 'name' | 'description' | 'apps' | 'widgets'> = {
  name: 'Werk',
  description: 'Je werkdag: afspraken, taken en notities, met minder afleiding.',
  apps: ['agenda', 'notes', 'files', 'reminders', 'habits', 'insights', 'assistant', 'notifications', 'devices', 'account', 'about'],
  widgets: ['today', 'agenda_week', 'deadlines', 'notes', 'notifications', 'habits', 'quick_note', 'profile', 'clock', 'shortcuts'],
}

/** The two dashboards of a profile: the computer (desktop, Windows, Linux) and the phone. */
export type DashboardDevice = 'pc' | 'phone'

function parseHiddenOn(raw: unknown): Partial<Record<DashboardDevice, WidgetId[]>> {
  if (typeof raw !== 'object' || raw === null) return {}
  const out: Partial<Record<DashboardDevice, WidgetId[]>> = {}
  for (const device of ['pc', 'phone'] as const) {
    const list = (raw as Record<string, unknown>)[device]
    if (Array.isArray(list)) {
      const ids = [...new Set(list.filter((w): w is WidgetId => WIDGET_IDS.includes(w as WidgetId)))]
      if (ids.length > 0) out[device] = ids
    }
  }
  return out
}

/** The widgets a profile shows on [device], in the shared order. */
export const widgetsOnDevice = (profile: Pick<Profile, 'widgets' | 'hiddenOn'>, device: DashboardDevice): WidgetId[] =>
  profile.widgets.filter((w) => !profile.hiddenOn?.[device]?.includes(w))

/** Hides a widget on one device; when it is then on no device at all, it leaves the profile. */
export function hideWidgetOn(profile: Pick<Profile, 'widgets' | 'hiddenOn'>, device: DashboardDevice, id: WidgetId): Pick<Profile, 'widgets' | 'hiddenOn'> {
  const other: DashboardDevice = device === 'pc' ? 'phone' : 'pc'
  const hiddenOn = { ...profile.hiddenOn }
  if (hiddenOn[other]?.includes(id)) {
    // Gone everywhere: drop it from the list, so Toevoegen offers it like any other widget.
    hiddenOn[other] = hiddenOn[other]!.filter((w) => w !== id)
    return { widgets: profile.widgets.filter((w) => w !== id), hiddenOn }
  }
  hiddenOn[device] = [...(hiddenOn[device] ?? []).filter((w) => w !== id), id]
  return { widgets: profile.widgets, hiddenOn }
}

/** Shows a widget on one device: a new one comes last and only there, a hidden one comes back. */
export function showWidgetOn(profile: Pick<Profile, 'widgets' | 'hiddenOn'>, device: DashboardDevice, id: WidgetId): Pick<Profile, 'widgets' | 'hiddenOn'> {
  const other: DashboardDevice = device === 'pc' ? 'phone' : 'pc'
  const hiddenOn = { ...profile.hiddenOn, [device]: (profile.hiddenOn?.[device] ?? []).filter((w) => w !== id) }
  if (profile.widgets.includes(id)) return { widgets: profile.widgets, hiddenOn }
  return { widgets: [...profile.widgets, id], hiddenOn: { ...hiddenOn, [other]: [...(hiddenOn[other] ?? []), id] } }
}

/**
 * Dashboard 2.0: the widgets a profile starts with, in the order that reads best (your day, the
 * week and deadlines first, small helpers last), and no own sizes. "Standaardindeling" in
 * Indeling aanpassen puts a dashboard back to this; nothing changes a dashboard by itself.
 */
export function defaultDashboard(state: ProfilesState, id: ProfileId): Pick<Profile, 'widgets' | 'layout' | 'hiddenOn'> {
  const working = state.about.role !== null && state.about.role !== 'student'
  const widgets = id === 'school' && working ? WORK_PROFILE.widgets : DEFAULT_PROFILES[id].widgets
  return { widgets: working ? widgets.filter((w) => w !== 'klashub' && w !== 'next_class' && w !== 'ai_study') : [...widgets], layout: {}, hiddenOn: {} }
}

/**
 * Saves what you do and shapes the profiles to it: studying keeps School (lessons, KlasHub,
 * Studie); working or something else turns it into Werk and takes the school apps out of every
 * profile. Switching back to studying puts them back. Your own changes to other apps are kept.
 */
export function applyRole(state: ProfilesState, role: LifeRole): ProfilesState {
  const about = { ...state.about, role }
  const profiles = { ...state.profiles }
  if (role === 'student') {
    const base = DEFAULT_PROFILES.school
    profiles.school = { ...profiles.school, name: base.name, description: base.description, apps: [...base.apps], widgets: [...base.widgets] }
    for (const id of PROFILE_IDS) {
      if (id === 'school') continue
      const missing = DEFAULT_PROFILES[id].apps.filter((a) => SCHOOL_ONLY_APPS.includes(a) && !profiles[id].apps.includes(a))
      if (missing.length > 0) profiles[id] = { ...profiles[id], apps: [...profiles[id].apps, ...missing] }
    }
  } else {
    profiles.school = { ...profiles.school, ...WORK_PROFILE, apps: [...WORK_PROFILE.apps], widgets: [...WORK_PROFILE.widgets] }
    for (const id of PROFILE_IDS) {
      const apps = profiles[id].apps.filter((a) => !SCHOOL_ONLY_APPS.includes(a))
      const widgets = profiles[id].widgets.filter((w) => w !== 'klashub' && w !== 'next_class' && w !== 'ai_study')
      if (apps.length !== profiles[id].apps.length || widgets.length !== profiles[id].widgets.length) profiles[id] = { ...profiles[id], apps, widgets }
    }
  }
  return { ...state, about, profiles }
}

/** Fills in what you typed about yourself (name, school or work, birthday); the role goes through [applyRole]. */
export function setAbout(state: ProfilesState, patch: Partial<Omit<AboutMe, 'role'>>): ProfilesState {
  return { ...state, about: parseAbout({ ...state.about, ...patch }) }
}

/** Whether NEXUS should still ask who you are (nothing filled in yet). */
export const needsAbout = (state: Pick<ProfilesState, 'about'>) => state.about.role === null
