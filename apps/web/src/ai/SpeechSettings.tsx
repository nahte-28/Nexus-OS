import { heardLine } from '@nexus/core'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { isDesktopApp, desktopAppName } from '../platform/desktop'
import { localAiStore } from './local'
import { speak, speechStore, usableEngine, whisper } from './speech'
import { WAKE_MODEL_MB, wakeStore } from './wake'

const small = 'rounded-md border border-nx-border px-2 py-1 text-xs hover:bg-nx-surface-2 disabled:opacity-50'

/** Spraak: how NEXUS AI listens (Whisper here or the browser) and whether it reads answers aloud. */
export function SpeechSettings() {
  const settings = useSyncExternalStore(speechStore.subscribe, speechStore.getSnapshot)
  const localOnly = useSyncExternalStore(localAiStore.subscribe, localAiStore.getSnapshot).on
  const [model, setModel] = useState<boolean | null>(null)
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { engine, why } = usableEngine(settings, localOnly)
  const wake = useSyncExternalStore(wakeStore.subscribe, wakeStore.getSnapshot)

  useEffect(() => {
    if (!isDesktopApp) return
    void whisper
      .status()
      .then((s) => setModel(s.model))
      .catch(() => setModel(false))
  }, [])

  const download = async () => {
    setError(null)
    setProgress('Starten…')
    try {
      await whisper.download((done, total) => setProgress(total ? `${Math.round((done / total) * 100)} %` : `${Math.round(done / 1e6)} MB`))
      setModel(true)
    } catch (err) {
      setError(String(err))
    } finally {
      setProgress(null)
    }
  }

  return (
    <section className="space-y-2" aria-labelledby="ai-speech-title">
      <h3 id="ai-speech-title" className="font-medium">
        Spraak
      </h3>
      <fieldset className="space-y-1.5">
        <legend className="text-xs text-nx-muted">Hoe NEXUS AI naar je luistert</legend>
        <label className="flex items-start gap-2">
          <input type="radio" name="speech-engine" checked={settings.engine === 'whisper'} onChange={() => speechStore.set({ engine: 'whisper' })} className="mt-1 accent-[var(--nx-accent)]" />
          <span>
            <span className="font-medium">Whisper op deze pc</span>
            <span className="block text-xs text-nx-muted">
              Je stem blijft op je computer. Werkt in de {desktopAppName}; eenmalig een model van 142 MB downloaden.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input type="radio" name="speech-engine" checked={settings.engine === 'browser'} onChange={() => speechStore.set({ engine: 'browser' })} className="mt-1 accent-[var(--nx-accent)]" />
          <span>
            <span className="font-medium">Spraak van de browser</span>
            <span className="block text-xs text-nx-muted">Vlot, maar Chrome stuurt je stem naar Google. Staat uit bij Alleen lokaal.</span>
          </span>
        </label>
      </fieldset>

      {isDesktopApp && settings.engine === 'whisper' && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {model ? (
            <span className="text-nx-success">Spraakmodel staat klaar.</span>
          ) : (
            <>
              <button type="button" className={small} disabled={progress !== null || model === null} onClick={() => void download()}>
                {progress ? `Downloaden… ${progress}` : 'Spraakmodel downloaden'}
              </button>
              <span className="text-nx-muted">Nodig voor je de eerste keer praat.</span>
            </>
          )}
        </div>
      )}
      {error && <p className="text-xs text-nx-danger">{error}</p>}
      {!engine && why && <p className="text-xs text-nx-muted">{why}</p>}

      <label className="flex items-start gap-2">
        <input type="checkbox" role="switch" checked={settings.readAloud} onChange={(e) => speechStore.set({ readAloud: e.target.checked })} className="nx-switch mt-0.5" />
        <span>
          <span className="font-medium">Antwoorden voorlezen</span>
          <span className="block text-xs text-nx-muted">Met de stemmen van je computer; niets gaat online.</span>
        </span>
      </label>
      {settings.readAloud && (
        <button type="button" className={small} onClick={() => speak('Hallo, ik ben NEXUS AI. Zo klink ik.')}>
          Stem testen
        </button>
      )}

      <label className="flex items-start gap-2">
        <input type="checkbox" role="switch" checked={wake.enabled} disabled={!engine} onChange={(e) => wakeStore.setEnabled(e.target.checked)} className="nx-switch mt-0.5" />
        <span>
          <span className="font-medium">"Hey NEXUS" zeggen</span>
          <span className="block text-xs text-nx-muted">
            Zeg "Hey NEXUS" en NEXUS AI luistert. Werkt alleen zolang NEXUS open en zichtbaar is (op je gsm: scherm aan, NEXUS vooraan). Een klein spraakmodel op dit
            toestel luistert alleen naar die twee woorden; er gaat geen geluid weg. Eenmalig {WAKE_MODEL_MB} MB downloaden, en het kost wat batterij.
          </span>
        </span>
      </label>
      {wake.enabled && wake.status === 'loading' && <p className="text-xs text-nx-muted">"Hey NEXUS" start op. De eerste keer duurt dat even (downloaden).</p>}
      {wake.enabled && wake.status === 'listening' && <p className="text-xs text-nx-success">Luistert naar "Hey NEXUS".</p>}
      {wake.enabled && wake.lastHeard && (
        <p className="text-xs text-nx-muted" aria-live="polite">
          Laatst gehoord: {heardLine(wake.lastHeard)}. Voor "Hey NEXUS" moet nexus minstens 85 % halen.
        </p>
      )}
      {wake.enabled && wake.status === 'error' && <p className="text-xs text-nx-danger">{wake.error}</p>}
    </section>
  )
}
