import { useEffect, useRef, useState } from 'react'
import { BUTTON_EFFECTS, SWITCH_EFFECTS, type ButtonEffect } from '@nexus/core'
import { setFx, useFx } from './fx'

const demoBtn = 'rounded-md bg-nx-accent px-3 py-1.5 text-sm font-medium text-nx-accent-text'

/** One example button; Voortgang and Gelukt need a state, so a click shows it for a moment. */
function Demo({ id }: { id: ButtonEffect }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const click = () => {
    if (id !== 'progress' && id !== 'success') return
    setState(id === 'progress' ? 'busy' : 'done')
    timer.current = window.setTimeout(() => setState('idle'), id === 'progress' ? 1800 : 1200)
  }
  return (
    <button
      type="button"
      data-fx={id}
      aria-busy={state === 'busy' ? true : undefined}
      data-done={state === 'done' ? 'true' : undefined}
      onClick={click}
      className={demoBtn}
    >
      Voorbeeld
    </button>
  )
}

/** Instellingen › Knoppen en schakelaars: kies één effect voor de hoofdknoppen en één voor de schakelaars. */
export function FxSettings() {
  const fx = useFx()
  return (
    <fieldset className="space-y-3 border-t border-nx-border pt-4 text-sm">
      <legend className="mb-2 text-sm font-semibold text-nx-muted">Knoppen en schakelaars</legend>
      <p className="text-nx-muted">
        Kies hoe de hoofdknoppen en de schakelaars aanvoelen. Probeer het voorbeeld; de keuze geldt overal en op dit toestel. Met &quot;beweging beperken&quot;
        in je systeem blijft alles stil.
      </p>
      <div role="radiogroup" aria-label="Effect voor hoofdknoppen" className="grid gap-2 sm:grid-cols-2">
        <label className="flex items-center gap-2 rounded-lg border border-nx-border p-2">
          <input type="radio" name="fx-button" checked={fx.button === null} onChange={() => setFx({ button: null })} className="accent-[var(--nx-accent)]" />
          Geen effect
        </label>
        {BUTTON_EFFECTS.map((e) => (
          <div key={e.id} className={`flex items-center justify-between gap-2 rounded-lg border p-2 ${fx.button === e.id ? 'border-nx-accent bg-nx-surface-2' : 'border-nx-border'}`}>
            <label className="flex min-w-0 items-center gap-2">
              <input type="radio" name="fx-button" checked={fx.button === e.id} onChange={() => setFx({ button: e.id })} className="accent-[var(--nx-accent)]" />
              <span className="truncate">
                {e.label} <span className="text-xs text-nx-muted">{e.group}</span>
              </span>
            </label>
            <Demo id={e.id} />
          </div>
        ))}
      </div>
      <div role="radiogroup" aria-label="Effect voor schakelaars" className="grid gap-2 sm:grid-cols-2">
        <label className="flex items-center gap-2 rounded-lg border border-nx-border p-2">
          <input type="radio" name="fx-toggle" checked={fx.toggle === null} onChange={() => setFx({ toggle: null })} className="accent-[var(--nx-accent)]" />
          Geen effect
        </label>
        {SWITCH_EFFECTS.map((e) => (
          <div key={e.id} className={`flex items-center justify-between gap-2 rounded-lg border p-2 ${fx.toggle === e.id ? 'border-nx-accent bg-nx-surface-2' : 'border-nx-border'}`}>
            <label className="flex items-center gap-2">
              <input type="radio" name="fx-toggle" checked={fx.toggle === e.id} onChange={() => setFx({ toggle: e.id })} className="accent-[var(--nx-accent)]" />
              {e.label}
            </label>
            <input type="checkbox" role="switch" aria-label={`Voorbeeld ${e.label}`} data-sw={e.id} className="nx-switch" />
          </div>
        ))}
      </div>
    </fieldset>
  )
}
