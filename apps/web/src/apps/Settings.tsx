import { useEffect, useState } from 'react'
import { NOTCH_SIZES, SEASONS, THEMES, parseSeasonChoice } from '@nexus/core'
import { BackupSection } from '../backup/BackupSection'
import { ModuleSettings } from '../features/ModuleSettings'
import { SpotifySettings } from '../spotify/SpotifySettings'
import { DiscordSettings } from '../gaming/DiscordSettings'
import { startTour } from '../onboarding/Tour'
import { setDeveloperMode, useDeveloperMode } from '../devtools/log'
import { setFlowStudioEnabled, useFlowStudioEnabled } from '../flows/store'
import { desktopAppName, desktopOsName, isAutostartEnabled, isDesktopApp, setAutostart } from '../platform/desktop'
import { micaAvailable, micaWanted, setMica } from '../platform/mica'
import { OVERLAY_KEY, OVERLAY_PLACES, overlayAvailable, overlayPlace, overlayWanted, parseOverlayPlace, setOverlay, setOverlayPlace } from '../platform/overlay'
import { checkForUpdate, installUpdate, useUpdate } from '../platform/update'
import { FxSettings } from '../ui/FxSettings'
import { useTheme } from '../theme/ThemeContext'
import { setCircuitMotion, useCircuitMotion } from '../desktop/circuitSetting'
import { setNotchSize, useNotchSize } from '../desktop/notchSetting'
import { setSeasonChoice, useSeason, useSeasonChoice } from '../desktop/seasonSetting'
import { setTaskbarAutoHide, useTaskbarAutoHide } from '../desktop/taskbarSetting'

export function Settings() {
  const { theme, setTheme } = useTheme()
  return (
    <div className="space-y-4 p-4">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-nx-muted">Thema</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {THEMES.map((t) => (
            <label
              key={t.id}
              className={`flex cursor-pointer flex-col rounded-lg border p-3 ${
                theme === t.id ? 'border-nx-accent bg-nx-surface-2' : 'border-nx-border'
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                <input
                  type="radio"
                  name="theme"
                  value={t.id}
                  checked={theme === t.id}
                  onChange={() => setTheme(t.id)}
                  className="accent-[var(--nx-accent)]"
                />
                {t.label}
              </span>
              <span className="mt-1 text-sm text-nx-muted">{t.description}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-sm text-nx-muted">Je keuze wordt bewaard en geldt direct, zonder dat open vensters sluiten.</p>
      <CircuitSettings />
      <NotchSettings />
      <TaskbarSettings />
      <SeasonSettings />
      <FxSettings />
      {isDesktopApp && <WindowsSettings />}
      <fieldset className="space-y-2 border-t border-nx-border pt-4 text-sm">
        <legend className="mb-2 text-sm font-semibold text-nx-muted">Rondleiding</legend>
        <p className="text-nx-muted">De eerste stappen opnieuw: aanmelden, meldingen, gsm en horloge, lesrooster.</p>
        <button type="button" onClick={startTour} className="rounded-lg border border-nx-border px-3 py-1.5 hover:bg-nx-surface-2">
          Rondleiding starten
        </button>
      </fieldset>
      <SpotifySettings />
      <DiscordSettings />
      <BackupSection />
      <BetaSettings />
      <ModuleSettings />
      <DeveloperSettings />
    </div>
  )
}

function SeasonSettings() {
  const choice = useSeasonChoice()
  const now = useSeason()
  return (
    <div className="space-y-1">
      <label className="flex flex-wrap items-center gap-2 text-sm">
        Feestthema
        <select
          value={choice}
          onChange={(e) => setSeasonChoice(parseSeasonChoice(e.target.value))}
          className="rounded-md border border-nx-border bg-nx-surface px-2 py-1.5 outline-none"
        >
          <option value="auto">Automatisch (volgt de kalender)</option>
          <option value="off">Uit</option>
          {SEASONS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label} (altijd aan)
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-nx-muted">
        Zachte vormpjes op het bureaublad (sneeuw, hartjes, eitjes, confetti) en een passend accent in plaats van het accent van je profiel.
        {choice === 'auto' ? (now ? ` Nu aan: ${now.label}.` : ' Nu is er geen feest.') : ''} Met &quot;beweging beperken&quot; in je systeem staan ze stil. Op dit toestel.
      </p>
      {(choice === 'christmas' || now?.id === 'christmas') && (
        <p className="text-sm text-nx-muted">
          Speel in de sneeuw: veeg met de muis door de laag onderaan om te scheppen en raak vallende vlokken aan. Houd Alt ingedrukt en klik voor een sneeuwpop, of sleep en laat los om een sneeuwbal te gooien.
        </p>
      )}
      <details className="text-sm text-nx-muted">
        <summary className="cursor-pointer">Wanneer is welk feest aan?</summary>
        <ul className="mt-1 space-y-0.5">
          {SEASONS.map((s) => (
            <li key={s.id}>
              {s.label}: {s.period}
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}

function TaskbarSettings() {
  const autoHide = useTaskbarAutoHide()
  return (
    <div className="space-y-1">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" role="switch" checked={autoHide} onChange={(e) => setTaskbarAutoHide(e.target.checked)} className="nx-switch" />
        Taakbalk automatisch verbergen
      </label>
      <p className="text-sm text-nx-muted">
        De NEXUS-taakbalk schuift weg en komt terug als je met de muis onderaan het scherm komt. Handig naast een eigen taakbalk of dock. Op dit toestel.
      </p>
    </div>
  )
}

function NotchSettings() {
  const size = useNotchSize()
  return (
    <fieldset className="space-y-2 text-sm">
      <legend className="mb-2 text-sm font-semibold text-nx-muted">NEXUS-notch</legend>
      <p className="text-nx-muted">
        De pil bovenaan het bureaublad die bijhoudt wat er speelt: meldingen, NEXUS AI, je focusronde en je volgende les of afspraak. Op dit toestel.
      </p>
      <div className="grid gap-2 @md:grid-cols-2 @3xl:grid-cols-4">
        {NOTCH_SIZES.map((n) => (
          <label key={n.id} className="flex cursor-pointer flex-col rounded-lg border border-nx-border p-3 has-[:checked]:border-nx-accent has-[:checked]:bg-nx-surface-2">
            <span className="flex items-center gap-2 font-medium">
              <input type="radio" name="notch" checked={size === n.id} onChange={() => setNotchSize(n.id)} />
              {n.label}
            </span>
            <span className="mt-1 text-nx-muted">{n.description}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function CircuitSettings() {
  const moving = useCircuitMotion()
  return (
    <div className="space-y-1">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" role="switch" checked={moving} onChange={(e) => setCircuitMotion(e.target.checked)} className="nx-switch" />
        Bewegende printplaat op het bureaublad
      </label>
      <p className="text-sm text-nx-muted">
        Af en toe loopt er een lichtje over de koperen sporen. Uit betekent stilstaande sporen. Op dit toestel; met &quot;beweging beperken&quot; in je systeem
        staat het altijd stil.
      </p>
    </div>
  )
}

function WindowsSettings() {
  const [autostart, setAutostartState] = useState<boolean | null>(null)
  useEffect(() => {
    void isAutostartEnabled().then(setAutostartState)
  }, [])
  return (
    <fieldset className="space-y-2 border-t border-nx-border pt-4">
      <legend className="mb-2 text-sm font-semibold text-nx-muted">{desktopOsName}</legend>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          role="switch"
          disabled={autostart === null}
          checked={autostart ?? false}
          onChange={(e) => {
            const next = e.target.checked
            void setAutostart(next).then(() => setAutostartState(next))
          }}
          className="nx-switch"
        />
        Starten met {desktopOsName} (in het systeemvak)
      </label>
      <p className="text-sm text-nx-muted">
        Sluit je het venster, dan blijft NEXUS in het systeemvak draaien zodat meldingen binnenkomen. Afsluiten doe je via
        het NEXUS-icoon in het systeemvak.
      </p>
      {overlayAvailable && <OverlaySetting />}
      {micaAvailable && <MicaSetting />}
      <UpdateSettings />
    </fieldset>
  )
}

/** The small window on top of other windows. Also follows its own cross, which switches it off. */
function OverlaySetting() {
  const [on, setOn] = useState(overlayWanted)
  const [place, setPlace] = useState(overlayPlace)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => e.key === OVERLAY_KEY && setOn(overlayWanted())
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  return (
    <>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          role="switch"
          checked={on}
          onChange={(e) => {
            const next = e.target.checked
            setOn(next)
            void setOverlay(next).then((shown) => setOn(shown))
          }}
          className="nx-switch"
        />
        Overlay op het scherm
      </label>
      <p className="text-sm text-nx-muted">
        Een klein venster dat boven je andere programma&apos;s blijft en je actieve profiel toont, bijvoorbeeld tijdens een shift.
        Klik erop om NEXUS te openen; met het kruisje verberg je het weer.
      </p>
      <label className="flex items-center gap-2 text-sm">
        Plek
        <select
          value={place}
          onChange={(e) => {
            const next = parseOverlayPlace(e.target.value)
            setPlace(next)
            setOverlayPlace(next)
          }}
          className="rounded-md border border-nx-border bg-nx-surface px-2 py-1.5 outline-none"
        >
          {OVERLAY_PLACES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
    </>
  )
}

/** Windows 11 glass behind the window. Windows 10 has none: then the switch goes back off. */
function MicaSetting() {
  const [on, setOn] = useState(micaWanted)
  const [failed, setFailed] = useState(false)
  return (
    <>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          role="switch"
          checked={on}
          onChange={(e) => {
            const next = e.target.checked
            setOn(next)
            setFailed(false)
            void setMica(next).then((now) => {
              setOn(now)
              setFailed(next && !now)
            })
          }}
          className="nx-switch"
        />
        Windows-glas (Mica)
      </label>
      <p className="text-sm text-nx-muted">
        Laat het bureaublad en de taakbalk doorschijnen, zodat de kleur van je Windows-achtergrond meekleurt. Dit werkt alleen op Windows 11.
      </p>
      {failed && (
        <p role="status" className="text-sm">
          Dit lukte niet. Windows-glas vraagt Windows 11; als je dat hebt, staat de oorzaak in het logboek. Het staat weer uit.
        </p>
      )}
    </>
  )
}

function UpdateSettings() {
  const update = useUpdate()
  return (
    <div className="flex flex-wrap items-center gap-2 pt-2 text-sm">
      <span className="flex-1">
        {update.status === 'idle' && `Updates voor de ${desktopAppName}`}
        {update.status === 'checking' && 'Zoeken naar updates…'}
        {update.status === 'current' && 'Je hebt de nieuwste versie.'}
        {update.status === 'available' && `Versie ${update.update.version} is beschikbaar.`}
        {update.status === 'installing' && `Versie ${update.update.version} wordt geïnstalleerd; NEXUS start zo opnieuw.`}
        {update.status === 'error' && <span className="text-nx-danger">Updates zoeken lukte niet: {update.error}</span>}
      </span>
      {update.status === 'available' ? (
        <button type="button" onClick={() => void installUpdate()} className="rounded-lg bg-nx-accent px-3 py-1.5 font-medium text-nx-accent-text">
          Nu bijwerken
        </button>
      ) : (
        <button
          type="button"
          disabled={update.status === 'checking' || update.status === 'installing'}
          onClick={() => void checkForUpdate()}
          className="rounded-lg border border-nx-border px-3 py-1.5 hover:bg-nx-surface-2 disabled:opacity-60"
        >
          Zoeken naar updates
        </button>
      )}
    </div>
  )
}

function BetaSettings() {
  const flows = useFlowStudioEnabled()
  return (
    <fieldset className="space-y-2 border-t border-nx-border pt-4">
      <legend className="mb-2 text-sm font-semibold text-nx-muted">Beta</legend>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" role="switch" checked={flows} onChange={(e) => setFlowStudioEnabled(e.target.checked)} className="nx-switch" />
        Flow Studio: automatiseringen met een trigger, voorwaarden en acties. Uit betekent ook dat geen enkele flow loopt.
      </label>
    </fieldset>
  )
}

function DeveloperSettings() {
  const developer = useDeveloperMode()
  return (
    <fieldset className="space-y-2 border-t border-nx-border pt-4">
      <legend className="mb-2 text-sm font-semibold text-nx-muted">Ontwikkelaar</legend>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          role="switch"
          checked={developer}
          onChange={(e) => setDeveloperMode(e.target.checked)}
          className="nx-switch"
        />
        Ontwikkelaarsmodus: toont de app Ontwikkelaar met logboek, systeeminfo en AI-verbruik
      </label>
    </fieldset>
  )
}
