import { useEffect, useRef, useState } from 'react'
import { liveLoose, newLooseFinish, setLooseFinish, validFinish, type LooseFinish } from '@nexus/core'
import { checkLoose, getLoosePhoto, removeLoosePhoto, saveLoosePhoto, shrinkPhoto, updateLoose } from './photos'
import { dartsStore, useDarts } from './store'

const small = 'rounded-md border border-nx-border px-2 py-1 text-xs hover:bg-nx-surface-2 disabled:opacity-50'
const when = (t: number) => new Date(t).toLocaleString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
/** Finishes shown before "Toon alle". */
const FIRST = 4

/**
 * Finishes thrown while just throwing, without a match or practice round: take a photo of the board,
 * NEXUS AI reads the darts and the finish is kept, like a proof of a high checkout in a match.
 */
export function LooseFinishes() {
  const state = useDarts()
  const [all, setAll] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The finish just added checks its photo by itself once.
  const [fresh, setFresh] = useState<string | null>(null)
  const list = liveLoose(state.loose)
  const shown = all ? list : list.slice(0, FIRST)

  const add = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    try {
      const data = await shrinkPhoto(file)
      const now = Date.now()
      const f = newLooseFinish(crypto.randomUUID(), now)
      await saveLoosePhoto(f.id, data, now)
      dartsStore.update((s) => ({ ...s, loose: [f, ...s.loose] }))
      setFresh(f.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'De foto bewaren lukte niet.')
    }
  }

  return (
    <section aria-label="Losse finishes" className="space-y-2 rounded-lg border border-nx-border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium">Losse finishes</h3>
        <label className={`${small} ml-auto cursor-pointer`}>
          Foto van een finish
          <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Foto van een finish" onChange={(e) => {
            void add(e.target.files?.[0])
            e.target.value = ''
          }} />
        </label>
      </div>
      <p className="text-xs text-nx-muted">Gewoon aan het gooien en een mooie finish? Trek een foto van het bord voor je de pijlen uittrekt. NEXUS AI leest de pijlen, de foto blijft op dit toestel.</p>
      {error && (
        <p role="alert" className="text-xs">
          {error}
        </p>
      )}
      {list.length > 0 && (
        <ul className="space-y-2">
          {shown.map((f) => (
            <LooseRow key={f.id} finish={f} doubleOut={state.settings.doubleOut} autoCheck={f.id === fresh} />
          ))}
        </ul>
      )}
      {list.length > FIRST && (
        <button type="button" className={small} onClick={() => setAll(!all)}>
          {all ? 'Toon minder' : `Toon alle ${list.length}`}
        </button>
      )}
    </section>
  )
}

function LooseRow({ finish, doubleOut, autoCheck }: { finish: LooseFinish; doubleOut: boolean; autoCheck: boolean }) {
  const [photo, setPhoto] = useState<string | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [big, setBig] = useState(false)
  const [typed, setTyped] = useState(finish.finish === null ? '' : String(finish.finish))
  const field = useRef<HTMLInputElement>(null)
  // A finish NEXUS AI read does not overwrite what the person is typing right now.
  useEffect(() => {
    if (document.activeElement !== field.current) setTyped(finish.finish === null ? '' : String(finish.finish))
  }, [finish.finish])

  const check = async (data: string) => {
    setBusy(true)
    setError(null)
    try {
      await checkLoose(finish.id, data, doubleOut)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Controleren mislukt.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    let live = true
    getLoosePhoto(finish.id)
      .then((p) => {
        if (!live) return
        setPhoto(p?.data ?? null)
        if (p && autoCheck && finish.verdict === null) void check(p.data)
      })
      .catch(() => live && setPhoto(null))
    return () => {
      live = false
    }
    // Only when the row's photo changes; check reads the latest finish from the store itself.
  }, [finish.id])

  const saveTyped = () => {
    const n = typed.trim() === '' ? null : Number(typed)
    if (n === finish.finish) return
    if (n !== null && !validFinish(n)) {
      setError('Een finish ligt tussen 2 en 170.')
      return
    }
    setError(null)
    updateLoose(finish.id, (f) => setLooseFinish(f, n, doubleOut, Date.now()))
  }
  const remove = async () => {
    await removeLoosePhoto(finish.id).catch(() => {})
    updateLoose(finish.id, (f) => ({ ...f, deletedAt: Date.now(), updatedAt: Date.now() }))
  }
  const title = finish.finish === null ? 'Finish' : `Finish van ${finish.finish}`
  return (
    <li className="space-y-1 rounded border border-nx-border px-2 py-1.5" aria-label={`${title}, ${when(finish.at)}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-nx-muted">{when(finish.at)}</span>
        <label className="flex items-center gap-1 text-sm">
          Finish
          <input
            ref={field}
            type="number"
            inputMode="numeric"
            min={2}
            max={170}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={saveTyped}
            onKeyDown={(e) => e.key === 'Enter' && saveTyped()}
            aria-label={`Finish van de foto van ${when(finish.at)}`}
            className="w-16 rounded-md border border-nx-border bg-nx-surface px-1.5 py-0.5 font-semibold outline-none"
          />
        </label>
        <Verdict finish={finish} busy={busy} />
        <span className="ml-auto flex flex-wrap gap-1">
          {photo && finish.verdict !== 'ok' && (
            <button type="button" className={small} disabled={busy} onClick={() => void check(photo)}>
              {finish.verdict ? 'Opnieuw controleren' : 'Controleren met NEXUS AI'}
            </button>
          )}
          <button type="button" className={small} disabled={busy} aria-label={`${title} van ${when(finish.at)} weghalen`} onClick={() => void remove()}>
            Weghalen
          </button>
        </span>
      </div>
      {photo && (
        <button type="button" className="block" aria-label={big ? 'Foto kleiner' : 'Foto groter'} onClick={() => setBig(!big)}>
          <img src={photo} alt={`Bord na de ${title.toLowerCase()}`} className={`rounded border border-nx-border object-cover ${big ? 'max-h-[70vh] w-auto' : 'h-20 w-20'}`} />
        </button>
      )}
      {photo === null && <p className="text-xs text-nx-muted">De foto staat op een ander toestel.</p>}
      {error && (
        <p role="alert" className="text-xs">
          {error}
        </p>
      )}
    </li>
  )
}

function Verdict({ finish, busy }: { finish: LooseFinish; busy: boolean }) {
  if (busy) return <span className="text-xs text-nx-muted">NEXUS AI kijkt…</span>
  if (finish.verdict === null) return null
  const darts = finish.darts?.join(' ')
  const text =
    finish.verdict === 'ok'
      ? `✓ Klopt volgens NEXUS AI${darts ? `: ${darts}` : ''}`
      : finish.verdict === 'nok'
        ? `✗ Klopt niet volgens NEXUS AI${darts ? `: zag ${darts}` : ''}`
        : darts
          ? `? Typ de finish: NEXUS AI zag ${darts}`
          : '? NEXUS AI kon de pijlen niet lezen'
  return (
    <span className={`text-xs ${finish.verdict === 'ok' ? 'font-medium text-nx-accent' : 'text-nx-muted'}`} title={finish.note}>
      {text}
      {finish.note && finish.verdict !== 'ok' && <span className="block">{finish.note}</span>}
    </span>
  )
}
