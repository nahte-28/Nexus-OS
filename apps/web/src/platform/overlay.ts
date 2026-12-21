/**
 * The overlay of the Windows app (apps/desktop/src-tauri/src/overlay.rs): a small window that stays
 * on top of other windows and shows the active profile. Whether it is wanted is saved on this
 * device; the overlay window and Instellingen both read it, so they stay in step.
 */
import { logEvent } from '../devtools/log'
import { readStorage, writeStorage } from '../state/storage'
import { isDesktopApp, isLinuxApp } from './desktop'

export const OVERLAY_KEY = 'nexus.overlay'
export const OVERLAY_PLACE_KEY = 'nexus.overlay.place'

/** Where the overlay sits on the screen (the work area, so never behind the taskbar). */
export const OVERLAY_PLACES = [
  { id: 'bottom-right', label: 'Rechtsonder' },
  { id: 'bottom-left', label: 'Linksonder' },
  { id: 'top-left', label: 'Linksboven' },
  { id: 'top-center', label: 'Boven in het midden' },
] as const
export type OverlayPlace = (typeof OVERLAY_PLACES)[number]['id']

/** Tolerant of old or broken data: anything unknown is the default, bottom right. */
export function parseOverlayPlace(raw: unknown): OverlayPlace {
  return OVERLAY_PLACES.find((p) => p.id === raw)?.id ?? 'bottom-right'
}
export const overlayPlace = (): OverlayPlace => parseOverlayPlace(readStorage(OVERLAY_PLACE_KEY))

/** Saves the place; a visible overlay moves there right away. */
export function setOverlayPlace(place: OverlayPlace): void {
  writeStorage(OVERLAY_PLACE_KEY, place)
  if (overlayAvailable && overlayWanted()) void setOverlay(true)
}

/** Only the Windows app: on Linux the window manager decides what stays on top. */
export const overlayAvailable = isDesktopApp && !isLinuxApp

export function overlayWanted(): boolean {
  return readStorage(OVERLAY_KEY) === '1'
}

/** Switches the overlay on or off and remembers it. Resolves to whether it is visible now. */
export async function setOverlay(on: boolean): Promise<boolean> {
  if (!overlayAvailable) return false
  writeStorage(OVERLAY_KEY, on ? '1' : '0')
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    return await invoke<boolean>('overlay_set', { visible: on, place: overlayPlace() })
  } catch (err) {
    logEvent('system', `Overlay wisselen mislukt: ${String(err)}`, true)
    writeStorage(OVERLAY_KEY, '0')
    return false
  }
}

/** At start of the app: brings the overlay back when it was on last time. */
export function restoreOverlay(): void {
  if (overlayAvailable && overlayWanted()) void setOverlay(true)
}

/** The overlay window asks for the NEXUS window. */
export async function openMainFromOverlay(): Promise<void> {
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('overlay_open_main')
  } catch (err) {
    logEvent('system', `NEXUS openen mislukt: ${String(err)}`, true)
  }
}
