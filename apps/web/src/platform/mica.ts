/**
 * Windows 11 glass (Mica) behind the NEXUS window (apps/desktop/src-tauri/src/mica.rs). Whether it
 * is wanted is saved on this device. When it is on, <html data-mica="true"> makes the desktop and
 * the taskbar see-through (index.css), so the Windows glass shows through them. Mica needs Windows
 * 11; Tauri does not report a failure on Windows 10, so the version is checked here first.
 */
import { logEvent } from '../devtools/log'
import { readStorage, writeStorage } from '../state/storage'
import { isDesktopApp, isLinuxApp } from './desktop'

export const MICA_KEY = 'nexus.mica'

/** Only the Windows app. Whether it is Windows 11 is checked when switching on (isWindows11). */
export const micaAvailable = isDesktopApp && !isLinuxApp

export const micaWanted = (): boolean => readStorage(MICA_KEY) === '1'

interface UaData {
  getHighEntropyValues(hints: string[]): Promise<{ platformVersion?: string }>
}

/** Windows 11 reports platform version 13 or higher; when it cannot be read, it counts as not 11. */
export async function isWindows11(): Promise<boolean> {
  const uaData = (navigator as Navigator & { userAgentData?: UaData }).userAgentData
  if (!uaData) return false
  try {
    const { platformVersion } = await uaData.getHighEntropyValues(['platformVersion'])
    return Number.parseInt(platformVersion ?? '0', 10) >= 13
  } catch {
    return false
  }
}

const mark = (on: boolean) => {
  if (on) document.documentElement.dataset.mica = 'true'
  else delete document.documentElement.dataset.mica
}

/** Switches Mica on or off and remembers it. Resolves to whether it is on now. */
export async function setMica(on: boolean): Promise<boolean> {
  if (!micaAvailable) return false
  if (on && !(await isWindows11())) {
    logEvent('system', 'Windows-glas vraagt Windows 11; dit toestel is dat niet of het kon niet worden gelezen.', true)
    writeStorage(MICA_KEY, '0')
    mark(false)
    return false
  }
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    const now = await invoke<boolean>('mica_set', { on })
    writeStorage(MICA_KEY, now ? '1' : '0')
    mark(now)
    return now
  } catch (err) {
    logEvent('system', `Windows-glas wisselen mislukt: ${String(err)}`, true)
    writeStorage(MICA_KEY, '0')
    mark(false)
    return false
  }
}

/** At start of the app: puts the glass back when it was on last time. */
export function restoreMica(): void {
  if (micaAvailable && micaWanted()) void setMica(true)
}
