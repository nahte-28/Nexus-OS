import { useSyncExternalStore } from 'react'
import { christmasActive, parseChristmasMode, type ChristmasMode } from '@nexus/core'
import { readStorage, writeStorage } from '../state/storage'

/** The Christmas theme (snow and a red accent): automatic in the season unless you choose otherwise. Per device. */
const KEY = 'nexus.christmas'
let mode: ChristmasMode = parseChristmasMode(readStorage(KEY))
const listeners = new Set<() => void>()

export function setChristmasMode(next: ChristmasMode): void {
  mode = next
  writeStorage(KEY, next)
  listeners.forEach((l) => l())
}

export function useChristmasMode(): ChristmasMode {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => mode,
  )
}

/** Whether the Christmas theme is on right now. */
export function useChristmas(): boolean {
  return christmasActive(useChristmasMode(), new Date())
}
