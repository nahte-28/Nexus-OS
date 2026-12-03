import { describe, expect, it } from 'vitest'
import {
  addSpeedResult,
  channelAdvice,
  channelCounts,
  channelLoad,
  deviceLabel,
  formatMbps,
  markDevices,
  mbps,
  median,
  nameDevice,
  parseKnownDevices,
  parseSpeedResults,
  rememberDevices,
  speedVerdict,
  type LanDevice,
  type WifiAround,
} from './network'

const net = (ssid: string, channel: number, signal = 60, connected = false, band = channel <= 14 ? '2.4' : '5'): WifiAround => ({ ssid, channel, signal, connected, band })

describe('speed', () => {
  it('turns bytes and time into Mbit/s', () => {
    expect(mbps(12_500_000, 1000)).toBe(100)
    expect(mbps(0, 1000)).toBe(0)
    expect(mbps(100, 0)).toBe(0)
  })

  it('takes the median', () => {
    expect(median([30, 10, 20])).toBe(20)
    expect(median([10, 20, 30, 40])).toBe(25)
    expect(median([])).toBe(0)
  })

  it('formats like nl-BE', () => {
    expect(formatMbps(48.4)).toBe('48 Mbit/s')
    expect(formatMbps(3.24)).toBe('3,2 Mbit/s')
  })

  it('says what a speed is good for', () => {
    expect(speedVerdict({ down: 3, up: 1, ping: 150 })).toEqual([
      'Traag: genoeg voor surfen en mail, video kan haperen.',
      'Uploaden is traag: videobellen en back-ups naar de cloud gaan moeizaam.',
      'Hoge vertraging: gamen en videobellen kunnen haperen.',
    ])
    expect(speedVerdict({ down: 300, up: 50, ping: 12 })).toEqual(['Snel: ruim genoeg voor alles tegelijk.'])
  })

  it('keeps the last ten results and drops broken ones', () => {
    const r = { at: 1, down: 10, up: 2, ping: 20 }
    expect(parseSpeedResults([r, { at: 'x' }, null])).toEqual([r])
    expect(parseSpeedResults('nope')).toEqual([])
    let list = parseSpeedResults([])
    for (let i = 0; i < 12; i++) list = addSpeedResult(list, { ...r, at: i })
    expect(list).toHaveLength(10)
    expect(list[0].at).toBe(11)
  })
})

describe('wifi channels', () => {
  it('counts overlapping 2.4 GHz neighbours, not your own network or 5 GHz', () => {
    const list = [net('thuis', 6, 90, true), net('buur1', 4, 50), net('buur2', 11, 100), net('buur5', 6, 80, false, '5')]
    expect(channelLoad(list, 6, 'thuis')).toBeCloseTo(0.5)
    expect(channelLoad(list, 1, 'thuis')).toBeCloseTo(0.5)
  })

  it('suggests a calmer clean channel when yours is crowded', () => {
    const list = [net('thuis', 6, 90, true), net('a', 6, 90), net('b', 7, 80), net('c', 5, 70), net('d', 11, 20)]
    const advice = channelAdvice(list)
    expect(advice.own?.ssid).toBe('thuis')
    expect(advice.neighbours).toBe(3)
    expect(advice.better).toBe(1)
    expect(advice.text).toContain('Kanaal 1 is rustiger')
  })

  it('says a calm channel is fine', () => {
    const advice = channelAdvice([net('thuis', 1, 90, true), net('a', 11, 40)])
    expect(advice.better).toBeNull()
    expect(advice.text).toBe('Je zit op 2,4 GHz, kanaal 1, zonder buren die storen. Dat is een goed kanaal.')
  })

  it('points to 1, 6 or 11 when you sit in between', () => {
    expect(channelAdvice([net('thuis', 3, 90, true)]).text).toContain('Alleen kanalen 1, 6 en 11')
  })

  it('handles 5 GHz and no wifi', () => {
    expect(channelAdvice([net('thuis', 36, 90, true), net('a', 36, 40)]).text).toContain('Eén ander netwerk zit op hetzelfde kanaal')
    expect(channelAdvice([net('a', 1)]).own).toBeNull()
  })

  it('counts networks per channel', () => {
    const counts = channelCounts([net('a', 1), net('b', 1), net('c', 13), net('d', 36)])
    expect(counts).toHaveLength(13)
    expect(counts[0]).toEqual({ channel: 1, count: 2 })
    expect(counts[12]).toEqual({ channel: 13, count: 1 })
  })
})

describe('devices', () => {
  const dev = (ip: string, mac: string, extra: Partial<LanDevice> = {}): LanDevice => ({ ip, mac, me: false, router: false, ...extra })
  const scan = [dev('192.168.1.40', 'aa:aa:aa:aa:aa:40'), dev('192.168.1.1', 'aa:aa:aa:aa:aa:01', { router: true }), dev('192.168.1.23', '', { me: true }), dev('192.168.1.9', 'aa:aa:aa:aa:aa:09')]

  it('marks nothing as new on the first check, then only unseen devices', () => {
    expect(markDevices(scan, {}).some((d) => d.isNew)).toBe(false)
    let known = rememberDevices({}, scan.slice(0, 2), 5)
    const rows = markDevices(scan, known)
    expect(rows.map((d) => d.ip)).toEqual(['192.168.1.23', '192.168.1.1', '192.168.1.9', '192.168.1.40'])
    expect(rows.find((d) => d.ip === '192.168.1.9')?.isNew).toBe(true)
    known = rememberDevices(known, scan, 6)
    expect(markDevices(scan, known).some((d) => d.isNew)).toBe(false)
    expect(known['aa:aa:aa:aa:aa:40'].firstSeen).toBe(5)
  })

  it('names devices and reads stored names safely', () => {
    const known = nameDevice({}, 'aa:aa:aa:aa:aa:40', '  Tv van mama ', 7)
    expect(known['aa:aa:aa:aa:aa:40']).toEqual({ name: 'Tv van mama', firstSeen: 7 })
    expect(parseKnownDevices({ ...known, 'not-a-mac': { name: 'x' }, 'bb:bb:bb:bb:bb:bb': 3 })).toEqual(known)
    expect(parseKnownDevices([])).toEqual({})
    const rows = markDevices(scan, known)
    expect(rows.map(deviceLabel)).toEqual(['Deze computer', 'Router', 'Onbekend toestel', 'Tv van mama'])
  })
})
