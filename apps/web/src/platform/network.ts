/**
 * Netwerkcheck in the Windows- and Linux-app (apps/desktop/src-tauri/src/network.rs): the wifi
 * networks around and the devices on the home network. The browser can't see these.
 */
import type { NetworkScan } from '@nexus/core'

export async function scanNetwork(sweep: boolean): Promise<NetworkScan> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<NetworkScan>('network_scan', { sweep })
}
