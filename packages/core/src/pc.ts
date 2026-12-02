/**
 * Pc bedienen: the pure part of NEXUS AI's actions on the computer (desktop app only). Finding a
 * program or window by the name the person used, and which files NEXUS may open. The desktop app
 * checks the same rules again before it does anything.
 */

/** A program from the Start menu (Windows) or the application list (Linux). */
export interface PcApp {
  name: string
  /** Where the desktop app finds it again; only ids it listed itself are started. */
  id: string
}

/** An open window on Windows. */
export interface PcWindow {
  id: string
  title: string
}

export type PcFolder = 'home' | 'documents' | 'downloads' | 'desktop' | 'pictures' | 'music' | 'videos'

export const PC_FOLDERS: Record<PcFolder, string> = {
  home: 'je hele gebruikersmap',
  documents: 'Documenten',
  downloads: 'Downloads',
  desktop: 'Bureaublad',
  pictures: 'Afbeeldingen',
  music: 'Muziek',
  videos: "Video's",
}

export type PcWindowAction = 'focus' | 'minimize' | 'maximize' | 'restore' | 'close'

export const PC_WINDOW_ACTIONS: Record<PcWindowAction, string> = {
  focus: 'naar voren halen',
  minimize: 'minimaliseren',
  maximize: 'maximaliseren',
  restore: 'terugzetten',
  close: 'sluiten',
}

/**
 * Files that would run code instead of showing a document. NEXUS AI never opens these: starting
 * programs goes through the Start menu (pc_open_app), where the person can see what starts.
 */
export const BLOCKED_OPEN_EXTENSIONS = [
  'exe', 'com', 'bat', 'cmd', 'ps1', 'psm1', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh', 'msi', 'msp', 'scr', 'pif',
  'cpl', 'hta', 'reg', 'lnk', 'url', 'jar', 'appref-ms', 'application', 'gadget', 'inf', 'sh', 'run', 'appimage',
  'desktop', 'py', 'pyw', 'msc', 'scf', 'settingcontent-ms', 'library-ms', 'search-ms',
]

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function score(name: string, query: string): number {
  const n = normalize(name)
  const q = normalize(query)
  if (!q) return 0
  if (n === q) return 4
  if (n.startsWith(q)) return 3
  if (n.split(' ').some((word) => word.startsWith(q))) return 2
  return q.split(' ').every((word) => n.includes(word)) ? 1 : 0
}

/** Programs that fit the name, best first: exact name, then the start of the name, then words. */
export function matchApps(apps: PcApp[], query: string): PcApp[] {
  return apps
    .map((app) => ({ app, s: score(app.name, query) }))
    .filter((m) => m.s > 0)
    .sort((a, b) => b.s - a.s || a.app.name.length - b.app.name.length || a.app.name.localeCompare(b.app.name))
    .map((m) => m.app)
}

/**
 * The program to start for a name, or the candidates to ask about. One exact match wins; else a
 * single best match; with several equally good ones NEXUS AI asks instead of guessing.
 */
export function pickApp(apps: PcApp[], query: string): { app: PcApp } | { options: PcApp[] } {
  const ranked = apps.map((app) => ({ app, s: score(app.name, query) })).filter((m) => m.s > 0)
  if (ranked.length === 0) return { options: [] }
  const best = Math.max(...ranked.map((m) => m.s))
  const top = ranked.filter((m) => m.s === best).map((m) => m.app)
  // Two shortcuts with the same name (for everyone and for this user) are the same program.
  const distinct = top.filter((a, i) => top.findIndex((b) => normalize(b.name) === normalize(a.name)) === i)
  if (distinct.length === 1) return { app: distinct[0] }
  return { options: matchApps(apps, query).slice(0, 10) }
}

/** The window whose title fits, or the candidates when that is unclear. */
export function pickWindow(windows: PcWindow[], query: string): { window: PcWindow } | { options: PcWindow[] } {
  const ranked = windows.map((w) => ({ w, s: score(w.title, query) })).filter((m) => m.s > 0)
  if (ranked.length === 0) return { options: [] }
  const best = Math.max(...ranked.map((m) => m.s))
  const top = ranked.filter((m) => m.s === best)
  if (top.length === 1) return { window: top[0].w }
  return { options: top.map((m) => m.w).slice(0, 10) }
}

/** Why a path may not be opened, or null. Only the extension is judged here. */
export function openProblem(path: string): string | null {
  const name = path.split(/[\\/]/).pop() ?? ''
  if (!name.trim()) return 'Geef het volledige pad van een bestand of map.'
  const dot = name.lastIndexOf('.')
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
  if (BLOCKED_OPEN_EXTENSIONS.includes(ext)) {
    return `NEXUS AI opent geen .${ext}-bestanden, want die starten code. Open een programma met pc_open_app.`
  }
  return null
}

/** A volume request as the desktop app takes it; an error text when it makes no sense. */
export function parseVolume(input: { percent?: unknown; muted?: unknown }): { percent?: number; muted?: boolean } | string {
  const out: { percent?: number; muted?: boolean } = {}
  if (input.percent !== undefined) {
    if (typeof input.percent !== 'number' || !Number.isFinite(input.percent) || input.percent < 0 || input.percent > 100) {
      return 'percent moet tussen 0 en 100 liggen.'
    }
    out.percent = Math.round(input.percent)
  }
  if (input.muted !== undefined) {
    if (typeof input.muted !== 'boolean') return 'muted moet true of false zijn.'
    out.muted = input.muted
  }
  return out
}
