import { useSyncExternalStore } from 'react'
import { ISLAND_MS, enqueueNotice, type IslandNotice } from '@nexus/core'

/**
 * Meldingseiland: notifications that arrive while NEXUS is open on screen also unfold for a moment
 * from a pill in the taskbar (desktop/NotificationIsland.tsx). The system notification still shows
 * as before; this is only the in-app echo, so nothing is missed when the island is not on screen.
 */
type IslandState = { current: IslandNotice | null; queue: IslandNotice[] }

let state: IslandState = { current: null, queue: [] }
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | null = null
let held = false

function set(next: IslandState) {
  state = next
  for (const l of listeners) l()
}

function schedule() {
  if (timer) clearTimeout(timer)
  timer = state.current && !held ? setTimeout(dismissNotice, ISLAND_MS) : null
}

/** Shows a notice in the island, or queues it behind the one that is open. */
export function announce(notice: IslandNotice): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  if (!state.current || state.current.tag === notice.tag) {
    set({ ...state, current: notice })
    schedule()
  } else {
    set({ ...state, queue: enqueueNotice(state.queue, notice) })
  }
}

/** Closes the open notice; the next one in the queue unfolds. */
export function dismissNotice(): void {
  const [next = null, ...rest] = state.queue
  set({ current: next, queue: rest })
  schedule()
}

/** While the pointer or focus is on the island it stays open. */
export function holdNotice(on: boolean): void {
  held = on
  schedule()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useIsland(): IslandNotice | null {
  return useSyncExternalStore(subscribe, () => state.current)
}

/** For tests: back to an empty island. */
export function resetIsland(): void {
  if (timer) clearTimeout(timer)
  timer = null
  held = false
  set({ current: null, queue: [] })
}
