import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AI_CORE_LABELS, dayTimeline, formatCountdown, linkedEvents, notchView, phaseMs, type AgendaEntry, type NotchView } from '@nexus/core'
import { AiCore } from '../ai/AiCore'
import { useAiCoreState } from '../ai/activity'
import { BellIcon, CalendarIcon, SparkIcon, TimerIcon } from '../apps/icons'
import { isFeatureOn } from '../features/store'
import { openFromRef } from '../integration/notificationLinks'
import { lifeStore } from '../life/store'
import { visibleAgendaDay } from '../profiles/agendaFeed'
import { useProfiles } from '../profiles/store'
import { remindersStore } from '../reminders/store'
import { dismissNotice, holdNotice, useIsland } from '../shell/island'
import { openApp } from '../shell/openApp'
import { useNow } from '../state/useNow'
import { focusStore } from '../study/timer'
import { Tabs } from '../ui/Tabs'
import { useNotchSize } from './notchSetting'

const DAY_MS = 86_400_000
const clock = (t: number) => new Intl.DateTimeFormat('nl-BE', { hour: '2-digit', minute: '2-digit' }).format(t)

function startOfDay(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

type Tab = 'now' | 'focus' | 'agenda' | 'ai'
const TABS = [
  { id: 'now', label: 'Nu' },
  { id: 'focus', label: 'Focus' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'ai', label: 'AI' },
] as const

/** Today's and tomorrow's agenda, without hidden calendars (a start just after midnight still counts). */
function useAgendaEntries(now: number): AgendaEntry[] {
  const { state } = useProfiles()
  const life = useSyncExternalStore(lifeStore.subscribe, lifeStore.getSnapshot)
  const reminders = useSyncExternalStore(remindersStore.subscribe, remindersStore.getSnapshot)
  const today = startOfDay(now)
  return useMemo(() => {
    const input = { calendarEvents: state.calendarEvents, googleEvents: linkedEvents(state), timetable: state.lessons, items: life, reminders }
    // +1 hour keeps the start on the right day across a time change.
    const tomorrow = startOfDay(today + DAY_MS + 3_600_000)
    return [...visibleAgendaDay(input, state, today), ...visibleAgendaDay(input, state, tomorrow)]
  }, [state, life, reminders, today])
}

/**
 * NEXUS-notch: the pill at the top of the desktop that keeps track of what is going on: a notification,
 * NEXUS AI at work, your focus round, the lesson or appointment that is on now or starts within the
 * hour. Click it (or Enter) for a small panel with the same things and a few buttons. Standard always
 * shows a quiet pill; minimal only shows it when something is going on; off puts notifications back
 * in the taskbar. Edge keeps only a small dot at the top (so it never covers browser tabs) and unfolds
 * when the pointer or keyboard focus reaches it.
 */
export function Notch() {
  const size = useNotchSize()
  if (size === 'off') return null
  return <NotchBar minimal={size === 'minimal'} edge={size === 'edge'} />
}

function NotchBar({ minimal, edge }: { minimal: boolean; edge: boolean }) {
  const notice = useIsland()
  const ai = useAiCoreState()
  const focus = useSyncExternalStore(focusStore.subscribe, focusStore.getSnapshot)
  const running = focus.timer.endsAt !== null
  // A second clock only while a focus round runs; otherwise twice a minute is plenty.
  const now = useNow(running ? 1000 : 30_000)
  const entries = useAgendaEntries(now)
  const day = useMemo(() => dayTimeline(entries, now), [entries, now])
  const view = notchView({
    now,
    notice,
    ai,
    focus: { phase: focus.timer.phase, endsAt: focus.timer.endsAt, remaining: focus.timer.remaining, total: phaseMs(focus.timer.phase, focus.settings), task: focus.timer.task },
    current: day?.current ?? null,
    next: day?.next ?? null,
  })

  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('now')
  const root = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  // Edge mode: the pill unfolds while the pointer or focus is on it, and folds back shortly after.
  const [peek, setPeek] = useState(false)
  const fold = useRef<ReturnType<typeof setTimeout> | null>(null)
  const keepPeek = () => {
    if (fold.current) clearTimeout(fold.current)
    fold.current = null
    setPeek(true)
  }
  const letGo = () => {
    if (fold.current) clearTimeout(fold.current)
    fold.current = setTimeout(() => setPeek(false), 600)
  }
  useEffect(() => () => {
    if (fold.current) clearTimeout(fold.current)
  }, [])
  const dot = edge && !peek && !open && view.mode !== 'notice'

  // A notice stays while the panel is open, so it cannot vanish under the pointer.
  useEffect(() => {
    if (open) holdNotice(true)
    return () => holdNotice(false)
  }, [open])
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  // A hold from the pointer or focus must not outlive the notice or the pill (no pointerleave fires when it unmounts).
  const noticeOn = view.mode === 'notice'
  useEffect(() => {
    if (!noticeOn && !open) holdNotice(false)
  }, [noticeOn, open])
  useEffect(() => () => holdNotice(false), [])

  if (minimal && view.mode === 'rest' && !open) return null

  const onPill = () => {
    if (view.mode === 'notice' && notice) {
      if (!openFromRef(notice.tag, () => isFeatureOn('integration'))) openApp('notifications')
      dismissNotice()
      return
    }
    setOpen((o) => !o)
  }

  return (
    <div
      ref={root}
      className={`pointer-events-none absolute inset-x-0 ${edge ? 'top-0' : 'top-1'} z-[9000] flex flex-col items-center`}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          setOpen(false)
          pill.current?.focus()
        }
      }}
    >
      {/* Spoken once per change of thing, not every second of the countdown. */}
      <p role="status" aria-live="polite" className="sr-only">
        {view.mode === 'rest' ? '' : `${view.label}${view.mode === 'focus' ? '' : view.detail ? `, ${view.detail}` : ''}`}
      </p>
      {dot && <div
          aria-hidden
          data-testid="notch-edge"
          className="pointer-events-auto absolute top-0 left-1/2 h-2 w-56 -translate-x-1/2"
          onPointerEnter={() => {
            // The strip is wider than the pill: fold back by itself unless the pointer reaches the pill.
            keepPeek()
            letGo()
          }}
        />}
      <button
        ref={pill}
        type="button"
        onClick={onPill}
        onPointerEnter={() => {
          if (edge) keepPeek()
          if (view.mode === 'notice') holdNotice(true)
        }}
        onPointerLeave={() => {
          if (edge) letGo()
          if (!open) holdNotice(false)
        }}
        onPointerCancel={() => !open && holdNotice(false)}
        onFocus={() => {
          if (edge) keepPeek()
          if (view.mode === 'notice') holdNotice(true)
        }}
        onBlur={() => {
          if (edge) letGo()
          if (!open) holdNotice(false)
        }}
        aria-expanded={view.mode === 'notice' ? undefined : open}
        aria-controls={view.mode === 'notice' ? undefined : panelId}
        aria-label={view.mode === 'notice' ? `Melding: ${view.label}. Openen` : `NEXUS-notch: ${view.label}${view.detail ? `, ${view.detail}` : ''}`}
        data-mode={view.mode}
        className={`nx-notch pointer-events-auto relative flex items-center overflow-hidden rounded-full border bg-nx-surface-2 text-[13px] ${
          dot ? 'mt-0 h-2.5 w-8 justify-center' : 'h-8 max-w-[min(24rem,70%)] min-w-24 gap-2 px-3'
        } ${view.mode === 'rest' ? 'text-nx-muted' : 'text-nx-text'}`}
      >
        {dot ? (
          <span aria-hidden className={`h-1 w-4 rounded-full ${view.mode === 'rest' ? 'bg-nx-border' : 'bg-nx-accent'}`} />
        ) : (
          <>
            <NotchIcon view={view} ai={ai} />
            <span aria-hidden className="min-w-0 truncate">
              <span className={view.mode === 'rest' ? 'font-medium tracking-wide' : 'font-semibold'}>{view.label}</span>
              {view.detail && <span className="text-nx-muted tabular-nums"> · {view.detail}</span>}
            </span>
          </>
        )}
        {!dot && view.progress !== null && (
          <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 overflow-hidden rounded-full bg-nx-border">
            <span className="block h-full origin-left bg-nx-accent" style={{ transform: `scaleX(${view.progress})` }} />
          </span>
        )}
      </button>
      {open && (
        <div id={panelId} onPointerEnter={() => edge && keepPeek()} onPointerLeave={() => edge && letGo()} className="nx-notch-panel pointer-events-auto mt-2 w-80 max-w-[calc(100%-1rem)] rounded-xl border border-nx-border bg-nx-surface p-3 shadow-lg">
          <Tabs tabs={TABS} value={tab} onChange={setTab} label="NEXUS-notch" variant="inline" />
          <div className="mt-3 min-h-28 text-sm">
            {tab === 'now' && <NowTab view={view} />}
            {tab === 'focus' && <FocusTab now={now} onClose={() => setOpen(false)} />}
            {tab === 'agenda' && <AgendaTab entries={entries} now={now} onClose={() => setOpen(false)} />}
            {tab === 'ai' && <AiTab onClose={() => setOpen(false)} />}
          </div>
        </div>
      )}
    </div>
  )
}

function NotchIcon({ view, ai }: { view: NotchView; ai: ReturnType<typeof useAiCoreState> }) {
  const cls = 'size-4 shrink-0 text-nx-accent'
  if (view.mode === 'ai') return <AiCore state={ai} size={20} className="shrink-0" />
  if (view.mode === 'notice') return <BellIcon aria-hidden className={cls} />
  if (view.mode === 'focus') return <TimerIcon aria-hidden className={cls} />
  if (view.mode === 'event') return <CalendarIcon aria-hidden className={cls} />
  return <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-nx-accent" />
}

function NowTab({ view }: { view: NotchView }) {
  if (view.mode === 'rest') return <p className="text-nx-muted">Rustig: niets dat nu je aandacht vraagt. Lessen en afspraken tot een uur vooruit, focusrondes en NEXUS AI verschijnen hier vanzelf.</p>
  return (
    <div className="space-y-2">
      <p className="font-semibold">{view.label}</p>
      {view.detail && <p className="text-nx-muted tabular-nums">{view.detail}</p>}
      {view.progress !== null && (
        <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-nx-border">
          <div className="h-full origin-left bg-nx-accent" style={{ transform: `scaleX(${view.progress})` }} />
        </div>
      )}
    </div>
  )
}

function FocusTab({ now, onClose }: { now: number; onClose: () => void }) {
  const { timer, settings } = useSyncExternalStore(focusStore.subscribe, focusStore.getSnapshot)
  const running = timer.endsAt !== null
  const left = running ? Math.max(0, (timer.endsAt as number) - now) : timer.remaining
  const btn = 'rounded-md border border-nx-border bg-nx-surface-2 px-3 py-1.5 text-sm hover:text-nx-accent'
  return (
    <div className="space-y-3">
      <p className="text-3xl font-semibold tabular-nums" aria-label={`Nog ${formatCountdown(left)}`}>
        {formatCountdown(left)}
      </p>
      <p className="text-nx-muted">{timer.task.trim() || (timer.phase === 'focus' ? 'Focusronde' : 'Pauze')}</p>
      <div className="flex flex-wrap gap-2">
        {running ? (
          <button type="button" className={btn} onClick={() => focusStore.pause()}>
            Pauzeren
          </button>
        ) : (
          <button type="button" className="rounded-md bg-nx-accent px-3 py-1.5 text-sm font-medium text-nx-accent-text" onClick={() => focusStore.start()}>
            {left < phaseMs(timer.phase, settings) ? 'Hervatten' : 'Starten'}
          </button>
        )}
        <button type="button" className={btn} onClick={() => focusStore.reset()}>
          Opnieuw
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => {
            openApp('study')
            onClose()
          }}
        >
          Studie openen
        </button>
      </div>
    </div>
  )
}

function AgendaTab({ entries, now, onClose }: { entries: AgendaEntry[]; now: number; onClose: () => void }) {
  const coming = entries.filter((e) => ('end' in e ? e.end : e.at) > now).slice(0, 4)
  return (
    <div className="space-y-2">
      {coming.length === 0 ? (
        <p className="text-nx-muted">Niets meer gepland vandaag of morgen.</p>
      ) : (
        <ul className="space-y-1">
          {coming.map((e, i) => (
            <li key={i} className="flex gap-2">
              <span className="w-24 shrink-0 text-nx-muted tabular-nums">{'end' in e ? `${clock(e.at)}–${clock(e.end)}` : clock(e.at)}</span>
              <span className="min-w-0 truncate">{e.title}</span>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="rounded-md border border-nx-border bg-nx-surface-2 px-3 py-1.5 text-sm hover:text-nx-accent"
        onClick={() => {
          openApp('agenda')
          onClose()
        }}
      >
        Agenda openen
      </button>
    </div>
  )
}

function AiTab({ onClose }: { onClose: () => void }) {
  const ai = useAiCoreState()
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <AiCore state={ai} size={44} />
        <p>{AI_CORE_LABELS[ai]}</p>
      </div>
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-md border border-nx-border bg-nx-surface-2 px-3 py-1.5 text-sm hover:text-nx-accent"
        onClick={() => {
          openApp('assistant')
          onClose()
        }}
      >
        <SparkIcon aria-hidden className="size-4" />
        NEXUS AI openen
      </button>
    </div>
  )
}

