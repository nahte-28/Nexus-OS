import type { AiPersonality, FinanceState, GradesState, HabitsState } from '@nexus/core'
import { financeFacts, monthLabel, focusData, gradesData, habitsData, weeksProblem } from '@nexus/core'
import { appointmentsOf, AGENDA_RANGE_MAX_DAYS, factProblem, lessonsInRange, type AgendaInput, matchApps, nextOccurrence, openProblem, parseVolume, PC_FOLDERS, PC_WINDOW_ACTIONS, pickApp, pickWindow, type PcFolder, type PcWindowAction, openDeadlines, parseAppointment, repeatLabel, parseDeadline, parseReminder, REPEAT_LABELS, TARGET_LABELS, PLAN_TASK_MAX_MINUTES, type Note, type TaskToPlan, type ThemeId } from '@nexus/core'
import { phonesOf, type ConnectEngine } from '../connect/engine'
import type { LifeStore } from '../life/store'
import type { PcApi } from '../platform/pc'
import type { RemindersStore } from '../reminders/store'

/** What the assistant's actions may touch. Passed in, so tests can use fakes. */
export interface ToolContext {
  notes: { getSnapshot(): Note[]; add(): string; update(id: string, patch: { title?: string; body?: string }): void }
  reminders: Pick<RemindersStore, 'getSnapshot' | 'add' | 'remove'>
  life: Pick<LifeStore, 'getSnapshot' | 'addDeadline' | 'addAppointment'>
  connect: Pick<ConnectEngine, 'getSnapshot' | 'notifyPhones'>
  setTheme(theme: ThemeId): void
  now(): number
  /** Inplannen: finds free time for a task and puts the blocks in the Agenda. */
  planTask?(task: TaskToPlan): Promise<{ blocks: Array<{ start: number; end: number }>; short: Array<{ minutes: number }> }>
  /** Lessons (school calendar or typed-in timetable) and linked calendars, as the Agenda shows them. */
  calendar?: () => Pick<AgendaInput, 'calendarEvents' | 'googleEvents' | 'timetable'>
  /** The computer, in the desktop app only (pc bedienen). */
  pc?: PcApi | null
  /** How NEXUS AI talks (persoonlijkheid). */
  personality?: () => AiPersonality
  /** Het geheugen van NEXUS AI. */
  memory?: { all(): Array<{ id: string; text: string }>; relevant(question: string): Array<{ id: string; text: string }>; remember(text: string): { id: string; known: boolean }; forget(id: string): { text: string } | null }
  /** NEXUS's own apps: which may be opened, and opening one in the shell. */
  nexusApps?: { list(): Array<{ id: string; title: string }>; open(id: string): boolean }
  /** The person's own data, read-only (Vraag het aan je data). */
  data?: {
    grades(): Promise<GradesState>
    habits(): Promise<HabitsState>
    focus(): Promise<Array<{ at: number; minutes: number; task?: string }>>
    finance(): Promise<FinanceState>
  }
  /** JARVIS next to NEXUS: the folder chosen in the JARVIS app, and starting it. */
  jarvis?: { folder(): string | null; start(folder: string): Promise<void> }
}

export interface ToolSpec {
  /** Short name on the permission card and in "always allow". */
  label: string
  /** True when the action only reads; it is still asked, but shown as lower impact. */
  readOnly: boolean
  /** One sentence about what will happen, shown before the user allows it. */
  describe(input: Record<string, unknown>, ctx?: ToolContext): string
  /** An error text when the input cannot be run, else null. */
  validate(input: Record<string, unknown>, ctx: ToolContext): string | null
  run(input: Record<string, unknown>, ctx: ToolContext): Promise<string>
  /** False when this device cannot do the action at all; it is then not offered to NEXUS AI. */
  available?(ctx: ToolContext): boolean
}

const MAX_NOTE_RESULTS = 10
const MAX_NOTE_CHARS = 1500

function str(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function when(at: number): string {
  return new Date(at).toLocaleString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
}

function fileName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? path
}

const onPc = (ctx: ToolContext) => Boolean(ctx.pc)
const withWindows = (ctx: ToolContext) => Boolean(ctx.pc?.windows)
const hasData = (ctx: ToolContext) => Boolean(ctx.data)
const isMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)
const weeksOf = (input: Record<string, unknown>) => (typeof input.weeks === 'number' ? input.weeks : 4)
const NO_PC = 'Dit kan alleen in de Windows- of Linux-app van NEXUS.'

function phones(ctx: ToolContext) {
  return phonesOf(ctx.connect.getSnapshot())
}

export const TOOL_SPECS: Record<string, ToolSpec> = {
  search_notes: {
    label: 'Notities lezen',
    readOnly: true,
    describe: (input) => (str(input.query)?.trim() ? `Je notities doorzoeken op "${str(input.query)!.trim()}".` : 'Je recentste notities lezen.'),
    validate: (input) => (input.query === undefined || typeof input.query === 'string' ? null : 'query moet tekst zijn.'),
    run: async (input, ctx) => {
      const words = (str(input.query) ?? '').toLowerCase().split(/\s+/).filter(Boolean)
      const notes = ctx.notes
        .getSnapshot()
        .filter((n) => {
          const haystack = `${n.title}\n${n.body}`.toLowerCase()
          return words.every((w) => haystack.includes(w))
        })
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, MAX_NOTE_RESULTS)
      if (notes.length === 0) return words.length ? 'Geen notities gevonden met die woorden.' : 'Er zijn nog geen notities.'
      return JSON.stringify(
        notes.map((n) => ({
          id: n.id,
          title: n.title || '(zonder titel)',
          body: n.body.length > MAX_NOTE_CHARS ? `${n.body.slice(0, MAX_NOTE_CHARS)}…` : n.body,
          updated: new Date(n.updatedAt).toISOString(),
        })),
      )
    },
  },

  create_note: {
    label: 'Notitie maken',
    readOnly: false,
    describe: (input) => `Een notitie "${str(input.title) ?? ''}" maken.`,
    validate: (input) =>
      typeof input.title !== 'string' || typeof input.body !== 'string'
        ? 'title en body moeten tekst zijn.'
        : !input.title.trim() && !input.body.trim()
          ? 'De notitie is leeg.'
          : null,
    run: async (input, ctx) => {
      const id = ctx.notes.add()
      ctx.notes.update(id, { title: str(input.title)!.trim().slice(0, 200), body: str(input.body)! })
      return `Notitie aangemaakt (id ${id}).`
    },
  },

  list_reminders: {
    label: 'Herinneringen bekijken',
    readOnly: true,
    describe: () => 'Je geplande herinneringen bekijken.',
    validate: () => null,
    run: async (_input, ctx) => {
      const list = ctx.reminders.getSnapshot()
      if (list.length === 0) return 'Er zijn geen herinneringen gepland.'
      return JSON.stringify(
        list.map((r) => ({
          id: r.id,
          title: r.title,
          at: new Date(r.at).toISOString(),
          repeat: r.repeat,
          target: r.target,
        })),
      )
    },
  },

  create_reminder: {
    label: 'Herinnering plannen',
    readOnly: false,
    describe: (input) => {
      const parsed = parseReminder(input, Date.now())
      if (!parsed.ok) return `Een herinnering "${str(input.title) ?? ''}" plannen.`
      const { title, at, repeat, target } = parsed.value
      return `"${title}" plannen op ${when(at)} (${REPEAT_LABELS[repeat].toLowerCase()}, ${TARGET_LABELS[target].toLowerCase()}).`
    },
    validate: (input, ctx) => {
      const parsed = parseReminder(input, ctx.now())
      return parsed.ok ? null : parsed.error
    },
    run: async (input, ctx) => {
      const parsed = parseReminder(input, ctx.now())
      if (!parsed.ok) throw new Error(parsed.error)
      const reminder = await ctx.reminders.add(parsed.value, ctx.now())
      const warning =
        reminder.target === 'phone' && phones(ctx).length === 0 ? ' Let op: er is nog geen gsm gekoppeld, dus ze verschijnt alleen hier.' : ''
      return `Gepland op ${when(reminder.at)} (id ${reminder.id}).${warning}`
    },
  },

  delete_reminder: {
    label: 'Herinnering verwijderen',
    readOnly: false,
    describe: (input) => `Een herinnering verwijderen (${str(input.id) ?? '?'}).`,
    validate: (input, ctx) =>
      typeof input.id !== 'string'
        ? 'id moet tekst zijn.'
        : ctx.reminders.getSnapshot().some((r) => r.id === input.id)
          ? null
          : 'Geen herinnering met dat id. Gebruik eerst list_reminders.',
    run: async (input, ctx) => ((await ctx.reminders.remove(str(input.id)!)) ? 'Verwijderd.' : 'Niet gevonden.'),
  },

  list_agenda: {
    label: 'Agenda bekijken',
    readOnly: true,
    describe: () => "Je lessen, gekoppelde agenda's, open deadlines en komende afspraken bekijken.",
    validate: (input) =>
      input.from !== undefined && (typeof input.from !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.from))
        ? 'from moet een datum zijn als YYYY-MM-DD.'
        : input.days !== undefined && (typeof input.days !== 'number' || input.days < 1 || input.days > AGENDA_RANGE_MAX_DAYS)
          ? `days moet tussen 1 en ${AGENDA_RANGE_MAX_DAYS} liggen.`
          : null,
    run: async (input, ctx) => {
      const from = typeof input.from === 'string' ? new Date(`${input.from}T12:00:00`).getTime() : ctx.now()
      const days = typeof input.days === 'number' ? input.days : 7
      const lessons = ctx.calendar
        ? lessonsInRange(ctx.calendar(), from, days).map((e) => ({
            type: e.kind === 'lesson' ? 'les' : 'agenda',
            title: e.title,
            start: when(e.at),
            end: new Date(e.end).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }),
            ...(e.detail ? { where: e.detail } : {}),
          }))
        : []
      const items = ctx.life.getSnapshot()
      const deadlines = openDeadlines(items).map((d) => ({ type: 'deadline', title: d.title, due: new Date(d.dueAt).toISOString() }))
      const appointments = appointmentsOf(items).flatMap((a) => {
        // A series shows its next time, with how it repeats.
        const next = nextOccurrence(a, ctx.now())
        if (!next) return []
        return [{ type: 'afspraak', title: a.title, start: new Date(next.startAt).toISOString(), end: new Date(next.endAt).toISOString(), location: a.location || undefined, repeat: a.repeat ? repeatLabel(a.repeat, a.startAt) : undefined }]
      })
      const all = [...deadlines, ...appointments].slice(0, 60)
      if (!all.length && !lessons.length) return 'Geen lessen, open deadlines of komende afspraken.'
      return JSON.stringify({ lessenEnAgenda: lessons.slice(0, 120), deadlinesEnAfspraken: all })
    },
  },

  create_deadline: {
    label: 'Deadline toevoegen',
    readOnly: false,
    describe: (input) => {
      const parsed = parseDeadline({ ...input, projectId: null, notes: str(input.notes) ?? '' })
      return parsed.ok ? `Deadline "${parsed.value.title}" toevoegen tegen ${when(parsed.value.dueAt)}.` : `Een deadline "${str(input.title) ?? ''}" toevoegen.`
    },
    validate: (input) => {
      const parsed = parseDeadline({ ...input, projectId: null, notes: str(input.notes) ?? '' })
      return parsed.ok ? null : parsed.error
    },
    run: async (input, ctx) => {
      const parsed = parseDeadline({ ...input, projectId: null, notes: str(input.notes) ?? '' })
      if (!parsed.ok) throw new Error(parsed.error)
      await ctx.life.addDeadline(parsed.value, ctx.now())
      return `Deadline toegevoegd in de Agenda, tegen ${when(parsed.value.dueAt)}.`
    },
  },

  create_appointment: {
    label: 'Afspraak toevoegen',
    readOnly: false,
    describe: (input) => {
      const parsed = parseAppointment(input)
      return parsed.ok ? `Afspraak "${parsed.value.title}" toevoegen op ${when(parsed.value.startAt)}.` : `Een afspraak "${str(input.title) ?? ''}" toevoegen.`
    },
    validate: (input) => {
      const parsed = parseAppointment(input)
      return parsed.ok ? null : parsed.error
    },
    run: async (input, ctx) => {
      const parsed = parseAppointment(input)
      if (!parsed.ok) throw new Error(parsed.error)
      await ctx.life.addAppointment(parsed.value, ctx.now())
      return `Afspraak toegevoegd in de Agenda, op ${when(parsed.value.startAt)}.`
    },
  },

  plan_task: {
    label: 'Taak inplannen',
    readOnly: false,
    describe: (input) => {
      const minutes = typeof input.minutes === 'number' ? input.minutes : 0
      const due = typeof input.dueAt === 'string' && Number.isFinite(Date.parse(input.dueAt)) ? ` voor ${when(Date.parse(input.dueAt))}` : ''
      return `Vrije tijd zoeken voor "${str(input.title) ?? ''}" (${minutes < 60 ? `${minutes} min` : `${Math.round((minutes / 60) * 10) / 10} uur`})${due} en die in je Agenda zetten.`
    },
    validate: (input, ctx) =>
      !ctx.planTask
        ? 'Inplannen kan hier niet.'
        : typeof input.title !== 'string' || !input.title.trim()
          ? 'title is verplicht.'
          : typeof input.minutes !== 'number' || !Number.isFinite(input.minutes) || input.minutes < 15 || input.minutes > PLAN_TASK_MAX_MINUTES
            ? `minutes moet tussen 15 en ${PLAN_TASK_MAX_MINUTES} liggen.`
            : input.dueAt !== undefined && (typeof input.dueAt !== 'string' || !Number.isFinite(Date.parse(input.dueAt)))
              ? 'dueAt moet een ISO 8601-tijdstip zijn.'
              : input.dueAt !== undefined && Date.parse(str(input.dueAt)!) <= ctx.now()
                ? 'De deadline is al voorbij.'
                : null,
    run: async (input, ctx) => {
      const title = str(input.title)!.trim()
      // Without a time, a deadline with the same name in the Agenda decides.
      const deadline = openDeadlines(ctx.life.getSnapshot()).find((d) => d.title.trim().toLowerCase() === title.toLowerCase() && d.dueAt > ctx.now())
      const dueAt = str(input.dueAt) ? Date.parse(str(input.dueAt)!) : (deadline?.dueAt ?? null)
      const { blocks, short } = await ctx.planTask!({ title, dueAt, minutes: input.minutes as number })
      if (blocks.length === 0) return 'Er is geen vrij moment gevonden in de studietijden (Studie > Planning). Er is niets ingepland.'
      const left = short[0] ? ` Nog ${short[0].minutes} min vond geen plek${dueAt ? ' voor de deadline' : ''}.` : ''
      return `In de Agenda gezet als "Werken aan: ${title}": ${blocks.map((b) => `${new Date(b.start).toISOString()} tot ${new Date(b.end).toISOString()}`).join('; ')}.${left}`
    },
  },

  read_grades: {
    label: 'Cijfers lezen',
    readOnly: true,
    describe: () => 'Je vakken en cijfers uit Cijfers lezen.',
    validate: () => null,
    available: hasData,
    run: async (_input, ctx) => gradesData(await ctx.data!.grades()),
  },

  read_habits: {
    label: 'Gewoontes lezen',
    readOnly: true,
    describe: (input) => `Je gewoontes en reeksen van de laatste ${weeksOf(input)} weken lezen.`,
    validate: (input) => weeksProblem(input.weeks),
    available: hasData,
    run: async (input, ctx) => habitsData(await ctx.data!.habits(), ctx.now(), weeksOf(input)),
  },

  read_focus: {
    label: 'Focustijd lezen',
    readOnly: true,
    describe: (input) => `Je focustijd van de laatste ${weeksOf(input)} weken lezen.`,
    validate: (input) => weeksProblem(input.weeks),
    available: hasData,
    run: async (input, ctx) => focusData(await ctx.data!.focus(), ctx.now(), weeksOf(input)),
  },

  read_finance: {
    label: 'Financiën lezen',
    readOnly: true,
    describe: (input) => (isMonth(input.month) ? `De totalen van ${monthLabel(input.month)} uit Financiën lezen.` : 'De totalen van deze maand uit Financiën lezen.'),
    validate: (input) => (input.month === undefined || isMonth(input.month) ? null : 'month moet een maand zijn als YYYY-MM.'),
    available: hasData,
    run: async (input, ctx) => {
      const state = await ctx.data!.finance()
      const empty = [state.transactions, state.subscriptions, state.budgets, state.goals, state.recurring, state.shared].every((list: Array<{ deletedAt: number | null }>) => !list.some((x) => x.deletedAt === null))
      return empty ? 'Er staat nog niets in Financiën.' : financeFacts(state, ctx.now(), str(input.month))
    },
  },

  send_to_phone: {
    label: 'Melding naar gsm sturen',
    readOnly: false,
    describe: (input) => `Nu een melding "${str(input.title) ?? ''}" naar je gsm en horloge sturen.`,
    validate: (input, ctx) =>
      typeof input.title !== 'string' || !input.title.trim()
        ? 'title is verplicht.'
        : input.text !== undefined && typeof input.text !== 'string'
          ? 'text moet tekst zijn.'
          : phones(ctx).length === 0
            ? 'Er is geen gsm gekoppeld, of NEXUS Connect is niet verbonden.'
            : null,
    run: async (input, ctx) => {
      const targets = phones(ctx)
      await ctx.connect.notifyPhones(str(input.title)!, str(input.text))
      return `Verstuurd naar ${targets.map((p) => p.name).join(', ')}.`
    },
  },

  set_theme: {
    label: 'Thema wisselen',
    readOnly: false,
    describe: (input) => `Het thema wisselen naar ${input.theme === 'pulse' ? 'Pulse' : 'Focus'}.`,
    validate: (input) => (input.theme === 'focus' || input.theme === 'pulse' ? null : 'theme moet focus of pulse zijn.'),
    run: async (input, ctx) => {
      ctx.setTheme(input.theme as ThemeId)
      return `Thema is nu ${input.theme === 'pulse' ? 'Pulse' : 'Focus'}.`
    },
  },

  remember: {
    label: 'Onthouden',
    readOnly: false,
    available: (ctx) => Boolean(ctx.memory),
    describe: (input) => `Onthouden: "${str(input.fact) ?? ''}"`,
    validate: (input, ctx) => {
      if (!ctx.memory) return 'Het geheugen is hier niet beschikbaar.'
      if (typeof input.fact !== 'string') return 'fact moet tekst zijn.'
      return factProblem(input.fact) ?? (/\b(wachtwoord|password|pincode|iban|be\d{2}\s?\d{4})/i.test(input.fact) ? 'Wachtwoorden, codes en rekeningnummers onthoudt NEXUS AI niet.' : null)
    },
    run: async (input, ctx) => {
      const r = ctx.memory!.remember(str(input.fact)!)
      return r.known ? `Dat wist je al (${r.id}).` : `Onthouden (${r.id}).`
    },
  },

  forget_fact: {
    label: 'Vergeten',
    readOnly: false,
    available: (ctx) => Boolean(ctx.memory),
    describe: (input, ctx) => {
      const fact = ctx?.memory?.all().find((f) => f.id === str(input.id))
      return fact ? `Vergeten: "${fact.text}"` : 'Een onthouden feit vergeten.'
    },
    validate: (input, ctx) => (!ctx.memory ? 'Het geheugen is hier niet beschikbaar.' : typeof input.id !== 'string' || !input.id ? 'id is verplicht.' : null),
    run: async (input, ctx) => {
      const gone = ctx.memory!.forget(str(input.id)!)
      return gone ? `Vergeten: "${gone.text}".` : 'Er is geen onthouden feit met dat id.'
    },
  },

  open_nexus_app: {
    label: 'NEXUS-app openen',
    readOnly: false,
    available: (ctx) => Boolean(ctx.nexusApps),
    describe: (input) => `De NEXUS-app "${str(input.name) ?? ''}" openen.`,
    validate: (input, ctx) => (!ctx.nexusApps ? 'Apps openen kan hier niet.' : typeof input.name !== 'string' || !input.name.trim() ? 'name is verplicht.' : null),
    run: async (input, ctx) => {
      const apps = ctx.nexusApps!.list().map((a) => ({ name: a.title, id: a.id }))
      // "mijn agenda", "de notities-app" → the app's own name.
      const name = str(input.name)!.trim().replace(/^(mijn|de|het|je)\s+/i, '').replace(/[\s-]*app$/i, '')
      const pick = pickApp(apps, name)
      if (!('app' in pick)) {
        return pick.options.length
          ? `Er is niets geopend: meerdere apps passen (${pick.options.map((a) => a.name).join(', ')}). Vraag welke de gebruiker bedoelt.`
          : `Geen NEXUS-app met die naam (of ze staat uit in Apps aan/uit). Beschikbaar: ${apps.map((a) => a.name).join(', ')}.`
      }
      return ctx.nexusApps!.open(pick.app.id) ? `${pick.app.name} geopend.` : 'NEXUS kon het venster nu niet openen.'
    },
  },

  pc_start_jarvis: {
    label: 'JARVIS starten',
    readOnly: false,
    available: (ctx) => Boolean(ctx.pc && ctx.jarvis),
    describe: () => 'JARVIS starten op deze pc.',
    validate: (_input, ctx) => (!ctx.pc || !ctx.jarvis ? NO_PC : !ctx.jarvis.folder() ? 'Er is nog geen JARVIS-map gekozen. De gebruiker kiest die één keer in de JARVIS-app van NEXUS.' : null),
    run: async (_input, ctx) => {
      await ctx.jarvis!.start(ctx.jarvis!.folder()!)
      return 'JARVIS wordt gestart; het opent zo zijn eigen venster.'
    },
  },

  pc_find_apps: {
    label: "Programma's zoeken",
    readOnly: true,
    available: onPc,
    describe: (input) => `Programma's op deze pc zoeken met "${str(input.query) ?? ''}".`,
    validate: (input, ctx) => (!ctx.pc ? NO_PC : typeof input.query !== 'string' || !input.query.trim() ? 'query is verplicht.' : null),
    run: async (input, ctx) => {
      const found = matchApps(await ctx.pc!.apps(), str(input.query)!).slice(0, 20)
      return found.length ? JSON.stringify(found.map((a) => a.name)) : 'Geen programma gevonden met die naam.'
    },
  },

  pc_open_app: {
    label: 'Programma starten',
    readOnly: false,
    available: onPc,
    describe: (input) => `"${str(input.name) ?? ''}" starten op deze pc.`,
    validate: (input, ctx) => (!ctx.pc ? NO_PC : typeof input.name !== 'string' || !input.name.trim() ? 'name is verplicht.' : null),
    run: async (input, ctx) => {
      const pick = pickApp(await ctx.pc!.apps(), str(input.name)!)
      if ('app' in pick) {
        await ctx.pc!.openApp(pick.app.id)
        return `"${pick.app.name}" gestart.`
      }
      if (pick.options.length === 0) return 'Geen programma met die naam in het Startmenu. Er is niets gestart.'
      return `Er is niets gestart: meerdere programma's passen (${pick.options.map((a) => a.name).join(', ')}). Vraag welk de gebruiker bedoelt.`
    },
  },

  pc_search_files: {
    label: 'Bestanden zoeken',
    readOnly: true,
    available: onPc,
    describe: (input) => {
      const folder = PC_FOLDERS[(str(input.folder) ?? 'home') as PcFolder] ?? PC_FOLDERS.home
      return `In ${folder} zoeken naar bestanden met "${str(input.query) ?? ''}" in de naam.`
    },
    validate: (input, ctx) =>
      !ctx.pc
        ? NO_PC
        : typeof input.query !== 'string' || !input.query.trim()
          ? 'query is verplicht.'
          : input.folder !== undefined && !(typeof input.folder === 'string' && input.folder in PC_FOLDERS)
            ? `folder moet een van ${Object.keys(PC_FOLDERS).join(', ')} zijn.`
            : null,
    run: async (input, ctx) => {
      const found = await ctx.pc!.searchFiles(str(input.query)!.trim(), str(input.folder))
      if (found.hits.length === 0) return found.complete ? 'Geen bestanden gevonden met die naam.' : 'Niets gevonden in de tijd die er was; probeer een kleinere map of andere woorden.'
      const hits = found.hits.map((h) => ({
        path: h.path,
        type: h.folder ? 'map' : 'bestand',
        size: h.folder ? undefined : h.size,
        modified: h.modified ? new Date(h.modified).toISOString() : undefined,
      }))
      return JSON.stringify({ hits, complete: found.complete })
    },
  },

  pc_open_file: {
    label: 'Bestand openen',
    readOnly: false,
    available: onPc,
    describe: (input) => `"${fileName(str(input.path) ?? '')}" openen met het standaardprogramma (${str(input.path) ?? ''}).`,
    validate: (input, ctx) => (!ctx.pc ? NO_PC : typeof input.path !== 'string' ? 'path moet tekst zijn.' : openProblem(input.path)),
    run: async (input, ctx) => `Geopend: ${await ctx.pc!.openFile(str(input.path)!)}.`,
  },

  pc_volume: {
    label: 'Volume regelen',
    readOnly: false,
    available: onPc,
    describe: (input) => {
      const change = parseVolume(input)
      if (typeof change === 'string') return 'Het volume regelen.'
      const parts = [
        change.percent !== undefined ? `het volume op ${change.percent}% zetten` : '',
        change.muted === true ? 'het geluid dempen' : change.muted === false ? 'het geluid weer aanzetten' : '',
      ].filter(Boolean)
      return parts.length ? `${parts.join(' en ').replace(/^./, (c) => c.toUpperCase())}.` : 'Het huidige volume bekijken.'
    },
    validate: (input, ctx) => {
      if (!ctx.pc) return NO_PC
      const change = parseVolume(input)
      return typeof change === 'string' ? change : null
    },
    run: async (input, ctx) => {
      const now = await ctx.pc!.volume(parseVolume(input) as { percent?: number; muted?: boolean })
      return `Volume ${now.percent}%${now.muted ? ', gedempt' : ''}.`
    },
  },

  pc_list_windows: {
    label: 'Vensters bekijken',
    readOnly: true,
    available: withWindows,
    describe: () => 'De titels van je open vensters bekijken.',
    validate: (_input, ctx) => (!ctx.pc ? NO_PC : !ctx.pc.windows ? 'Vensters regelen kan voorlopig alleen op Windows.' : null),
    run: async (_input, ctx) => {
      const list = await ctx.pc!.listWindows()
      return list.length ? JSON.stringify(list.map((w) => w.title)) : 'Er zijn geen open vensters.'
    },
  },

  pc_window: {
    label: 'Venster regelen',
    readOnly: false,
    available: withWindows,
    describe: (input) => {
      const action = PC_WINDOW_ACTIONS[str(input.action) as PcWindowAction] ?? 'regelen'
      const extra = input.action === 'close' ? ' Het programma vraagt zelf of je wilt bewaren.' : ''
      return `Het venster "${str(input.title) ?? ''}" ${action}.${extra}`
    },
    validate: (input, ctx) =>
      !ctx.pc
        ? NO_PC
        : !ctx.pc.windows
          ? 'Vensters regelen kan voorlopig alleen op Windows.'
          : typeof input.title !== 'string' || !input.title.trim()
            ? 'title is verplicht.'
            : typeof input.action !== 'string' || !(input.action in PC_WINDOW_ACTIONS)
              ? `action moet een van ${Object.keys(PC_WINDOW_ACTIONS).join(', ')} zijn.`
              : null,
    run: async (input, ctx) => {
      const pick = pickWindow(await ctx.pc!.listWindows(), str(input.title)!)
      if (!('window' in pick)) {
        return pick.options.length
          ? `Er is niets gebeurd: meerdere vensters passen (${pick.options.map((w) => w.title).join(' | ')}). Vraag welk de gebruiker bedoelt.`
          : 'Geen open venster met die titel. Er is niets gebeurd.'
      }
      const action = str(input.action) as PcWindowAction
      await ctx.pc!.window(pick.window.id, action)
      return `Venster "${pick.window.title}": ${PC_WINDOW_ACTIONS[action]}.`
    },
  },
}
