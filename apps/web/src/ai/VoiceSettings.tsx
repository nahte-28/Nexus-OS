import { NEXUS_VOICES } from '@nexus/core'
import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { localAiStore } from './local'
import { speak, speechStore, voiceProblemStore } from './speech'
import { removeVoiceKey, saveVoiceKey, useVoiceKey } from './voiceKey'

const small = 'rounded-md border border-nx-border px-2 py-1 text-xs hover:bg-nx-surface-2 disabled:opacity-50'
const field = 'min-w-0 flex-1 rounded-md border border-nx-border bg-nx-surface px-2 py-1.5 font-mono outline-none'
const primary = 'rounded-lg bg-nx-accent px-3 py-1.5 text-sm font-medium text-nx-accent-text disabled:opacity-60'

/** Spraak › Stem: the voice that reads answers aloud, the computer's own or one of the NEXUS voices (ElevenLabs). */
export function VoiceSettings() {
  const settings = useSyncExternalStore(speechStore.subscribe, speechStore.getSnapshot)
  const localOnly = useSyncExternalStore(localAiStore.subscribe, localAiStore.getSnapshot).on
  const problem = useSyncExternalStore(voiceProblemStore.subscribe, voiceProblemStore.getSnapshot)
  const key = useVoiceKey()
  const [draft, setDraft] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await saveVoiceKey(draft)
      setDraft('')
      setShow(false)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <fieldset className="space-y-1.5">
        <legend className="text-xs text-nx-muted">Stem</legend>
        <label className="flex items-start gap-2">
          <input type="radio" name="speech-voice" checked={settings.voice === null} onChange={() => speechStore.set({ voice: null })} className="mt-1 accent-[var(--nx-accent)]" />
          <span>
            <span className="font-medium">Stem van je computer</span>
            <span className="block text-xs text-nx-muted">Niets gaat online.</span>
          </span>
        </label>
        {[false, true].map((free) => (
          <div key={String(free)} className="space-y-1.5">
            <p className="pt-1 text-xs text-nx-muted">
              {free ? 'Ook met een gratis ElevenLabs-account: Engelse stemmen die Nederlands lezen, met een accent' : 'Nederlandse en Vlaamse stemmen: vragen een betaald ElevenLabs-abonnement'}
            </p>
            {NEXUS_VOICES.filter((v) => Boolean(v.free) === free).map((v) => (
              <label key={v.id} className="flex items-start gap-2">
                <input type="radio" name="speech-voice" checked={settings.voice === v.id} onChange={() => speechStore.set({ voice: v.id })} className="mt-1 accent-[var(--nx-accent)]" />
                <span>
                  <span className="font-medium">{v.name}</span>
                  <span className="block text-xs text-nx-muted">{v.about}</span>
                </span>
              </label>
            ))}
          </div>
        ))}
      </fieldset>

      {settings.voice && (
        <div className="space-y-2 rounded-lg border border-nx-border p-3">
          <p className="text-xs text-nx-muted">
            Met een NEXUS-stem gaat de tekst van elk voorgelezen antwoord via de NEXUS-server naar ElevenLabs. Je stem en je andere gegevens niet. Jij betaalt je eigen gebruik met je eigen ElevenLabs-sleutel,
            die alleen op dit toestel blijft en verdwijnt als je afmeldt.
          </p>
          {localOnly && <p className="text-xs text-nx-muted">Bij "Alleen lokaal" leest je computer voor, tot je dat uitzet.</p>}
          {!key.loaded ? (
            <p className="text-xs text-nx-muted">Laden…</p>
          ) : key.hint ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 text-xs">
                Sleutel in gebruik: <span className="font-mono">{key.hint}</span>
              </span>
              <button type="button" className={small} onClick={() => void removeVoiceKey()}>
                Verwijderen
              </button>
            </div>
          ) : (
            <p className="text-xs text-nx-muted">Zonder sleutel leest je computer voor.</p>
          )}
          <form onSubmit={(e) => void save(e)} className="space-y-1.5">
            <label className="block text-xs text-nx-muted" htmlFor="voice-key">
              {key.hint ? 'Andere ElevenLabs-sleutel' : 'ElevenLabs-sleutel'}
            </label>
            <div className="flex gap-2">
              <input id="voice-key" type={show ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} className={field} />
              <button type="button" className={small} aria-pressed={show} onClick={() => setShow(!show)}>
                {show ? 'Verbergen' : 'Tonen'}
              </button>
              <button type="submit" className={primary} disabled={busy || !draft.trim()}>
                Bewaren
              </button>
            </div>
          </form>
          {error && (
            <p role="alert" className="text-xs text-nx-danger">
              {error}
            </p>
          )}
          <ol className="list-decimal space-y-0.5 pl-5 text-xs text-nx-muted">
            <li>Maak een account op elevenlabs.io.</li>
            <li>Ga naar Developers › API Keys en maak een sleutel, het liefst met alleen toegang tot Text to Speech.</li>
            <li>Plak de sleutel hierboven. De Nederlandse en Vlaamse stemmen komen uit de ElevenLabs-bibliotheek: via de API vraagt dat een betaald ElevenLabs-abonnement. Sarah, Matilda, George en Will werken ook gratis.</li>
          </ol>
        </div>
      )}
      {problem && (
        <p role="status" className="text-xs text-nx-danger">
          De gekozen stem werkte niet, je computer las voor. {problem}
        </p>
      )}
      <button type="button" className={small} onClick={() => speak('Hallo, ik ben NEXUS AI. Zo klink ik.')}>
        Stem testen
      </button>
    </div>
  )
}
