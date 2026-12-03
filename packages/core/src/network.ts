// Netwerkcheck: pure logic for the speed test, wifi channel crowding and the devices on the
// home network. The desktop app scans (src-tauri/src/network.rs); the web app measures speed.

/** A wifi network the computer can see. */
export interface WifiAround {
  ssid: string
  /** 0-100 */
  signal: number
  channel: number
  /** '2.4', '5' or '6' (GHz) */
  band: string
  connected: boolean
}

/** A device the computer saw on the home network. */
export interface LanDevice {
  ip: string
  /** Lower case, colon separated; empty for this computer. */
  mac: string
  me: boolean
  router: boolean
}

export interface NetworkScan {
  wifi: WifiAround[]
  /** Why the wifi list is empty (e.g. Windows wants Locatie on), or null. */
  wifi_error: string | null
  devices: LanDevice[]
  own_ip: string | null
  router: string | null
}

// ---------------------------------------------------------------- speed

/** Megabits per second for a number of bytes in a number of milliseconds. */
export function mbps(bytes: number, ms: number): number {
  if (ms <= 0 || bytes <= 0) return 0
  return (bytes * 8) / (ms / 1000) / 1e6
}

export function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export interface SpeedResult {
  /** When it was measured (ms since 1970). */
  at: number
  down: number
  up: number
  /** Round trip in ms. */
  ping: number
}

/** "48 Mbit/s", "3,2 Mbit/s" */
export function formatMbps(value: number): string {
  const rounded = value >= 10 ? Math.round(value) : Math.round(value * 10) / 10
  return `${rounded.toLocaleString('nl-BE')} Mbit/s`
}

/** What a speed is good for, in words. */
export function speedVerdict(r: Pick<SpeedResult, 'down' | 'up' | 'ping'>): string[] {
  const lines: string[] = []
  if (r.down < 5) lines.push('Traag: genoeg voor surfen en mail, video kan haperen.')
  else if (r.down < 25) lines.push('Genoeg voor HD-video en videobellen.')
  else if (r.down < 100) lines.push('Genoeg voor 4K-video, gamen en downloads.')
  else lines.push('Snel: ruim genoeg voor alles tegelijk.')
  if (r.up < 3) lines.push('Uploaden is traag: videobellen en back-ups naar de cloud gaan moeizaam.')
  if (r.ping > 100) lines.push('Hoge vertraging: gamen en videobellen kunnen haperen.')
  return lines
}

const MAX_RESULTS = 10

/** Previous speed tests, newest first, from device storage. */
export function parseSpeedResults(raw: unknown): SpeedResult[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((r): r is SpeedResult => !!r && typeof r === 'object' && ['at', 'down', 'up', 'ping'].every((k) => Number.isFinite((r as Record<string, unknown>)[k])))
    .slice(0, MAX_RESULTS)
}

export function addSpeedResult(list: SpeedResult[], result: SpeedResult): SpeedResult[] {
  return [result, ...list].slice(0, MAX_RESULTS)
}

// ---------------------------------------------------------------- wifi channels

/** On 2.4 GHz a network spreads over about 4 channels each side: only 1, 6 and 11 don't touch. */
export const CLEAN_CHANNELS = [1, 6, 11] as const

function overlaps(a: number, b: number): boolean {
  return Math.abs(a - b) < 5
}

/** How crowded a 2.4 GHz channel is: the signal (0-1) of every other network that overlaps it. */
export function channelLoad(networks: WifiAround[], channel: number, ownSsid: string | null): number {
  return networks
    .filter((n) => n.band === '2.4' && n.ssid !== ownSsid && overlaps(n.channel, channel))
    .reduce((sum, n) => sum + n.signal / 100, 0)
}

export interface ChannelAdvice {
  /** The network this computer uses, or null when it isn't on wifi. */
  own: WifiAround | null
  /** Other networks on (or overlapping) the same channel. */
  neighbours: number
  /** A better channel for the router, or null when the current one is fine. */
  better: number | null
  text: string
}

/** Looks at the channel of your own network and suggests a calmer one. */
export function channelAdvice(networks: WifiAround[]): ChannelAdvice {
  const own = networks.filter((n) => n.connected).sort((a, b) => b.signal - a.signal)[0] ?? null
  if (!own) return { own: null, neighbours: 0, better: null, text: 'Deze computer is niet met wifi verbonden.' }
  const others = networks.filter((n) => n.ssid !== own.ssid && n.band === own.band)
  if (own.band !== '2.4') {
    const same = others.filter((n) => n.channel === own.channel).length
    return {
      own,
      neighbours: same,
      better: null,
      text:
        same === 0
          ? `Je zit op ${own.band} GHz, kanaal ${own.channel}, zonder buren op hetzelfde kanaal.`
          : `Je zit op ${own.band} GHz, kanaal ${own.channel}. ${same === 1 ? 'Eén ander netwerk zit' : `${same} andere netwerken zitten`} op hetzelfde kanaal; op ${own.band} GHz stoort dat minder dan op 2,4 GHz.`,
    }
  }
  const neighbours = others.filter((n) => overlaps(n.channel, own.channel)).length
  const current = channelLoad(networks, own.channel, own.ssid)
  const best = CLEAN_CHANNELS.map((c) => ({ c, load: channelLoad(networks, c, own.ssid) })).sort((a, b) => a.load - b.load)[0]
  const clearlyBetter = best.c !== own.channel && current - best.load >= 0.5
  const crowd = neighbours === 0 ? 'zonder buren die storen' : neighbours === 1 ? 'met één buurnetwerk dat overlapt' : `met ${neighbours} buurnetwerken die overlappen`
  const offGrid = !(CLEAN_CHANNELS as readonly number[]).includes(own.channel)
  let text = `Je zit op 2,4 GHz, kanaal ${own.channel}, ${crowd}.`
  if (clearlyBetter) text += ` Kanaal ${best.c} is rustiger: zet je router daarop (in de instellingen van je router, meestal onder Wifi of Draadloos).`
  else if (offGrid) text += ' Alleen kanalen 1, 6 en 11 overlappen niet; kies er een van in je router.'
  else text += ' Dat is een goed kanaal.'
  return { own, neighbours, better: clearlyBetter ? best.c : null, text }
}

/** Networks per 2.4 GHz channel 1-13, for the little bar chart. */
export function channelCounts(networks: WifiAround[]): { channel: number; count: number }[] {
  return Array.from({ length: 13 }, (_, i) => ({ channel: i + 1, count: networks.filter((n) => n.band === '2.4' && n.channel === i + 1).length }))
}

// ---------------------------------------------------------------- devices

/** What NEXUS remembers about devices on this network, on this device only. */
export interface KnownDevice {
  /** A name you gave it, or ''. */
  name: string
  firstSeen: number
}

export type KnownDevices = Record<string, KnownDevice>

export function parseKnownDevices(raw: unknown): KnownDevices {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: KnownDevices = {}
  for (const [mac, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/.test(mac) || !v || typeof v !== 'object') continue
    const d = v as Record<string, unknown>
    out[mac] = { name: typeof d.name === 'string' ? d.name.slice(0, 60) : '', firstSeen: Number.isFinite(d.firstSeen) ? (d.firstSeen as number) : 0 }
  }
  return out
}

export interface DeviceRow extends LanDevice {
  name: string
  /** Not seen in an earlier check. */
  isNew: boolean
}

/**
 * Marks the devices of a scan as new or known. The very first check marks nothing as new: there
 * is nothing to compare with yet.
 */
export function markDevices(devices: LanDevice[], known: KnownDevices): DeviceRow[] {
  const first = Object.keys(known).length === 0
  const rows = devices.map((d) => ({ ...d, name: known[d.mac]?.name ?? '', isNew: !first && !d.me && !!d.mac && !known[d.mac] }))
  const order = (d: DeviceRow) => (d.me ? 0 : d.router ? 1 : d.isNew ? 2 : 3)
  return rows.sort((a, b) => order(a) - order(b) || ipValue(a.ip) - ipValue(b.ip))
}

/** Adds the devices of a scan to what NEXUS remembers. */
export function rememberDevices(known: KnownDevices, devices: LanDevice[], now: number): KnownDevices {
  const next = { ...known }
  for (const d of devices) if (d.mac && !next[d.mac]) next[d.mac] = { name: '', firstSeen: now }
  return next
}

export function nameDevice(known: KnownDevices, mac: string, name: string, now: number): KnownDevices {
  return { ...known, [mac]: { firstSeen: known[mac]?.firstSeen ?? now, name: name.trim().slice(0, 60) } }
}

function ipValue(ip: string): number {
  return ip.split('.').reduce((n, part) => n * 256 + (Number(part) || 0), 0)
}

/** How a device shows in the list. */
export function deviceLabel(d: DeviceRow): string {
  if (d.me) return 'Deze computer'
  if (d.name) return d.name
  if (d.router) return 'Router'
  return 'Onbekend toestel'
}
