import { useCallback, useEffect, useRef, useState } from 'react'
import {
  addSpeedResult,
  channelAdvice,
  channelCounts,
  deviceLabel,
  formatMbps,
  markDevices,
  nameDevice,
  parseKnownDevices,
  parseSpeedResults,
  rememberDevices,
  speedVerdict,
  type DeviceRow,
  type KnownDevices,
  type NetworkScan,
  type SpeedResult,
} from '@nexus/core'
import { isDesktopApp } from '../platform/desktop'
import { scanNetwork } from '../platform/network'
import { runSpeedTest, type SpeedProgress } from '../network/speedTest'
import { readStorage, writeStorage } from '../state/storage'
import { Tabs } from '../ui/Tabs'

const SPEED_KEY = 'nexus.network.speed'
const DEVICES_KEY = 'nexus.network.devices'

const TABS = ['Snelheid', 'Wifi', 'Toestellen'] as const
type Tab = (typeof TABS)[number]

const button = 'rounded-md border border-nx-border px-3 py-1.5 hover:bg-nx-surface-2 disabled:opacity-50'
const primary = 'rounded-md bg-nx-accent px-3 py-1.5 font-medium text-nx-accent-text disabled:opacity-50'
const card = 'rounded-lg border border-nx-border bg-nx-surface-2 p-3'

function readJson(key: string): unknown {
  try {
    return JSON.parse(readStorage(key) ?? 'null')
  } catch {
    return null
  }
}

const PHASE_LABEL: Record<SpeedProgress['phase'], string> = { ping: 'Vertraging meten…', down: 'Download meten…', up: 'Upload meten…' }

function SpeedPanel() {
  const [results, setResults] = useState<SpeedResult[]>(() => parseSpeedResults(readJson(SPEED_KEY)))
  const [progress, setProgress] = useState<SpeedProgress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const running = useRef<AbortController | null>(null)
  useEffect(() => () => running.current?.abort(), [])

  const start = () => {
    if (!navigator.onLine) return setError('Je bent offline. Maak eerst verbinding met internet.')
    setError(null)
    const controller = new AbortController()
    running.current = controller
    runSpeedTest(setProgress, controller.signal).then(
      (r) => {
        const next = addSpeedResult(results, r)
        setResults(next)
        writeStorage(SPEED_KEY, JSON.stringify(next))
        setProgress(null)
      },
      () => {
        if (!controller.signal.aborted) setError('De test lukte niet. Controleer je verbinding en probeer opnieuw.')
        setProgress(null)
      },
    )
  }
  const stop = () => {
    running.current?.abort()
    setProgress(null)
  }

  const last = results[0]
  return (
    <div className="flex flex-col gap-3">
      <div className={`${card} flex flex-wrap items-center justify-between gap-3`}>
        <p role="status" aria-live="polite" className="min-w-0">
          {progress ? `${PHASE_LABEL[progress.phase]}${progress.value ? ` ${formatMbps(progress.value)}` : ''}` : last ? 'Laatste test hieronder.' : 'Meet hoe snel je internet nu is.'}
        </p>
        {progress ? (
          <button type="button" className={button} onClick={stop}>
            Stoppen
          </button>
        ) : (
          <button type="button" className={primary} onClick={start}>
            {last ? 'Opnieuw testen' : 'Test starten'}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-nx-danger">
          {error}
        </p>
      )}
      {last && !progress && (
        <>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              ['Download', formatMbps(last.down)],
              ['Upload', formatMbps(last.up)],
              ['Vertraging', `${Math.round(last.ping)} ms`],
            ].map(([label, value]) => (
              <div key={label} className={card}>
                <dt className="text-xs text-nx-muted">{label}</dt>
                <dd className="text-lg font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {speedVerdict(last).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      )}
      {results.length > 1 && (
        <section aria-label="Vorige tests" className="flex flex-col gap-1">
          <p className="text-xs text-nx-muted">Vorige tests (op dit toestel)</p>
          <ul className="flex flex-col gap-0.5">
            {results.slice(1, 6).map((r) => (
              <li key={r.at} className="flex justify-between gap-3 rounded-md px-2 py-1 tabular-nums hover:bg-nx-surface-2">
                <span className="text-nx-muted">{new Date(r.at).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                <span>
                  ↓ {formatMbps(r.down)} · ↑ {formatMbps(r.up)} · {Math.round(r.ping)} ms
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-xs text-nx-muted">De test praat met de testservers van Cloudflare (speed.cloudflare.com). Er gaat niets over jou mee.</p>
    </div>
  )
}

function OnlyInApp({ what }: { what: string }) {
  return (
    <p className={`${card} text-nx-muted`}>
      {what} zie je in de Windows- of Linux-app van NEXUS: een browser mag je netwerk niet bekijken. De snelheidstest werkt wel overal.
    </p>
  )
}

function WifiPanel({ scan, busy, onRefresh }: { scan: NetworkScan | null; busy: boolean; onRefresh: () => void }) {
  if (!isDesktopApp) return <OnlyInApp what="Wifikanalen" />
  const advice = scan ? channelAdvice(scan.wifi) : null
  const counts = scan ? channelCounts(scan.wifi) : []
  const most = Math.max(1, ...counts.map((c) => c.count))
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p role="status" aria-live="polite">
          {busy ? 'Even kijken…' : scan ? `${scan.wifi.length} wifinetwerken in de buurt` : ''}
        </p>
        <button type="button" className={button} disabled={busy} onClick={onRefresh}>
          Opnieuw kijken
        </button>
      </div>
      {scan?.wifi_error && <p className={`${card} text-nx-muted`}>{scan.wifi_error}</p>}
      {advice && scan && scan.wifi.length > 0 && <p className={card}>{advice.text}</p>}
      {scan && counts.some((c) => c.count > 0) && (
        <section aria-label="Netwerken per kanaal op 2,4 GHz" className={card}>
          <p className="mb-2 text-xs text-nx-muted">Netwerken per kanaal op 2,4 GHz (alleen 1, 6 en 11 overlappen niet)</p>
          <ol className="flex h-24 items-end gap-1">
            {counts.map((c) => (
              <li key={c.channel} className="flex flex-1 flex-col items-center gap-1" aria-label={`Kanaal ${c.channel}: ${c.count}`}>
                <span
                  className={`w-full rounded-sm ${advice?.own?.band === '2.4' && advice.own.channel === c.channel ? 'bg-nx-accent' : 'bg-nx-border'}`}
                  style={{ height: `${(c.count / most) * 64 + 2}px` }}
                />
                <span className={`text-2xs ${[1, 6, 11].includes(c.channel) ? 'font-semibold' : 'text-nx-muted'}`}>{c.channel}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {scan && scan.wifi.length > 0 && (
        <ul aria-label="Wifinetwerken" className="flex flex-col gap-0.5">
          {[...scan.wifi]
            .sort((a, b) => Number(b.connected) - Number(a.connected) || b.signal - a.signal)
            .map((n) => (
              <li key={`${n.ssid}-${n.band}`} className="flex items-center justify-between gap-3 rounded-md px-2 py-1 hover:bg-nx-surface-2">
                <span className="min-w-0 truncate">
                  {n.ssid}
                  {n.connected && <span className="ml-2 text-xs text-nx-success">verbonden</span>}
                </span>
                <span className="shrink-0 text-xs text-nx-muted">
                  {n.band.replace('.', ',')} GHz · kanaal {n.channel} · {n.signal}%
                </span>
              </li>
            ))}
        </ul>
      )}
    </div>
  )
}

function DevicesPanel({ scan, rows, busy, onSearch, onName }: { scan: NetworkScan | null; rows: DeviceRow[]; busy: boolean; onSearch: () => void; onName: (mac: string, name: string) => void }) {
  const [naming, setNaming] = useState<string | null>(null)
  const [name, setName] = useState('')
  if (!isDesktopApp) return <OnlyInApp what="De toestellen op je netwerk" />
  const save = (mac: string) => {
    onName(mac, name)
    setNaming(null)
  }
  const fresh = rows.filter((d) => d.isNew).length
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p role="status" aria-live="polite">
          {busy ? 'Toestellen zoeken…' : scan ? `${rows.length} toestellen gevonden${fresh ? `, ${fresh} nieuw` : ''}` : ''}
        </p>
        <button type="button" className={primary} disabled={busy} onClick={onSearch}>
          Zoeken
        </button>
      </div>
      <p className="text-xs text-nx-muted">Geef je eigen toestellen een naam. Dan valt een toestel dat je niet kent meteen op. Uitgeschakelde of slapende toestellen zie je soms pas bij een tweede zoekbeurt.</p>
      {rows.length > 0 && (
        <ul aria-label="Toestellen op je netwerk" className="flex flex-col gap-0.5">
          {rows.map((d) => (
            <li key={d.ip} className="flex flex-wrap items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-nx-surface-2">
              {naming === d.mac ? (
                <form
                  className="flex flex-1 items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    save(d.mac)
                  }}
                >
                  <input
                    autoFocus
                    aria-label={`Naam voor ${d.ip}`}
                    value={name}
                    maxLength={60}
                    onChange={(e) => setName(e.target.value)}
                    className="min-w-0 flex-1 rounded-md border border-nx-border bg-nx-surface px-2 py-1.5 outline-none"
                  />
                  <button type="submit" className={primary}>
                    Bewaren
                  </button>
                  <button type="button" className={button} onClick={() => setNaming(null)}>
                    Annuleren
                  </button>
                </form>
              ) : (
                <>
                  <span className="min-w-0">
                    <span className="font-medium">{deviceLabel(d)}</span>
                    {d.isNew && <span className="ml-2 text-xs text-nx-warning">nieuw</span>}
                    <span className="block text-xs text-nx-muted">
                      {d.ip}
                      {d.mac && ` · ${d.mac}`}
                    </span>
                  </span>
                  {!d.me && d.mac && (
                    <button
                      type="button"
                      className={button}
                      onClick={() => {
                        setNaming(d.mac)
                        setName(d.name)
                      }}
                    >
                      {d.name ? 'Andere naam' : 'Naam geven'}
                    </button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Netwerkcheck: how fast your internet is (everywhere), and in the Windows- and Linux-app which
 * wifi channels are crowded and which devices are on your network. Only looks, changes nothing.
 */
export function Network() {
  const [tab, setTab] = useState<Tab>('Snelheid')
  const [scan, setScan] = useState<NetworkScan | null>(null)
  const [rows, setRows] = useState<DeviceRow[]>([])
  const known = useRef<KnownDevices>(parseKnownDevices(readJson(DEVICES_KEY)))
  const keep = (next: KnownDevices) => {
    known.current = next
    writeStorage(DEVICES_KEY, JSON.stringify(next))
  }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const live = useRef(true)
  useEffect(
    () => () => {
      live.current = false
    },
    [],
  )
  const run = useCallback((sweep: boolean) => {
    setBusy(true)
    setError(null)
    scanNetwork(sweep).then(
      (s) => {
        if (!live.current) return
        // Mark against what was known before this scan, then remember its devices.
        setRows(markDevices(s.devices, known.current))
        keep(rememberDevices(known.current, s.devices, Date.now()))
        setScan(s)
        setBusy(false)
      },
      (e) => live.current && (setError(String(e)), setBusy(false)),
    )
  }, [])
  // The first time you open Wifi or Toestellen, look once (with a sweep, so quiet devices show up).
  useEffect(() => {
    if (isDesktopApp && tab !== 'Snelheid' && !scan && !busy && !error) run(true)
  }, [tab, scan, busy, error, run])

  return (
    <div className="flex h-full flex-col text-sm">
      <Tabs tabs={TABS} value={tab} onChange={setTab} label="Netwerkcheck" />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-4">
        <div role="tabpanel" aria-label={tab} className="flex flex-col gap-3">
          {error && tab !== 'Snelheid' && (
            <p role="alert" className="text-nx-danger">
              {error}
            </p>
          )}
          {tab === 'Snelheid' && <SpeedPanel />}
          {tab === 'Wifi' && <WifiPanel scan={scan} busy={busy} onRefresh={() => run(false)} />}
          {tab === 'Toestellen' && (
            <DevicesPanel
              scan={scan}
              rows={rows}
              busy={busy}
              onSearch={() => run(true)}
              onName={(mac, name) => {
                keep(nameDevice(known.current, mac, name, Date.now()))
                setRows((list) => list.map((d) => (d.mac === mac ? { ...d, name: known.current[mac].name } : d)))
              }}
            />
          )}
        </div>
        {isDesktopApp && tab !== 'Snelheid' && <p className="text-xs text-nx-muted">NEXUS kijkt alleen: aan je computer en je router verandert niets. Je routerwachtwoord typ je altijd zelf, op de pagina van je router.</p>}
      </div>
    </div>
  )
}
