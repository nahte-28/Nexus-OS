import type { ThemeId } from '@nexus/core'
import { defaultEngine } from '../connect/ConnectContext'
import { proposeTaskPlan, saveTaskPlan } from '../life/autoPlan'
import { lifeStore } from '../life/store'
import { financeStore } from '../finance/store'
import { gradesStore } from '../grades/store'
import { habitsStore } from '../habits/store'
import { focusStore } from '../study/timer'
import { apiBase } from '../platform/desktop'
import { jarvis } from '../platform/jarvis'
import { pc } from '../platform/pc'
import { profilesStore } from '../profiles/store'
import { linkedEvents } from '@nexus/core'
import { personalityStore } from './personality'
import { aiMemory } from './memory'
import { openableApps } from '../apps/registry'
import { openApp } from '../shell/openApp'
import { readStorage } from '../state/storage'
import type { AppId } from '@nexus/core'
import { remindersStore } from '../reminders/store'
import { notesStore } from '../state/notesStore'
import { loadSupabase } from '../sync/config'
import { aiContextStore, approvalLog } from './context'
import { chooseTransport } from './local'
import { AssistantSession, httpTransport } from './session'

let applyTheme: (theme: ThemeId) => void = () => {}

/** The theme lives in React context; the open Assistant window hands its setter over. */
export function bindTheme(setTheme: (theme: ThemeId) => void): void {
  applyTheme = setTheme
}

/** One conversation for the whole app, so closing the window does not lose it. */
// Each question goes to the NEXUS server (Claude), or to Ollama on this computer when the person
// chose "alleen lokaal" in NEXUS AI › Wat NEXUS AI mag zien.
export const assistant = new AssistantSession(
  chooseTransport(httpTransport(apiBase, async () => (await (await loadSupabase())?.auth.getSession())?.data.session?.access_token ?? null)),
  () => ({
    notes: notesStore,
    reminders: remindersStore,
    life: lifeStore,
    connect: defaultEngine,
    setTheme: (theme) => applyTheme(theme),
    now: Date.now,
    pc,
    calendar: () => {
      const state = profilesStore.getSnapshot().state
      return { calendarEvents: state.calendarEvents, googleEvents: linkedEvents(state), timetable: state.lessons }
    },
    personality: personalityStore.getSnapshot,
    memory: aiMemory,
    nexusApps: { list: openableApps, open: (id) => openApp(id as AppId) },
    data: {
      grades: async () => gradesStore.getSnapshot(),
      habits: async () => habitsStore.getSnapshot(),
      focus: async () => focusStore.getSnapshot().log,
      finance: async () => financeStore.getSnapshot(),
    },
    jarvis: jarvis.available ? { folder: () => readStorage('nexus.jarvis')?.trim() || null, start: jarvis.start } : undefined,
    planTask: async (task) => {
      const plan = proposeTaskPlan(task)
      await saveTaskPlan(task.title, plan)
      return plan
    },
  }),
  { context: aiContextStore.getSnapshot, log: (entry) => approvalLog.add(entry) },
)

aiContextStore.subscribe(() => assistant.contextChanged())
