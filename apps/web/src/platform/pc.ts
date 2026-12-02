/**
 * Pc bedienen (apps/desktop/src-tauri/src/pc.rs): what NEXUS AI may do on the computer, always
 * after the person allowed it. Only in the desktop app; on Linux, programs come from the same
 * list as the Linux apps in Start.
 */
import type { PcApp, PcWindow, PcWindowAction } from '@nexus/core'
import { isDesktopApp, isLinuxApp } from './desktop'

export interface PcFileHit {
  path: string
  name: string
  folder: boolean
  size: number
  modified: number
}

export interface PcFileSearch {
  hits: PcFileHit[]
  complete: boolean
  roots: string[]
}

export interface PcVolume {
  percent: number
  muted: boolean
}

/** What the assistant's pc actions use; a fake in tests. */
export interface PcApi {
  /** False on Linux: there are no window actions yet. */
  windows: boolean
  apps(): Promise<PcApp[]>
  openApp(id: string): Promise<void>
  searchFiles(query: string, folder?: string): Promise<PcFileSearch>
  openFile(path: string): Promise<string>
  volume(change: { percent?: number; muted?: boolean }): Promise<PcVolume>
  listWindows(): Promise<PcWindow[]>
  window(id: string, action: PcWindowAction): Promise<void>
}

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(command, args)
}

/** The computer this NEXUS runs on, or null in the browser. */
export const pc: PcApi | null = isDesktopApp
  ? {
      windows: !isLinuxApp,
      apps: async () =>
        isLinuxApp
          ? (await invoke<Array<{ id: string; name: string }>>('linux_apps')).map(({ id, name }) => ({ id, name }))
          : invoke<PcApp[]>('pc_apps'),
      openApp: (id) => (isLinuxApp ? invoke<void>('linux_app_open', { id }) : invoke<void>('pc_app_open', { id })),
      searchFiles: (query, folder) => invoke<PcFileSearch>('pc_search_files', { query, folder: folder ?? null }),
      openFile: (path) => invoke<string>('pc_open_file', { path }),
      volume: ({ percent, muted }) => invoke<PcVolume>('pc_volume', { percent: percent ?? null, muted: muted ?? null }),
      listWindows: () => invoke<PcWindow[]>('pc_windows'),
      window: (id, action) => invoke<void>('pc_window', { id, action }),
    }
  : null
