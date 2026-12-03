import { useState } from 'react'
import { adviseModel, type HardwareInfo, type ModelAdvice as Advice } from '@nexus/core'
import { hardware } from '../platform/hardware'
import { localAiStore } from './local'

const small = 'rounded-md border border-nx-border px-2 py-1 text-xs hover:bg-nx-surface-2 disabled:opacity-50'
const gb = (n: number) => `${n.toLocaleString('nl-BE', { maximumFractionDigits: 1 })} GB`

/** Reads this computer in the desktop app and says which local model fits. */
export function ModelAdvice() {
  const [info, setInfo] = useState<HardwareInfo | null>(null)
  const [advice, setAdvice] = useState<Advice | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!hardware.available) return <p className="text-xs text-nx-muted">Welk model op je pc past, ziet NEXUS in de Windows- of Linux-app.</p>

  const check = async () => {
    setBusy(true)
    setError(null)
    try {
      const read = await hardware.info()
      setInfo(read)
      setAdvice(adviseModel(read))
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-nx-border bg-nx-surface-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">Welk model past op deze pc?</span>
        <button type="button" className={small} disabled={busy} onClick={() => void check()}>
          {busy ? 'Bezig…' : info ? 'Opnieuw meten' : 'Pc nakijken'}
        </button>
      </div>
      {error && <p className="text-xs text-nx-danger">{error}</p>}
      {info && (
        <div role="status" className="space-y-2 text-sm">
          <p className="text-xs text-nx-muted">
            Werkgeheugen {gb(info.ramGb)}
            {info.ramFreeGb !== null && ` (${gb(info.ramFreeGb)} vrij)`}.{' '}
            {info.gpus.length === 0 ? 'Geen grafische kaart gevonden.' : info.gpus.map((g) => `${g.name}: ${gb(g.vramGb)} videogeheugen`).join(' · ')}
          </p>
          {advice === null ? (
            <p>Er is te weinig geheugen voor een lokaal model. Gebruik NEXUS AI via de server.</p>
          ) : (
            advice && (
              <>
                <p>
                  <span className="font-medium">{advice.label}</span> ({gb(advice.sizeGb)}, {advice.where === 'gpu' ? 'op je grafische kaart' : 'op je processor'}). {advice.reason}
                </p>
                {advice.warnings.map((w) => (
                  <p key={w} className="text-xs text-nx-muted">
                    {w}
                  </p>
                ))}
                <p className="text-xs text-nx-muted">
                  Haal het op in een terminal: <code className="rounded bg-nx-surface px-1">ollama pull {advice.tag}</code>
                </p>
                <button type="button" className={small} onClick={() => localAiStore.set({ model: advice.tag })}>
                  {advice.tag} als model gebruiken
                </button>
              </>
            )
          )}
        </div>
      )}
    </div>
  )
}
