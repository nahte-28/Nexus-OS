import { useSyncExternalStore } from 'react'
import { parseNotchSize, type NotchSize } from '@nexus/core'
import { readStorage, writeStorage } from '../state/storage'

/** The NEXUS-notch at the top of the desktop: standard, minimal or off. Per device. */
const KEY = 'nexus.notch'
let size: NotchSize = parseNotchSize(readStorage(KEY))
const listeners = new Set<() => void>()

export function setNotchSize(next: NotchSize): void {
  size = next
  writeStorage(KEY, next)
  listeners.forEach((l) => l())
}

export function useNotchSize(): NotchSize {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => size,
  )
}
