import { useSyncExternalStore } from 'react'
import { activeSeason, parseSeasonChoice, type Season, type SeasonChoice } from '@nexus/core'
import { readStorage, writeStorage } from '../state/storage'

/** Seasonal themes: automatic per feast, off, or one feast all the time. Per device. */
const KEY = 'nexus.season'
/** The key of the Christmas theme, before there were more feasts. */
const OLD_KEY = 'nexus.christmas'

function read(): SeasonChoice {
  const stored = readStorage(KEY)
  if (stored !== null) return parseSeasonChoice(stored)
  const old = readStorage(OLD_KEY)
  return old === 'off' ? 'off' : old === 'on' ? 'christmas' : 'auto'
}

let choice: SeasonChoice = read()
const listeners = new Set<() => void>()

export function setSeasonChoice(next: SeasonChoice): void {
  choice = next
  writeStorage(KEY, next)
  listeners.forEach((l) => l())
}

export function useSeasonChoice(): SeasonChoice {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => choice,
  )
}

/** The season that is on right now, or null. */
export function useSeason(): Season | null {
  return activeSeason(useSeasonChoice(), new Date())
}
