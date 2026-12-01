import { useCallback, useEffect, useState } from 'react'
import { jarvis, type JarvisState } from '../platform/jarvis'
import { desktopAppName, openWebApp } from '../platform/desktop'
import { readStorage, writeStorage } from '../state/storage'

const KEY = 'nexus.jarvis'
const card = 'rounded-lg border border-nx-border bg-nx-surface-2 p-3'
const button = 'rounded-md border border-nx-border px-3 py-1.5 text-sm hover:bg-nx-surface disabled:opacity-50'
const primary = 'rounded-md bg-nx-accent px-3 py-1.5 text-sm font-medium text-nx-accent-text disabled:opacity-50'
const input = 'min-w-0 flex-1 rounded-md border border-nx-border bg-nx-surface px-2 py-1.5 outline-none'
const REPO = 'https://github.com/ankitjha67/JARVIS'

/**
 * JARVIS next to NEXUS: choose the folder of your own JARVIS install once, then start it from here.
 * JARVIS opens its own window; NEXUS only starts it and sees whether it runs.
 */
export function Jarvis() {
  const [folder, setFolder] = useState(() => readStorage(KEY) ?? '')
  const [state, setState] = useState<JarvisState | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const check = useCallback(async (path: string) => {
    if (!jarvis.available) return
    try {
      setState(await jarvis.state(path))
    } catch (err) {
      setMessage(String(err))
    }
  }, [])

  // While the window is open, see every few seconds whether JARVIS runs (it may take a while to start).
  useEffect(() => {
    void check(folder)
    const timer = setInterval(() => void check(folder), 4000)
    return () => clearInterval(timer)
  }, [check, folder])

  const save = (value: string) => {
    setFolder(value)
    writeStorage(KEY, value.trim())
    setMessage(null)
  }

  const start = async () => {
    setBusy(true)
    setMessage(null)
    try {
      await jarvis.start(folder)
      setMessage('JARVIS start. Zijn eigen venster verschijnt zo, de eerste keer kan dat even duren.')
      await check(folder)
    } catch (err) {
      setMessage(String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="h-full space-y-3 overflow-y-auto p-4">
      <header>
        <h2 className="text-lg font-semibold">JARVIS</h2>
        <p className="text-sm text-nx-muted">
          JARVIS is een persoonlijke assistent die op je pc draait en hem kan bedienen. NEXUS start hem voor je; JARVIS opent zijn eigen venster.
        </p>
      </header>

      {!jarvis.available ? (
        <section className={card}>
          <p className="text-sm">
            JARVIS starten kan alleen in de {desktopAppName} van NEXUS: een website mag geen programma's op je pc starten. Open NEXUS in de {desktopAppName} en
            kom hier terug.
          </p>
        </section>
      ) : (
        <section className={`${card} space-y-2`} aria-labelledby="jarvis-folder">
          <h3 id="jarvis-folder" className="font-medium">
            Map van JARVIS
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={input}
              aria-label="Map van JARVIS"
              placeholder="C:\Users\jij\JARVIS"
              value={folder}
              spellCheck={false}
              onChange={(e) => save(e.target.value)}
            />
          </div>
          {state?.valid === false && <p className="text-xs text-nx-danger">{state.problem}</p>}
          {state?.valid === true && <p className="text-xs text-nx-success">JARVIS gevonden in deze map.</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={primary} disabled={busy || state?.valid !== true || state.running} onClick={() => void start()}>
              {state?.running ? 'JARVIS draait' : busy ? 'Bezig…' : 'JARVIS starten'}
            </button>
            <span role="status" className="text-sm text-nx-muted">
              {state === null ? 'Even kijken…' : state.running ? 'JARVIS draait op deze pc.' : 'JARVIS draait niet.'}
            </span>
          </div>
          {message && <p className="text-sm">{message}</p>}
          <p className="text-xs text-nx-muted">Met Ctrl+Alt+Backspace stop je alles wat JARVIS aan het doen is.</p>
        </section>
      )}

      <section className={`${card} space-y-2 text-sm`} aria-labelledby="jarvis-install">
        <h3 id="jarvis-install" className="font-medium">
          Nog niet geïnstalleerd?
        </h3>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Installeer Git, Node.js en uv (zie de uitleg van JARVIS).</li>
          <li>
            In PowerShell: <code className="rounded bg-nx-surface px-1">git clone {REPO}.git</code>, dan in die map{' '}
            <code className="rounded bg-nx-surface px-1">uv sync</code> en <code className="rounded bg-nx-surface px-1">npm --prefix ui install</code> en{' '}
            <code className="rounded bg-nx-surface px-1">npm --prefix ui run build</code>.
          </li>
          <li>Vul hierboven die map in en kies JARVIS starten. De eerste keer opent de wizard van JARVIS.</li>
        </ol>
        <button type="button" className={button} onClick={() => void openWebApp(REPO)}>
          JARVIS op GitHub
        </button>
      </section>

      <section className={`${card} space-y-1 text-sm`} aria-labelledby="jarvis-link">
        <h3 id="jarvis-link" className="font-medium">
          JARVIS laten werken met NEXUS
        </h3>
        <p>
          In JARVIS: Settings › Capabilities › Connected tool servers. Naam <code className="rounded bg-nx-surface px-1">nexus</code>, URL{' '}
          <code className="rounded bg-nx-surface px-1">https://nexus-os-lime.vercel.app/api/mcp</code>, dan inloggen en Toestaan. JARVIS leest dan je agenda,
          deadlines en notities, en vraagt je akkoord voor hij iets toevoegt.
        </p>
      </section>
    </div>
  )
}
