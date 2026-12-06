import { useSyncExternalStore } from 'react'
import { notables, type Notable, type NotableInput } from '@nexus/core'
import type { ConnectEngine } from '../connect/engine'
import { logEvent } from '../devtools/log'
import { isAppOn, isFeatureOn, useAppSwitches } from '../features/store'
import { financeStore } from '../finance/store'
import { gradesStore } from '../grades/store'
import { habitsStore } from '../habits/store'
import { defaultDeadlineEffects, type DeadlineEffects } from '../life/alerts'
import { readStorage, writeStorage } from '../state/storage'
import { focusStore } from '../study/timer'

/** Per device: also notify each new finding right away (off by default). */
const PUSH_KEY = 'nexus.notable.push'
/** Ids already notified on this device, so each finding goes out once. */
const SENT_KEY = 'nexus.notable.sent'
const MAX_SENT = 200
const CHECK_MS = 60 * 60_000
/** Notifications only between these hours. */
const QUIET_UNTIL = 7
const QUIET_FROM = 22

/** What Opvallend reads, leaving out apps that are switched off. */
export function notableInput(now = Date.now()): NotableInput {
  return {
    now,
    grades: isAppOn('grades') ? gradesStore.getSnapshot() : undefined,
    habits: isAppOn('habits') ? habitsStore.getSnapshot() : undefined,
    focus: isAppOn('study') ? focusStore.getSnapshot().log : undefined,
    finance: isAppOn('finance') ? financeStore.getSnapshot() : undefined,
  }
}

export const currentNotables = (now = Date.now()): Notable[] => notables(notableInput(now))

const listeners = new Set<() => void>()
const pushOn = () => readStorage(PUSH_KEY) === '1'

function sent(): string[] {
  try {
    const list = JSON.parse(readStorage(SENT_KEY) ?? '[]') as unknown
    return Array.isArray(list) ? list.filter((r): r is string => typeof r === 'string') : []
  } catch {
    return []
  }
}

const remember = (ids: string[]) => writeStorage(SENT_KEY, JSON.stringify([...new Set([...sent(), ...ids])].slice(-MAX_SENT)))

/**
 * Switches "meteen melden" on this device. What is notable at that moment counts as already seen,
 * so switching on does not send a burst of old findings.
 */
export function setNotablePush(on: boolean, now = Date.now()): void {
  if (on) remember(currentNotables(now).map((n) => n.id))
  writeStorage(PUSH_KEY, on ? '1' : '0')
  for (const l of listeners) l()
}

export function useNotablePush(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    pushOn,
  )
}

/** The findings, kept up to date with the stores they read. */
export function useNotables(now: number): Notable[] {
  useSyncExternalStore(gradesStore.subscribe, gradesStore.getSnapshot)
  useSyncExternalStore(habitsStore.subscribe, habitsStore.getSnapshot)
  useSyncExternalStore(focusStore.subscribe, focusStore.getSnapshot)
  useSyncExternalStore(financeStore.subscribe, financeStore.getSnapshot)
  useAppSwitches()
  return currentNotables(now)
}

/** Notifies the findings this device has not notified yet, on this device and the phone. */
export async function fireNotables(effects: DeadlineEffects, now = Date.now()): Promise<number> {
  if (!pushOn() || !isFeatureOn('briefing')) return 0
  // Not at night: the windows move at midnight, and nobody needs "zakt weg" at 00:30.
  const hour = new Date(now).getHours()
  if (hour < QUIET_UNTIL || hour >= QUIET_FROM) return 0
  const done = new Set(sent())
  const fresh = currentNotables(now).filter((n) => !done.has(n.id))
  if (fresh.length === 0) return 0
  remember(fresh.map((n) => n.id))
  for (const n of fresh) {
    const ref = `notable:${n.id}`
    await effects.local(n.title, n.detail, ref).catch(() => {})
    try {
      await effects.phones(n.title, n.detail, ref)
    } catch (err) {
      logEvent('reminders', `Opvallend naar gsm versturen mislukt: ${err instanceof Error ? err.message : err}`, true)
    }
  }
  return fresh.length
}

/** Checks every hour while NEXUS runs; one tab does it. */
export function startNotableAlerts(connect: Pick<ConnectEngine, 'notifyPhones'>): () => void {
  let stopped = false
  let timer: ReturnType<typeof setInterval> | undefined
  let release: (() => void) | undefined
  const effects = defaultDeadlineEffects(connect)
  const run = () => {
    const tick = () => void fireNotables(effects)
    tick()
    timer = setInterval(tick, CHECK_MS)
  }
  if (typeof navigator !== 'undefined' && navigator.locks) {
    void navigator.locks.request('nexus-notable', () => {
      if (stopped) return
      run()
      return new Promise<void>((resolve) => (release = resolve))
    })
  } else {
    run()
  }
  return () => {
    stopped = true
    clearInterval(timer)
    release?.()
  }
}
