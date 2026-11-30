/**
 * Snelle opdrachten in de Launcher: a plain sentence ("herinner me morgen om 9u aan de bib",
 * "deadline verslag vrijdag", "open de agenda") fills in the matching launcher command, without
 * NEXUS AI. The idea comes from JARVIS's fast path; unlike there, nothing runs straight away: the
 * command form shows what will happen and the person confirms with Uitvoeren. Opening an app is
 * the only thing that happens at once, as it always did from the Launcher. Pure logic.
 */
import { parseCapture } from './capture'
import type { CommandValues } from './launcher'
import { normalize } from './search'
import type { AppId } from './windows'

export type QuickCommand =
  | { kind: 'command'; id: string; values: CommandValues; summary: string }
  | { kind: 'open'; app: AppId; summary: string }

/** "2026-12-01T09:00" in local time: the value of a datetime-local field. */
export function localDateTime(t: number): string {
  const d = new Date(t)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const when = (t: number) => new Date(t).toLocaleString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const PROFILES: Record<string, string> = {
  school: 'school',
  werk: 'school',
  persoonlijk: 'personal',
  prive: 'personal',
  gaming: 'gaming',
  gamen: 'gaming',
  developer: 'developer',
  ontwikkelaar: 'developer',
}

/** Strips a leading phrase and the little words after it ("aan", "dat", ":"). */
const after = (text: string, re: RegExp) => text.replace(re, '').replace(/^\s*(?:aan|dat|om te|:|-)\s+/i, '').trim()

/**
 * The command a sentence asks for, or null when it is not one of the known shapes (then the
 * Launcher just searches). [apps] are the apps the person can open, for "open …".
 */
export function quickCommand(raw: string, now: number, apps: Array<{ id: AppId; title: string }>): QuickCommand | null {
  const text = raw.trim().replace(/\s+/g, ' ')
  if (text.length < 3 || text.length > 200) return null
  const lower = normalize(text)

  // Focus and gaming first: "start gaming" means the timer, not opening Gaming Companion.
  if (/^(?:start\s+)?(?:een\s+)?focus(?:ronde)?(?:\s+starten)?$/.test(lower)) return { kind: 'command', id: 'focus.start', values: {}, summary: 'Focus starten' }
  if (/^(?:start\s+)?gaming(?:\s+starten)?$/.test(lower) || /^(?:ik\s+)?ga\s+gamen$/.test(lower)) return { kind: 'command', id: 'gaming.start', values: {}, summary: 'Gaming starten' }

  // Open an app: "open de agenda", "agenda openen", "start notities".
  const open = lower.match(/^(?:open|start|toon)\s+(?:de\s+|het\s+|mijn\s+)?(.+)$/) ?? lower.match(/^(?:de\s+|het\s+|mijn\s+)?(.+?)\s+(?:openen|starten)$/)
  if (open) {
    const name = open[1].trim()
    const app = apps.find((a) => normalize(a.title) === name) ?? apps.find((a) => normalize(a.title).startsWith(name) && name.length >= 3)
    if (app) return { kind: 'open', app: app.id, summary: `${app.title} openen` }
  }

  // Reminder: "herinner me morgen om 9u aan de bib", "herinnering vrijdag 14u tandarts".
  if (/^(?:herinner\s+me|herinnering|reminder)\b/.test(lower)) {
    const rest = after(text, /^(?:herinner\s+me|herinnering|reminder)\b\s*/i)
    const c = parseCapture(rest, 'reminder', now)
    const title = after(c.title, /^/)
    if (!title || c.at === null) return null
    return { kind: 'command', id: 'reminder.new', values: { title: title.slice(0, 120), at: localDateTime(c.at) }, summary: `Herinnering "${title}" op ${when(c.at)}` }
  }

  // Deadline: "deadline verslag vrijdag", "verslag indienen tegen 3/12".
  if (/^deadline\b/.test(lower) || /\b(?:indienen|inleveren)\b/.test(lower)) {
    const c = parseCapture(after(text, /^deadline\b\s*/i), 'deadline', now)
    if (!c.title || c.at === null) return null
    return { kind: 'command', id: 'deadline.new', values: { title: c.title.slice(0, 160), dueAt: localDateTime(c.at) }, summary: `Deadline "${c.title}" tegen ${when(c.at)}` }
  }

  // Note: "notitie boodschappen", "nieuwe notitie: idee voor Nexus".
  const note = text.match(/^(?:nieuwe\s+)?notitie\b\s*:?\s*(.*)$/i)
  if (note) {
    const title = note[1].trim().slice(0, 200)
    return { kind: 'command', id: 'note.new', values: { title }, summary: title ? `Notitie "${title}"` : 'Lege notitie' }
  }

  // Profile: "profiel gaming", "wissel naar school".
  const profile = lower.match(/^(?:profiel|wissel\s+naar|naar\s+profiel)\s+(?:profiel\s+)?(\w+)$/)
  if (profile && PROFILES[profile[1]]) return { kind: 'command', id: 'profile.switch', values: { profile: PROFILES[profile[1]] }, summary: `Profiel ${profile[1]}` }

  return null
}
