import { useSyncExternalStore } from "react";
import { readStorage, writeStorage } from "../state/storage";

/** The height of the taskbar in pixels. */
export const TASKBAR_HEIGHT = 48;

/** Hide the taskbar until the pointer reaches the bottom of the screen. Per device, off by default. */
const KEY = "nexus.taskbar.autohide";
let autoHide = readStorage(KEY) === "on";
const listeners = new Set<() => void>();

export function setTaskbarAutoHide(on: boolean): void {
  autoHide = on;
  writeStorage(KEY, on ? "on" : "off");
  listeners.forEach((l) => l());
}

export function useTaskbarAutoHide(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => autoHide,
  );
}

/** The height the taskbar takes from the desktop: nothing while it hides itself. */
export const taskbarReserve = (): number => (autoHide ? 0 : TASKBAR_HEIGHT);

/** [taskbarReserve], and the component renders again when the setting changes. */
export function useTaskbarReserve(): number {
  return useTaskbarAutoHide() ? 0 : TASKBAR_HEIGHT;
}
