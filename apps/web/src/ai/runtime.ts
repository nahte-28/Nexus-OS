import type { ThemeId } from '@nexus/core'
import { defaultEngine } from '../connect/ConnectContext'
import { proposeTaskPlan, saveTaskPlan } from '../life/autoPlan'
import { lifeStore } from '../life/store'
import { apiBase } from '../platform/desktop'
import { jarvis } from '../platform/jarvis'
import { pc } from '../platform/pc'
import { openableApps } from '../apps/registry'
import { openApp } from '../shell/openApp'
import { readStorage } from '../state/storage'
import type { AppId } from '@nexus/core'
import { remindersStore } from '../reminders/store'
import { notesStore } from '../state/notesStore'
import { loadSupabase } from '../sync/config'
import { aiContextStore, approvalLog } from './context'
import { chooseTransport } from './local'
import { activeMemories, memoryNote, memoryProblem } from '@nexus/core'
import { aiMemoryStore, forgetMemory, rememberMemory } from './memory'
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
    nexusApps: { list: openableApps, open: (id) => openApp(id as AppId) },
    jarvis: jarvis.available ? { folder: () => readStorage('nexus.jarvis')?.trim() || null, start: jarvis.start } : undefined,
    memory: {
      list: () => activeMemories(aiMemoryStore.getSnapshot()),
      problem: (text) => memoryProblem(aiMemoryStore.getSnapshot(), text),
      remember: (text) => rememberMemory(text),
      forget: (id) => forgetMemory(id),
    },
    planTask: async (task) => {
      const plan = proposeTaskPlan(task)
      await saveTaskPlan(task.title, plan)
      return plan
    },
  }),
  { context: aiContextStore.getSnapshot, log: (entry) => approvalLog.add(entry), memory: () => memoryNote(aiMemoryStore.getSnapshot()) },
)

aiContextStore.subscribe(() => assistant.contextChanged())
