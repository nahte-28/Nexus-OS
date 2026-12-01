/**
 * JARVIS next to NEXUS (apps/desktop/src-tauri/src/jarvis.rs): the desktop app starts the person's
 * own JARVIS install and sees whether it runs. Only in the desktop app; the browser cannot start
 * programs.
 */
import { isDesktopApp } from './desktop'

export interface JarvisState {
  /** Whether the folder holds JARVIS; null when no folder was given. */
  valid: boolean | null
  problem: string | null
  running: boolean
}

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(command, args)
}

export const jarvis = {
  available: isDesktopApp,
  state: (folder: string) => invoke<JarvisState>('jarvis_state', { folder }),
  start: (folder: string) => invoke<void>('jarvis_start', { folder }),
}
