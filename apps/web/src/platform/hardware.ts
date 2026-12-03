/** The memory and graphics cards of this computer (apps/desktop/src-tauri/src/hardware.rs). */
import type { HardwareInfo } from '@nexus/core'
import { isDesktopApp } from './desktop'

export const hardware = {
  available: isDesktopApp,
  async info(): Promise<HardwareInfo> {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke<HardwareInfo>('hardware_info')
  },
}
