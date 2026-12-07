import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AiContextSettings, ApprovalHistory } from '../ai/AiPrivacy'
import { ConnectedAssistants } from '../oauth/ConnectedAssistants'
import { LocalAiSettings } from '../ai/LocalAiSettings'
import { SpeechSettings } from '../ai/SpeechSettings'
import { PersonalitySettings } from '../ai/PersonalitySettings'
import { speak, speakingStore, speechStore, startListening, stopSpeaking, usableEngine, type Listening } from '../ai/speech'
import { MicIcon } from './icons'
import { aiCoreState } from '@nexus/core'
import { AiCore } from '../ai/AiCore'
import { clearAiActivity, publishAiActivity } from '../ai/activity'
import { voiceBusy, voiceRequests } from '../ai/voiceShortcut'
import { localAiStore } from '../ai/local'
import { OwnKeySettings } from '../ai/OwnKeySettings'
import { assistant, bindTheme } from '../ai/runtime'
import type { ChatItem, ToolRequest } from '../ai/session'
import { useSync } from '../sync/SyncContext'
import { useTheme } from '../theme/ThemeContext'

const button = 'rounded-lg border border-nx-border px-3 py-1.5 text-sm hover:bg-nx-surface-2 disabled:opacity-60'
const primaryButton = 'rounded-lg bg-nx-accent px-3 py-1.5 text-sm font-medium text-nx-accent-text disabled:opacity-60'

const EXAMPLES = [
  'Herinner me morgen om 9u aan mijn verslag',
  'Wat staat er in mijn notities over school?',
  'Stuur "Vergeet je sleutels niet" naar mijn gsm',
]

/** NEXUS AI: chat with actions that only run after you allow them. */
export function Assistant() {
  const state = useSyncExternalStore(assistant.subscribe, assistant.getSnapshot)
  const { setTheme } = useTheme()
  const { state: sync } = useSync()
  const [draft, setDraft] = useState('')
  const [view, setView] = useState<'chat' | 'privacy' | 'key'>('chat')
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bindTheme(setTheme)
  }, [setTheme])
  // Braces on purpose: newer browsers return a Promise from scrollIntoView, and React would
  // call a returned value as the cleanup function ("is not a function").
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' })
  }, [state.items.length, state.streaming])

  const local = useSyncExternalStore(localAiStore.subscribe, localAiStore.getSnapshot).on
  const speech = useSyncExternalStore(speechStore.subscribe, speechStore.getSnapshot)
  const { engine } = usableEngine(speech, local)
  const listening = useRef<Listening | null>(null)
  const [mic, setMic] = useState<'idle' | 'listening' | 'working'>('idle')
  const [micError, setMicError] = useState<string | null>(null)
  const speaking = useSyncExternalStore(speakingStore.subscribe, speakingStore.getSnapshot)
  const core = aiCoreState({ listening: mic === 'listening', transcribing: mic === 'working', busy: state.busy, speaking })
  // The notch shows what NEXUS AI is doing, also when this window is not in front; closing clears it.
  useEffect(() => {
    publishAiActivity({ listening: mic === 'listening', transcribing: mic === 'working', busy: state.busy })
  }, [mic, state.busy])
  useEffect(() => clearAiActivity, [])

  // Read each finished answer aloud once, when the person chose that.
  const spoken = useRef<string | null>(null)
  useEffect(() => {
    const last = state.items[state.items.length - 1]
    if (!speech.readAloud || state.busy || last?.kind !== 'assistant' || spoken.current === last.id) return
    spoken.current = last.id
    speak(last.text)
  }, [state.items, state.busy, speech.readAloud])
  useEffect(() => () => {
    listening.current?.cancel()
    stopSpeaking()
  }, [])

  // Stops listening and writes out what was said; [send] sends it right away.
  const finish = useRef<(send: boolean) => Promise<void>>(async () => {})
  useEffect(() => {
    finish.current = async (send: boolean) => {
      const current = listening.current
      if (!current) return
      listening.current = null
      setMic('working')
      try {
        const text = await current.stop()
        if (text && send) submit(draft.trim() ? `${draft.trim()} ${text}` : text)
        else if (text) setDraft((d) => (d.trim() ? `${d.trim()} ${text}` : text))
        else setMicError('Ik hoorde niets. Probeer opnieuw.')
      } catch (err) {
        setMicError(err instanceof Error ? err.message : String(err))
      } finally {
        setMic('idle')
      }
    }
  })
  // "Hey NEXUS" lets go of the microphone while NEXUS AI listens.
  useEffect(() => {
    voiceBusy.set(mic !== 'idle')
  }, [mic])
  useEffect(() => () => voiceBusy.set(false), [])

  // [send]: after listening, send what was said right away (Ctrl+Alt+Space, "Hey NEXUS").
  const toggleMic = async (send = false) => {
    setMicError(null)
    if (mic === 'listening' && listening.current) return finish.current(send)
    if (!engine || mic !== 'idle') return
    stopSpeaking()
    // "Hey NEXUS" holds the microphone; on a phone the browser's recognition then hears nothing.
    // Let go of it first and give the system a moment to hand it over.
    const wasBusy = voiceBusy.getSnapshot()
    voiceBusy.set(true)
    if (!wasBusy) await new Promise((r) => setTimeout(r, 250))
    try {
      // By voice (shortcut or "Hey NEXUS"): stop by itself when you stop talking, then send.
      const current = await startListening(engine, { untilSilence: send })
      listening.current = current
      setMic('listening')
      void current.ended?.then(() => {
        if (listening.current === current) void finish.current(true)
      })
    } catch (err) {
      voiceBusy.set(false)
      setMicError(err instanceof Error && err.name === 'NotAllowedError' ? 'Geef NEXUS toegang tot je microfoon.' : err instanceof Error ? err.message : String(err))
    }
  }
  // With "alleen lokaal" NEXUS AI talks to Ollama on this computer: no account needed.
  const signedIn = local || (sync.status !== 'signed-out' && sync.status !== 'unconfigured')
  const submit = (text: string) => {
    if (!text.trim() || state.busy) return
    setDraft('')
    void assistant.send(text)
  }

  // Ctrl+Alt+Space (in NEXUS, or from any program in the Windows/Linux app): listen, then send.
  const voice = useSyncExternalStore(voiceRequests.subscribe, voiceRequests.getSnapshot)
  const onVoice = useRef<() => void>(() => {})
  useEffect(() => {
    onVoice.current = () => {
      setView('chat')
      if (!signedIn) return setMicError('Meld je eerst aan om NEXUS AI te gebruiken.')
      if (!engine) return setMicError('Zet eerst spraak aan bij Wat NEXUS AI mag zien.')
      if (mic !== 'working') void toggleMic(true)
    }
  })
  useEffect(() => {
    if (voiceRequests.take()) onVoice.current()
  }, [voice])

  return (
    <div className="flex h-full min-h-0 flex-col text-sm">
      <div className="flex items-center justify-between gap-2 border-b border-nx-border px-3 py-2">
        <h2 className="sr-only">NEXUS AI</h2>
        {view === 'chat' && state.items.length > 0 ? <AiCore state={core} size={28} /> : <span />}
        <div className="flex flex-wrap gap-2">
          {view === 'chat' && state.items.length > 0 && (
            <button type="button" className={button} disabled={state.busy} onClick={() => assistant.reset()}>
              Nieuw gesprek
            </button>
          )}
          {view === 'chat' ? (
            <>
              <button type="button" className={button} onClick={() => setView('privacy')}>
                Wat NEXUS AI mag zien
              </button>
              <button type="button" className={button} onClick={() => setView('key')}>
                Eigen sleutel
              </button>
            </>
          ) : (
            <button type="button" className={button} onClick={() => setView('chat')}>
              Terug naar het gesprek
            </button>
          )}
        </div>
      </div>

      {view === 'key' ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <OwnKeySettings />
        </div>
      ) : view === 'privacy' ? (
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-3">
          <LocalAiSettings />
          <PersonalitySettings />
          <SpeechSettings />
          <AiContextSettings />
          <ConnectedAssistants />
          <section className="space-y-2">
            <h3 className="font-medium">Geschiedenis van goedkeuringen</h3>
            <ApprovalHistory initial="ai" />
          </section>
        </div>
      ) : (
        <>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
        {state.items.length === 0 && (
          <div className="space-y-3 text-nx-muted">
            <AiCore state={core} size={88} meter={engine === 'whisper'} className="mx-auto my-2 block" />
            <p>
              Vraag iets, of laat NEXUS iets voor je doen. Elke actie (een notitie lezen of maken, een herinnering plannen,
              een melding sturen) vraagt eerst je toestemming.
            </p>
            {!signedIn && <p className="text-nx-text">Meld je eerst aan in de Account-app.</p>}
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((e) => (
                <button key={e} type="button" className={button} disabled={!signedIn} onClick={() => submit(e)}>
                  {e}
                </button>
              ))}
            </div>
          </div>
        )}
        {state.items.map((item) => (
          <Item key={item.id} item={item} />
        ))}
        {state.streaming && <Bubble mine={false} text={state.streaming} />}
        {state.busy && !state.streaming && !state.items.some((i) => i.kind === 'tool' && i.request.status === 'pending') && (
          <p role="status" className="text-nx-muted">
            NEXUS denkt na…
          </p>
        )}
        <div ref={end} />
      </div>

      {local && (
        <p className="border-t border-nx-border px-3 pt-2 text-xs text-nx-muted">NEXUS AI denkt nu op deze computer, met Ollama. Je vragen gaan niet naar de server.</p>
      )}
      {(mic !== 'idle' || micError) && (
        <p role="status" className={`border-t border-nx-border px-3 pt-2 text-xs ${micError ? 'text-nx-danger' : 'text-nx-muted'}`}>
          {micError ?? (mic === 'listening' ? 'Ik luister… Klik nog eens op de microfoon (of Ctrl+Alt+Spatie) als je klaar bent.' : 'Even uitschrijven…')}
        </p>
      )}
      <form
        className="flex gap-2 border-t border-nx-border p-3"
        onSubmit={(e) => {
          e.preventDefault()
          submit(draft)
        }}
      >
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit(draft)
            }
          }}
          rows={1}
          maxLength={4000}
          placeholder={signedIn ? 'Vraag NEXUS iets…' : 'Meld je aan om NEXUS AI te gebruiken'}
          aria-label="Bericht aan NEXUS AI"
          disabled={!signedIn}
          className="min-h-9 min-w-0 flex-1 resize-none rounded-lg border border-nx-border bg-nx-surface-2 px-3 py-2 outline-none placeholder:text-nx-muted"
        />
        {engine && (
          <button
            type="button"
            className={`${button} shrink-0 ${mic === 'listening' ? 'border-nx-danger text-nx-danger' : ''}`}
            aria-label={mic === 'listening' ? 'Stoppen met luisteren' : 'Inspreken'}
            aria-pressed={mic === 'listening'}
            disabled={!signedIn || mic === 'working'}
            onClick={() => void toggleMic()}
          >
            <MicIcon className="size-4" aria-hidden="true" />
          </button>
        )}
        <button type="submit" className={primaryButton} disabled={!signedIn || state.busy || !draft.trim()}>
          Versturen
        </button>
      </form>
        </>
      )}
    </div>
  )
}

function Bubble({ mine, text }: { mine: boolean; text: string }) {
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <p
        className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 ${
          mine ? 'bg-nx-accent text-nx-accent-text' : 'bg-nx-surface-2'
        }`}
      >
        {text}
      </p>
    </div>
  )
}

function Item({ item }: { item: ChatItem }) {
  switch (item.kind) {
    case 'user':
      return <Bubble mine text={item.text} />
    case 'assistant':
      return <Bubble mine={false} text={item.text} />
    case 'notice':
      return (
        <p role={item.error ? 'alert' : 'status'} className={item.error ? 'text-nx-danger' : 'text-nx-muted'}>
          {item.text}
        </p>
      )
    case 'tool':
      return <ToolCard request={item.request} />
  }
}

const STATUS_TEXT: Record<ToolRequest['status'], string> = {
  pending: 'Wacht op je toestemming',
  running: 'Bezig…',
  done: 'Uitgevoerd',
  denied: 'Geweigerd',
  failed: 'Niet gelukt',
}

function ToolCard({ request }: { request: ToolRequest }) {
  const [always, setAlways] = useState(false)
  return (
    <div className="space-y-2 rounded-lg border border-nx-border p-3" aria-label={`Actie: ${request.label}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">{request.label}</span>
        <span className={`text-xs ${request.status === 'failed' ? 'text-nx-danger' : 'text-nx-muted'}`}>
          {STATUS_TEXT[request.status]}
        </span>
      </div>
      <p>{request.description}</p>
      {request.result && <p className="text-nx-muted">{request.result}</p>}
      {request.status === 'pending' && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={primaryButton} onClick={() => assistant.decide(request.id, true, always)}>
            Toestaan
          </button>
          <button type="button" className={button} onClick={() => assistant.decide(request.id, false)}>
            Weigeren
          </button>
          <label className="flex items-center gap-1.5 text-xs text-nx-muted">
            <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} className="accent-[var(--nx-accent)]" />
            {request.readOnly ? 'Altijd toestaan' : 'Deze actie voortaan altijd toestaan'}
          </label>
        </div>
      )}
    </div>
  )
}
